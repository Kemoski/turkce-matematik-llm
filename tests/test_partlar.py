"""Ana set deneyini parçalara bölme (eval/partlar.py) ve süre sınırı: sahte Ollama ile."""
import json

from cozucu.veri import jsonl_oku
from eval import calistir as deney
from eval import partlar


def kucuk_set(yol, hucre_basina=3):
    """2 konu × 2 zorluk, her hücrede `hucre_basina` soru."""
    satirlar = []
    for tur in ("sozel", "denklem"):
        for z, ad in ((1, "Kolay"), (3, "Zor")):
            for i in range(hucre_basina):
                satirlar.append({"id": f"{tur}{z}_{i}", "tur": tur, "zorluk": z, "zorluk_etiket": ad,
                                 "soru": f"{tur} {z} {i}", "dogru_cevap": 5, "yazim": "standart"})
    yol.write_text("\n".join(json.dumps(s, ensure_ascii=False) for s in satirlar), encoding="utf-8")
    return yol


def kayitlar(klasor):
    return [k for d in sorted(klasor.glob("*.jsonl")) for k in jsonl_oku(d)]


def test_parca_listesi_sirasi():
    p = partlar.parcalar()
    assert len(p) == 27 and [x["no"] for x in p] == list(range(1, 28))
    assert all(len(x["modeller"]) == 1 for x in p)  # her parça tek model: kişiler bölüşebilir
    assert p[0]["modeller"] == ["qwen3.5:4b"] and p[0]["yontemler"] == ["cot", "pal_dogrulama"]
    assert p[0]["hucre"] == 50 and p[9]["hucre"] == 100 and p[18]["hucre"] is None
    # her aşamada 3 model × 5 yöntem bir kez yer alır
    for bas in (0, 9, 18):
        ciftler = [(m, y) for x in p[bas:bas + 9] for m in x["modeller"] for y in x["yontemler"]]
        assert len(ciftler) == len(set(ciftler)) == 15


def test_durum_ve_sure_tahmini(tmp_path):
    veri = kucuk_set(tmp_path / "ana.jsonl")
    cikti = tmp_path / "sonuc"
    cikti.mkdir()
    (cikti / "x.jsonl").write_text(json.dumps({"id": "sozel1_0", "model": "qwen3.5:4b", "yontem": "cot",
                                               "sure_sn": 20.0}) + "\n", encoding="utf-8")
    p1 = partlar.tablo(veri, cikti)[0][1]
    assert p1["soru"] == 12 and p1["toplam"] == 24 and p1["biten"] == 1 and p1["kalan"] == 23
    # küçük sette tüm sorular 1. aşamada; sonraki aşamalarda yeni soru yok, süreler çift sayılmaz
    assert partlar.tablo(veri, cikti)[9][1]["toplam"] == 0
    # cot için ölçülen 20 sn, pal_dogrulama için pilot tahmini 14.6 sn
    assert p1["kalan_sn"] == 11 * 20.0 + 12 * 14.6
    assert partlar.sure_metni(0) == "—" and partlar.sure_metni(3700) == "1 sa 02 dk"


def test_liste_ve_sonraki_parca(sahte_ollama, tmp_path, capsys):
    sahte_ollama.modeller += ["qwen3.5:9b"]
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    ortak = ["--veri", str(veri), "--cikti", str(cikti)]
    assert partlar.main(ortak) == 0
    assert "1. aşama" in capsys.readouterr().out
    assert partlar.main(["sonraki", *ortak]) == 24  # parça 1: 12 soru × 2 yöntem
    k = kayitlar(cikti)
    assert {(r["model"], r["yontem"]) for r in k} == {("qwen3.5:4b", "cot"), ("qwen3.5:4b", "pal_dogrulama")}
    assert all(r["dogru_mu"] for r in k) and k[0]["zorluk_etiket"] in ("Kolay", "Zor")
    assert partlar.main(["sonraki", *ortak]) == 24  # parça 2: gemma
    assert partlar.main(["1", *ortak]) == 0          # parça 1 zaten bitti
    # 2. aşamada hücre başına 100 soru istenir ama küçük sette hepsi 1. aşamada çözüldüğünden iş kalmaz
    assert partlar.tablo(veri, cikti)[9][1]["kalan"] == 0


def test_sure_siniri_yeni_soruya_baslamaz(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "\\boxed{5}")
    veri = kucuk_set(tmp_path / "ana.jsonl")
    ornekler = jsonl_oku(veri)
    assert deney.calistir(["qwen3.5:4b"], ["cot"], ornekler, tmp_path / "s", son_zaman=0.0) == 0
    assert deney.calistir(["qwen3.5:4b"], ["cot"], ornekler, tmp_path / "s") == 12


def test_iki_bilgisayara_bolusme_ve_set_kontrolu(sahte_ollama, tmp_path, capsys):
    """Her kişi kendi modellerini çalıştırır; sonuç dosyaları tek klasörde birleşir."""
    sahte_ollama.modeller += ["qwen3.5:9b"]
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri = kucuk_set(tmp_path / "ana.jsonl")
    ali, ikbal, ortak = tmp_path / "ali", tmp_path / "ikbal", tmp_path / "ortak"
    assert partlar.main(["sonraki", "--model", "qwen3.5:9b", "--veri", str(veri), "--cikti", str(ikbal)]) == 24
    assert {r["model"] for r in kayitlar(ikbal)} == {"qwen3.5:9b"}
    assert partlar.main(["sonraki", "--model", "qwen3.5:4b,gemma4:e4b", "--veri", str(veri),
                         "--cikti", str(ali)]) == 24
    assert {r["model"] for r in kayitlar(ali)} == {"qwen3.5:4b"}
    iz = deney.veri_ozeti(veri)
    assert {r["ayarlar"]["veri_ozeti"] for r in kayitlar(ali) + kayitlar(ikbal)} == {iz}
    # birleştirme: dosyaları tek klasöre kopyala; bitenler iki kişinin toplamıdır
    ortak.mkdir()
    for d in list(ali.glob("*.jsonl")) + list(ikbal.glob("*.jsonl")):
        (ortak / d.name).write_bytes(d.read_bytes())
    durum = {p["no"]: d for p, d in partlar.tablo(veri, ortak)}
    assert durum[1]["kalan"] == 0 and durum[3]["kalan"] == 0 and durum[2]["kalan"] == 24
    # model süzgeci listede yalnızca o kişinin parçalarını gösterir
    capsys.readouterr()
    partlar.main(["--model", "qwen3.5:9b", "--veri", str(veri), "--cikti", str(ortak)])
    cikti = capsys.readouterr().out
    assert "qwen3.5:9b" in cikti and "gemma4:e4b" not in cikti and "UYARI" not in cikti
    # set değişirse uyarı verir
    veri.write_text(veri.read_text(encoding="utf-8") + "\n", encoding="utf-8")
    partlar.main(["--veri", str(veri), "--cikti", str(ortak)])
    assert "UYARI" in capsys.readouterr().out
