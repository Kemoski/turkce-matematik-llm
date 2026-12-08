"""Ana set deneyini parçalara bölme (eval/partlar.py) ve süre sınırı: sahte Ollama ile."""
import json

from cozucu import model_client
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
    assert len(p) == 9 and [x["no"] for x in p] == list(range(1, 10))
    assert all(len(x["modeller"]) == 1 for x in p)  # her parça tek model: kişiler bölüşebilir
    assert p[0]["modeller"] == ["qwen3.5:4b"] and p[0]["yontemler"] == ["cot", "pal", "pal_dogrulama", "zero_shot"]
    assert [p[0]["hucre"], p[3]["hucre"], p[6]["hucre"]] == [50, 100, 50]
    assert all(x["yontemler"] == ["cot_sc"] for x in p[6:])  # cot_sc yalnızca son aşamada
    # pal_dogrulama önbellekten beslenebilsin diye cot ve pal'dan sonra gelir
    y = p[0]["yontemler"]
    assert y.index("pal_dogrulama") > max(y.index("cot"), y.index("pal"))


def test_durum_ve_sure_tahmini(tmp_path):
    veri = kucuk_set(tmp_path / "ana.jsonl")
    cikti = tmp_path / "sonuc"
    cikti.mkdir()
    (cikti / "x.jsonl").write_text(json.dumps({"id": "sozel1_0", "model": "qwen3.5:4b", "yontem": "cot",
                                               "sure_sn": 20.0, "ham_cikti": "\\boxed{5}"}) + "\n",
                                    encoding="utf-8")
    p1 = partlar.tablo(veri, cikti)[0][1]
    assert p1["soru"] == 12 and p1["toplam"] == 48 and p1["biten"] == 1 and p1["kalan"] == 47
    # küçük sette tüm sorular 1. aşamada; 2. aşamada yeni soru yok, süreler çift sayılmaz
    assert partlar.tablo(veri, cikti)[3][1]["toplam"] == 0
    # cot_sc ayrı yöntem olduğu için 3. aşamada aynı sorular yeniden sayılır
    assert partlar.tablo(veri, cikti)[6][1]["toplam"] == 12
    # cot için ölçülen 20 sn; pal ve zero_shot pilot tahmini; pal_dogrulama model çalıştırmaz
    pilot = partlar.PILOT_SURESI
    assert p1["kalan_sn"] == 11 * 20.0 + 12 * pilot[("qwen3.5:4b", "pal")] + 12 * pilot[("qwen3.5:4b", "zero_shot")]
    assert partlar.sure_metni(0) == "—" and partlar.sure_metni(3700) == "1 sa 02 dk"


def test_liste_ve_sonraki_parca(sahte_ollama, tmp_path, capsys):
    sahte_ollama.modeller += ["qwen3.5:9b"]
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    ortak = ["--veri", str(veri), "--cikti", str(cikti)]
    assert partlar.main(ortak) == 0
    assert "1. aşama" in capsys.readouterr().out
    assert partlar.main(["sonraki", *ortak]) == 48  # parça 1: 12 soru × 4 yöntem
    k = kayitlar(cikti)
    assert {(r["model"], r["yontem"]) for r in k} == {("qwen3.5:4b", y) for y in partlar.ANA_YONTEMLER}
    assert all(r["dogru_mu"] for r in k) and k[0]["zorluk_etiket"] in ("Kolay", "Zor")
    assert partlar.main(["sonraki", *ortak]) == 48  # parça 2: gemma
    assert partlar.main(["1", *ortak]) == 0          # parça 1 zaten bitti
    # 2. aşamada hücre başına 100 soru istenir ama küçük sette hepsi 1. aşamada çözüldüğünden iş kalmaz
    assert partlar.tablo(veri, cikti)[3][1]["kalan"] == 0
    # önbellek deney kayıtlarıyla karışmaz (alt klasörde durur, birleştirmeye girmez)
    assert (cikti / "onbellek" / "yanitlar.jsonl").exists()
    assert not model_client._onbellek_dosyasi  # arayüz ve diğer betikler önbelleksiz kalır


def test_listede_olmayan_model_calisir(sahte_ollama, tmp_path):
    """4. ve 5. modeller için: --model ile verilen yeni ad sessizce atlanmamalı."""
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    assert partlar.main(["sonraki", "--model", "yeni:7b", "--veri", str(veri), "--cikti", str(cikti)]) == 48
    assert {r["model"] for r in kayitlar(cikti)} == {"yeni:7b"}


def test_hepsi_tum_parcalari_calistirir(sahte_ollama, tmp_path, capsys):
    sahte_ollama.modeller += ["qwen3.5:9b"]
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    # 1. aşama 12 soru × 4 yöntem; 2. aşamada yeni soru yok; 3. aşama cot_sc 12 soru
    assert partlar.main(["hepsi", "--model", "qwen3.5:9b", "--veri", str(veri), "--cikti", str(cikti)]) == 60
    assert "Tüm parçalar tamamlandı" in capsys.readouterr().out
    assert all(c["options"]["num_predict"] == 4096 for c in sahte_ollama.cagrilar)


def test_hepsi_ilerleme_yoksa_durur(sahte_ollama, tmp_path, capsys):
    """Gece boyu aynı sorularda dönüp durmasın: ilerlemeyen parçada tüm çalışma durur."""
    sahte_ollama.zaman_asimi = True
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    assert partlar.main(["hepsi", "--model", "qwen3.5:4b", "--veri", str(veri), "--cikti", str(cikti)]) == 3
    assert "ilerlemedi" in capsys.readouterr().out


def test_tekrar_limiti_kalici_hata_sayilir(sahte_ollama, tmp_path):
    """Modelin döngüye girmesi yeniden denenmez; soru cevapsız kaydedilip geçilir."""
    hata = deney.kayit_olustur({"id": "a", "soru": "s"}, "phi4-mini:latest", "cot", {
        "tahmin": None, "hata": 'Ollama HTTP hatası: 500 {"error":"prediction aborted, token repeat limit reached"}'})
    assert not deney.gecici_hata_mi(hata) and hata["dogru_mu"] is False
    assert deney.gecici_hata_mi({"hata": "Ollama HTTP hatası: 500 internal"})


def test_supheli_yanitta_model_yeniden_yuklenip_tekrar_denenir(sahte_ollama):
    """Bozulmuş Ollama boş yanıt verir; model boşaltılıp yeniden yüklenince düzgün cevap gelir."""
    sahte_ollama.yanitla(["", "\\boxed{5}"])
    y = model_client.uret("phi4-mini:latest", "soru")
    assert y["metin"] == "\\boxed{5}" and y["hata"] is None and y["yeniden_yuklendi"]
    assert sahte_ollama.bosaltmalar == 1 and len(sahte_ollama.cagrilar) == 2


def test_anlamsiz_tekrar_da_supheli(sahte_ollama):
    sahte_ollama.yanitla(["Mark " * 300, "\\boxed{7}"])
    assert model_client.uret("phi4-mini:latest", "soru")["metin"] == "\\boxed{7}"
    assert sahte_ollama.bosaltmalar == 1


def test_normal_yanitta_yeniden_yukleme_yok(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "Adım adım: 2 + 3 = 5. \\boxed{5}")
    model_client.uret("qwen3.5:4b", "soru")
    assert sahte_ollama.bosaltmalar == 0 and len(sahte_ollama.cagrilar) == 1


def test_yeniden_yuklemeden_sonra_da_bos_ise_kalici_ve_onbellege_girmez(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "   ")
    model_client.onbellek_ac(tmp_path)
    try:
        y = model_client.uret("phi4-mini:latest", "soru")
        assert y["hata"] == model_client.HEMEN_DURDU and not model_client.gecici_hata(y["hata"])
        assert not (tmp_path / "yanitlar.jsonl").exists() or not (tmp_path / "yanitlar.jsonl").read_text().strip()
    finally:
        model_client.onbellek_kapat()
    # bu kurallar eklenmeden önce hatasız kaydedilmiş boş yanıtlar yeniden denenir
    assert deney.gecici_hata_mi({"yontem": "pal", "hata": None, "ham_cikti": "", "token": 1})
    assert deney.gecici_hata_mi({"yontem": "pal_dogrulama", "hata": None, "kod_hatasi": deney.KOD_YOK,
                                 "ham_cikti": "### CoT çözümü\nx \\boxed{5}\n\n### PAL çıktısı\n"})
    # PAL döngüye girdiyse (kod aranmadı) kayıt tamamdır, yeniden denenmez
    assert not deney.gecici_hata_mi({"yontem": "pal_dogrulama", "hata": None, "kod_hatasi": None,
                                     "ham_cikti": "### CoT çözümü\nx \\boxed{5}\n\n### PAL çıktısı\n"})
    assert not deney.gecici_hata_mi({"yontem": "cot", "hata": None, "ham_cikti": "\\boxed{5}"})


def test_pal_dogrulama_bir_kismi_gecici_hataysa_yeniden_denenir(sahte_ollama):
    import requests
    from cozucu.solvers import pal_dogrulama

    def uretici(p, g):
        if "Python programı" in p:
            raise requests.Timeout("zaman aşımı")
        return "\\boxed{5}"
    sahte_ollama.yanitla(uretici)
    r = pal_dogrulama.coz("m", "soru")
    assert model_client.gecici_hata(r["hata"]) and r["cot_cevap"] == 5


def test_on_kontrol_kapaliyken_reddedilen_kayit_yeniden_denenir():
    from cozucu import ayarlar
    kayit = {"yontem": "cot", "hata": None, "ham_cikti": "Soruda d(x) tanımlanmamış", "on_kontrol": True}
    ayarlar.ON_KONTROL = True
    assert not deney.gecici_hata_mi(kayit)
    ayarlar.ON_KONTROL = False
    assert deney.gecici_hata_mi(kayit)


def test_kurulu_olmayan_model_atlanir(sahte_ollama, tmp_path, capsys):
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    assert partlar.main(["hepsi", "--model", "yok:1b", "--veri", str(veri), "--cikti", str(cikti)]) == 0
    assert "kurulu olmayan" in capsys.readouterr().out and not sahte_ollama.cagrilar


def test_ozet_dongu_sayisi():
    import pandas as pd
    from eval import analiz
    df = pd.DataFrame({"model": ["m"] * 4, "yontem": ["pal"] * 4, "dogru_mu": [True, False, False, False],
                       "kod_hatasi": [None] * 4, "sure_sn": [1] * 4, "token": [1] * 4,
                       "hata": [None, 'HTTP 500 {"error":"prediction aborted, token repeat limit reached"}', None, None]})
    s = analiz.ozet_tablosu(df).iloc[0]
    assert s["dongu"] == 1 and s["dongu_orani"] == 25.0


def test_iki_turlu_okunan_ayrac_iki_yonde_dogru_notlanir():
    # doğru cevap ondalık: "2,625" → 2,625 kabul; doğru cevap binlik: "2,625" → 2625 zaten doğru
    k = deney.kayit_olustur({"id": "a", "soru": "s", "dogru_cevap": 2.625}, "m", "cot",
                            {"tahmin": 2625.0, "ham_cikti": "\\boxed{2,625}"})
    assert k["dogru_mu"] and k["tahmin"] == 2.625 and k["ayrac_duzeltme"]
    k = deney.kayit_olustur({"id": "b", "soru": "s", "dogru_cevap": 2625}, "m", "cot",
                            {"tahmin": 2625.0, "ham_cikti": "\\boxed{2,625}"})
    assert k["dogru_mu"] and not k["ayrac_duzeltme"]
    k = deney.kayit_olustur({"id": "c", "soru": "s", "dogru_cevap": 7}, "m", "cot",
                            {"tahmin": 2625.0, "ham_cikti": "\\boxed{2,625}"})
    assert not k["dogru_mu"]


def test_yuzde_cevapli_soruda_oran_dogru_sayilir():
    k = deney.kayit_olustur({"id": "gsm8k_806", "soru": "s", "dogru_cevap": 70}, "m", "cot",
                            {"tahmin": 0.7, "ham_cikti": "\\boxed{0.7}"})
    assert k["dogru_mu"] and k["tahmin"] == 70 and k["ayrac_duzeltme"]
    # listede olmayan soruda ×100 eşleşmesi kabul edilmez (gsm8k_413: cevap 25 mum)
    k = deney.kayit_olustur({"id": "gsm8k_413", "soru": "s", "dogru_cevap": 25}, "m", "cot",
                            {"tahmin": 0.25, "ham_cikti": "\\boxed{0.25}"})
    assert not k["dogru_mu"]


def test_yuzde_duzeltmesi_eski_kayitlara_yuklemede_uygulanir(tmp_path):
    from eval import analiz
    (tmp_path / "a.jsonl").write_text(json.dumps({"id": "gsm8k_1094", "model": "m", "yontem": "cot", "dogru_cevap": 25.0,
                                                  "tahmin": 0.25, "dogru_mu": False, "ham_cikti": "\\boxed{0.25}"}) + "\n",
                                      encoding="utf-8")
    df = analiz.yukle(tmp_path)
    assert df.loc[0, "dogru_mu"] and df.loc[0, "tahmin"] == 25


def test_pal_dogrulama_model_cagirmaz(sahte_ollama, tmp_path):
    """Parça 1'de soru başına 3 model çağrısı olur (cot, pal, zero_shot); pal_dogrulama 0 ekler."""
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python programı" in p else "\\boxed{5}")
    veri, cikti = kucuk_set(tmp_path / "ana.jsonl"), tmp_path / "sonuc"
    assert partlar.main(["1", "--veri", str(veri), "--cikti", str(cikti)]) == 48
    assert len(sahte_ollama.cagrilar) == 12 * 3
    kayit = {(r["id"], r["yontem"]): r for r in kayitlar(cikti)}
    for (i, y), r in kayit.items():
        if y == "pal_dogrulama":
            assert r["cot_cevap"] == kayit[(i, "cot")]["tahmin"] and r["pal_cevap"] == kayit[(i, "pal")]["tahmin"]
            assert r["uzlasma"] is True


def test_onbellek_diskten_okunur_ve_yalniz_sicaklik_sifirda_calisir(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "\\boxed{5}")
    model_client.onbellek_ac(tmp_path)
    try:
        ilk = model_client.uret("qwen3.5:4b", "soru")
        assert model_client.uret("qwen3.5:4b", "soru") == ilk
        assert len(sahte_ollama.cagrilar) == 1
        model_client.uret("qwen3.5:4b", "soru", sicaklik=0.7, tohum=42)  # cot_sc örneği önbelleğe girmez
        model_client.uret("qwen3.5:4b", "soru", sicaklik=0.7, tohum=42)
        assert len(sahte_ollama.cagrilar) == 3
        # kesintiden sonra (yeni süreç gibi) diskten yüklenir
        model_client.onbellek_kapat()
        model_client.onbellek_ac(tmp_path)
        assert model_client.uret("qwen3.5:4b", "soru") == ilk
        assert len(sahte_ollama.cagrilar) == 3
    finally:
        model_client.onbellek_kapat()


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
    assert partlar.main(["sonraki", "--model", "qwen3.5:9b", "--veri", str(veri), "--cikti", str(ikbal)]) == 48
    assert {r["model"] for r in kayitlar(ikbal)} == {"qwen3.5:9b"}
    assert partlar.main(["sonraki", "--model", "qwen3.5:4b,gemma4:e4b", "--veri", str(veri),
                         "--cikti", str(ali)]) == 48
    assert {r["model"] for r in kayitlar(ali)} == {"qwen3.5:4b"}
    iz = deney.veri_ozeti(veri)
    assert {r["ayarlar"]["veri_ozeti"] for r in kayitlar(ali) + kayitlar(ikbal)} == {iz}
    # birleştirme: dosyaları tek klasöre kopyala; bitenler iki kişinin toplamıdır
    ortak.mkdir()
    for d in list(ali.glob("*.jsonl")) + list(ikbal.glob("*.jsonl")):
        (ortak / d.name).write_bytes(d.read_bytes())
    durum = {p["no"]: d for p, d in partlar.tablo(veri, ortak)}
    assert durum[1]["kalan"] == 0 and durum[3]["kalan"] == 0 and durum[2]["kalan"] == 48
    # model süzgeci listede yalnızca o kişinin parçalarını gösterir
    capsys.readouterr()
    partlar.main(["--model", "qwen3.5:9b", "--veri", str(veri), "--cikti", str(ortak)])
    cikti = capsys.readouterr().out
    assert "qwen3.5:9b" in cikti and "gemma4:e4b" not in cikti and "UYARI" not in cikti
    # set değişirse uyarı verir
    veri.write_text(veri.read_text(encoding="utf-8") + "\n", encoding="utf-8")
    partlar.main(["--veri", str(veri), "--cikti", str(ortak)])
    assert "UYARI" in capsys.readouterr().out
