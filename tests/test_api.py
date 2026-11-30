"""Web arayüzü sunucusu (FastAPI): uç noktalar sahte Ollama ile."""
import pytest
from fastapi.testclient import TestClient

from api.sunucu import uygulama
from cozucu import ayarlar

PAL_33 = "```python\nkare = 4**2\ncevap = kare + 3*4 + 5\n```"


@pytest.fixture
def istemci(sahte_ollama, monkeypatch, tmp_path):
    monkeypatch.setattr(ayarlar, "SONUC_KLASORU", tmp_path / "results")
    sahte_ollama.yanitla(lambda p, g: PAL_33 if "Python programı" in p else
                         "**Adım 1:** 16 + 12 + 5\n**Adım 2:** \\boxed{33}")
    return TestClient(uygulama)


def test_ana_sayfa_ve_statik(istemci):
    assert "Türkçe Matematik Çözücü" in istemci.get("/").text
    assert istemci.get("/app.js").status_code == 200 and istemci.get("/style.css").status_code == 200


def test_modeller_ve_yontemler(istemci):
    assert istemci.get("/api/modeller").json()["modeller"] == ["gemma4:e4b", "qwen3.5:4b"]
    yontemler = istemci.get("/api/yontemler").json()
    assert [y["ad"] for y in yontemler] == ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]
    assert all(y["aciklama"] for y in yontemler)


def test_coz_adimlar_ve_ara_degerler(istemci):
    s = istemci.post("/api/coz", json={"model": "qwen3.5:4b", "yontem": "pal_dogrulama",
                                       "soru": "fx = x^2 + 3X + 5 ise f(4) kaçtır?"}).json()
    assert s["tahmin"] == 33 and s["guven"] == "yuksek"
    assert s["adimlar"] == ["**Adım 1:** 16 + 12 + 5", "**Adım 2:** \\boxed{33}"]
    assert s["ara_degerler"] == [["kare", "16"]]


def test_coz_test_ornegiyle_dogru_cevap_doner(istemci):
    s = istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "x",
                                       "ornek_id": "u2_0001", "veri": "v2"}).json()
    assert "dogru_cevap" in s and s["dogru_mu"] is False


def test_on_kontrol_ve_tuzak(istemci):
    s = istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "f(x) = 2x + 3 ise y(4) kaçtır?",
                                       "ornek_id": "t_0001", "veri": "tuzak"}).json()
    assert s["tanimsiz"] is True and "tanımlanmamış" in s["on_kontrol"]


def test_sicaklik_istekten_sonra_geri_alinir(istemci, sahte_ollama):
    istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "2+2?", "sicaklik": 0.6})
    assert sahte_ollama.cagrilar[-1]["options"]["temperature"] == 0.6 and ayarlar.SICAKLIK == 0.0


def test_coz_ingilizce_talimatla(istemci, sahte_ollama):
    istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "What is 2+2?", "dil": "en"})
    assert "Solve the question step by step" in sahte_ollama.cagrilar[-1]["messages"][-1]["content"]
    assert ayarlar.PROMPT_DILI == "tr"  # istekten sonra geri alınır
    assert istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "x", "dil": "de"}).status_code == 400


def test_dil_karsilastirma(istemci, tmp_path):
    import json
    for klasor, dogrular in (("ana", [1, 0, 0, 1]), ("ana_en", [1, 1, 1, 1]), ("ana_zh", [0, 0, 0, 1])):
        (tmp_path / "results" / klasor).mkdir(parents=True)
        satirlar = [{"id": f"s{i}", "model": "m", "yontem": "cot", "tur": "sozel", "zorluk": 1, "dogru_mu": bool(d),
                     "tahmin": 1, "dogru_cevap": 1, "ham_cikti": "x"} for i, d in enumerate(dogrular)]
        (tmp_path / "results" / klasor / "k.jsonl").write_text("\n".join(json.dumps(s) for s in satirlar), encoding="utf-8")
    v = istemci.get("/api/dil-karsilastirma").json()
    assert v["soru"] == 4 and v["ozet"][0]["turkce"] == 50.0 and v["ozet"][0]["hedef"] == 100.0
    assert v["konu"][0]["tur"] == "Sözel" and v["zorluk"][0]["zorluk"] == "Kolay"
    zh = istemci.get("/api/dil-karsilastirma?dil=zh").json()
    assert zh["dil_adi"] == "Çince" and zh["ozet"][0]["hedef"] == 25.0 and zh["ozet"][0]["fark"] == -25.0
    assert istemci.get("/api/dil-karsilastirma?dil=ar").status_code == 404  # sonuç klasörü yok
    assert istemci.get("/api/dil-karsilastirma?dil=de").status_code == 400


def test_hatali_istekler(istemci):
    assert istemci.post("/api/coz", json={"model": "m", "yontem": "yok", "soru": "a"}).status_code == 400
    assert istemci.post("/api/coz", json={"model": "m", "yontem": "cot", "soru": "  "}).status_code == 400


def test_acikla(istemci):
    a = istemci.post("/api/acikla", json={"model": "m", "soru": "s", "sonuc": {"tahmin": 33, "cot_cikti": "x"}}).json()
    assert a["hata"] is None and a["metin"]


def test_test_sorusu_filtre(istemci):
    q = istemci.get("/api/test-sorusu?veri=v2&zorluk=5").json()
    assert q["zorluk"] == 5 and q["veri"] == "v2"
    assert istemci.get("/api/test-sorusu?veri=yok").status_code == 404


def test_sonuclar_grafik_excel(istemci, tmp_path):
    from test_analiz_zorluk import v2_sonuclari
    kok = tmp_path / "results"
    (kok / "v2").mkdir(parents=True)
    v2_sonuclari(kok / "v2")
    assert [k["ad"] for k in istemci.get("/api/sonuclar/klasorler").json()] == ["results", "v2"]
    v = istemci.get("/api/sonuclar?klasor=v2").json()
    assert v["kayit"] == 300 and len(v["model_ozeti"]) == 30 and len(v["soru_matrisi"]) == 50
    png = istemci.get("/api/grafik?klasor=v2&ad=zorluk_egrisi")
    assert png.status_code == 200 and png.content[:4] == b"\x89PNG"
    xlsx = istemci.get("/api/excel?klasor=v2")
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"


def test_sonuc_klasoru_disina_cikilamaz(istemci, tmp_path):
    (tmp_path / "results").mkdir()
    for kotu in ("..", "../..", "v2/../../.."):
        assert istemci.get(f"/api/sonuclar?klasor={kotu}").status_code == 400
