"""Sahte Ollama ile tüm yöntemlerin uçtan uca testi (gerçek model gerekmez)."""
import pytest

from cozucu.solvers import YONTEMLER
from cozucu.solvers.cot_sc import cogunluk

SORU = "fx = x^2 + 3X + 5 ise f(4) kaçtır?"
ORNEK = {"id": "fonk_0001", "soru": SORU, "dogru_cevap": 33,
         "dogrulama": {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}}
PAL_33 = "```python\nx = 4\ncevap = x**2 + 3*x + 5\n```"
PAL_HATALI = "```python\ncevap = 1 / 0\n```"


def yontem_gore(cot_metin: str, pal_metin: str):
    """Prompt'a bakarak CoT mu PAL mı istendiğini anlayan sahte yanıtlayıcı."""
    return lambda prompt, govde: pal_metin if "Python programı" in prompt else cot_metin


def test_yontem_sozlugu():
    assert list(YONTEMLER) == ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]


@pytest.mark.parametrize("yontem", ["zero_shot", "cot"])
def test_tek_cagrili_yontemler(sahte_ollama, yontem):
    sahte_ollama.yanitla(lambda p, g: "16 + 12 + 5 = 33\n\\boxed{33}")
    sonuc = YONTEMLER[yontem]("qwen3.5:4b", SORU, ORNEK)
    assert sonuc["tahmin"] == 33 and sonuc["hata"] is None
    assert sonuc["token"] > 0 and sonuc["sure_sn"] >= 0 and "boxed" in sonuc["ham_cikti"]
    assert len(sahte_ollama.cagrilar) == 1
    assert sahte_ollama.cagrilar[0]["options"]["temperature"] == 0.0
    assert SORU in sahte_ollama.cagrilar[0]["messages"][0]["content"]


def test_zero_shot_ve_cot_promptlari_farkli(sahte_ollama):
    YONTEMLER["zero_shot"]("m", SORU)
    YONTEMLER["cot"]("m", SORU)
    zs, cot = (c["messages"][0]["content"] for c in sahte_ollama.cagrilar)
    assert "Açıklama yazma" in zs and "adım adım" in cot


def test_cot_sc_cogunluk_oyu(sahte_ollama):
    sahte_ollama.yanitla(["\\boxed{33}", "\\boxed{32}", "\\boxed{33.0}"])
    sonuc = YONTEMLER["cot_sc"]("qwen3.5:4b", SORU)
    assert sonuc["tahmin"] == 33
    assert sonuc["oy_dagilimi"] == {"33": 2, "32": 1}
    assert sonuc["oy_orani"] == pytest.approx(0.667) and sonuc["guven"] == "orta"
    sicakliklar = [c["options"]["temperature"] for c in sahte_ollama.cagrilar]
    tohumlar = [c["options"]["seed"] for c in sahte_ollama.cagrilar]
    assert sicakliklar == [0.7] * 3 and len(set(tohumlar)) == 3


def test_cogunluk_esitlikte_ilk_ve_none_sayilmaz():
    assert cogunluk([5, 6, 7]) == (5, [(5, 1), (6, 1), (7, 1)])
    assert cogunluk([None, 4, None]) == (4, [(4, 1)])
    assert cogunluk([None, None]) == (None, [])


def test_pal(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: PAL_33)
    sonuc = YONTEMLER["pal"]("qwen3.5:4b", SORU)
    assert sonuc["tahmin"] == 33.0 and sonuc["kod_hatasi"] is None
    assert "cevap = x**2" in sonuc["kod"]
    prompt = sahte_ollama.cagrilar[0]["messages"][0]["content"]
    assert "Örnek 1" in prompt and "Örnek 2" in prompt  # few-shot örnekler eklendi


def test_pal_kod_hatasi_kayda_gecer(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "```python\nimport os\ncevap = 1\n```")
    sonuc = YONTEMLER["pal"]("qwen3.5:4b", SORU)
    assert sonuc["tahmin"] is None and "Yasaklı import" in sonuc["kod_hatasi"]


def test_pal_dogrulama_uzlasma_yuksek_guven(sahte_ollama):
    sahte_ollama.yanitla(yontem_gore("\\boxed{33}", PAL_33))
    sonuc = YONTEMLER["pal_dogrulama"]("qwen3.5:4b", SORU, ORNEK)
    assert (sonuc["tahmin"], sonuc["cot_cevap"], sonuc["pal_cevap"]) == (33, 33, 33)
    assert sonuc["uzlasma"] is True and sonuc["yerine_koyma"] is True
    assert (sonuc["guven"], sonuc["guven_skoru"]) == ("yuksek", 1.0)
    assert len(sahte_ollama.cagrilar) == 2


def test_pal_dogrulama_uzlasma_yok_yerine_koymayi_gecen_secilir(sahte_ollama):
    sahte_ollama.yanitla(yontem_gore("\\boxed{33}", "```python\ncevap = 30\n```"))
    sonuc = YONTEMLER["pal_dogrulama"]("qwen3.5:4b", SORU, ORNEK)
    assert sonuc["uzlasma"] is False and sonuc["tahmin"] == 33  # CoT cevabı testi geçti
    assert sonuc["guven"] == "dusuk"


def test_pal_dogrulama_anlasmazlikta_cot_tercih_edilir(sahte_ollama):
    # Pilot deneyde anlaşmazlıklarda CoT çok daha sık haklıydı → serbest soruda CoT cevabı seçilir
    sahte_ollama.yanitla(yontem_gore("\\boxed{33}", "```python\ncevap = 30\n```"))
    sonuc = YONTEMLER["pal_dogrulama"]("qwen3.5:4b", SORU, None)
    assert sonuc["tahmin"] == 33 and sonuc["yerine_koyma"] is None and sonuc["guven"] == "dusuk"


def test_pal_dogrulama_pal_hatasinda_cot_orta_guven(sahte_ollama):
    sahte_ollama.yanitla(yontem_gore("\\boxed{33}", PAL_HATALI))
    sonuc = YONTEMLER["pal_dogrulama"]("qwen3.5:4b", SORU, None)
    assert sonuc["tahmin"] == 33 and sonuc["pal_cevap"] is None
    assert "ZeroDivisionError" in sonuc["kod_hatasi"] and sonuc["guven"] == "orta"


@pytest.mark.parametrize("yontem", list(YONTEMLER))
def test_ollama_kapaliyken_cokmez(sahte_ollama, yontem):
    sahte_ollama.kapali = True
    sonuc = YONTEMLER[yontem]("qwen3.5:4b", SORU, ORNEK)
    assert sonuc["tahmin"] is None and "bağlanılamadı" in sonuc["hata"]


@pytest.mark.parametrize("yontem", list(YONTEMLER))
def test_zaman_asiminda_cokmez(sahte_ollama, yontem):
    sahte_ollama.zaman_asimi = True
    sonuc = YONTEMLER[yontem]("qwen3.5:4b", SORU, ORNEK)
    assert sonuc["tahmin"] is None and "Zaman aşımı" in sonuc["hata"]
