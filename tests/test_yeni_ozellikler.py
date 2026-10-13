"""v2 prompt ve doğrulama değişiklikleri: PAL düzeltmesi, TANIMSIZ, çapraz model, düşünme modu."""
import pytest

from cozucu import ayarlar
from cozucu.solvers import YONTEMLER
from cozucu.solvers.pal_dogrulama import final_sec, modelleri_ayir
from eval import calistir as deney

SORU = "fx = x^2 + 3X + 5 ise f(4) kaçtır?"
ORNEK = {"id": "x", "soru": SORU, "dogru_cevap": 33,
         "dogrulama": {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}}


def pal_mi(prompt):
    return "Python programı" in prompt or "Python kodu" in prompt


# ---------- PAL kod düzeltmesi ----------

def test_pal_hatali_kodu_hata_mesajiyla_duzeltir(sahte_ollama):
    sahte_ollama.yanitla(["```python\nimport sympy\ncevap = sp.Integer(33)\n```",   # NameError: sp
                          "```python\nimport sympy\ncevap = sympy.Integer(33)\n```"])
    sonuc = YONTEMLER["pal"]("m", SORU)
    assert sonuc["tahmin"] == 33.0 and sonuc["duzeltme"] is True and sonuc["kod_hatasi"] is None
    assert "NameError" in sonuc["ilk_kod_hatasi"]
    duzeltme_prompt = sahte_ollama.cagrilar[1]["messages"][0]["content"]
    assert "NameError" in duzeltme_prompt and "sp.Integer(33)" in duzeltme_prompt
    assert sonuc["token"] > 0 and sonuc["girdi_token"] > 0


def test_pal_duzeltme_kapatilabilir(sahte_ollama, monkeypatch):
    monkeypatch.setattr(ayarlar, "PAL_DUZELTME", False)
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 1 / 0\n```")
    sonuc = YONTEMLER["pal"]("m", SORU)
    assert sonuc["duzeltme"] is False and len(sahte_ollama.cagrilar) == 1


def test_pal_ara_degerleri_doner(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "```python\nkare = 4**2\nucx = 3*4\ncevap = kare + ucx + 5\n```")
    assert YONTEMLER["pal"]("m", SORU)["ara_degerler"] == [["kare", "16"], ["ucx", "12"]]


# ---------- TANIMSIZ ----------

def test_prompt_tanimsiz_kurali_ve_ucuncu_ornek(sahte_ollama):
    YONTEMLER["cot"]("m", SORU)
    YONTEMLER["pal"]("m", SORU)
    cot_p, pal_p = (c["messages"][0]["content"] for c in sahte_ollama.cagrilar[:2])
    assert "TANIMSIZ" in cot_p and "TANIMSIZ" in pal_p and "Örnek 3" in pal_p and "sympy.Eq" in pal_p


@pytest.mark.parametrize("cot_metin, pal_metin, tanimsiz, guven", [
    ("y verilmemiş \\boxed{TANIMSIZ}", '```python\ncevap = "TANIMSIZ"\n```', True, "yuksek"),
    ("y verilmemiş \\boxed{TANIMSIZ}", "```python\ncevap = 1 / 0\n```", True, "orta"),
    ("y verilmemiş \\boxed{TANIMSIZ}", "```python\ncevap = 7\n```", True, "dusuk"),
    ("\\boxed{33}", '```python\ncevap = "TANIMSIZ"\n```', False, "dusuk"),
])
def test_pal_dogrulama_tanimsiz(sahte_ollama, monkeypatch, cot_metin, pal_metin, tanimsiz, guven):
    monkeypatch.setattr(ayarlar, "PAL_DUZELTME", False)
    sahte_ollama.yanitla(lambda p, g: pal_metin if pal_mi(p) else cot_metin)
    sonuc = YONTEMLER["pal_dogrulama"]("m", "Bir soru", None)
    assert sonuc["tanimsiz"] is tanimsiz and sonuc["guven"] == guven
    if not tanimsiz:
        assert sonuc["tahmin"] == 33  # CoT önceliği


def test_cot_sc_tanimsiz_cogunlugu(sahte_ollama):
    sahte_ollama.yanitla(["\\boxed{TANIMSIZ}", "\\boxed{5}", "\\boxed{TANIMSIZ}"])
    sonuc = YONTEMLER["cot_sc"]("m", "Bir soru")
    assert sonuc["tanimsiz"] is True and sonuc["tahmin"] is None
    assert sonuc["oy_dagilimi"] == {"5": 1, "TANIMSIZ": 2} and sonuc["guven"] == "orta"


@pytest.mark.parametrize("yontem", ["zero_shot", "cot"])
def test_tek_cagrili_tanimsiz(sahte_ollama, yontem):
    sahte_ollama.yanitla(lambda p, g: "Başlangıç miktarı verilmemiş, 3 eklense bile \\boxed{TANIMSIZ}")
    sonuc = YONTEMLER[yontem]("m", "Ali'nin bir miktar elması var, 3 elma aldı. Kaç elması oldu?")
    assert sonuc["tanimsiz"] is True and sonuc["tahmin"] is None


# ---------- Final seçim ve çapraz model ----------

def test_final_sec_cot_oncelikli():
    assert final_sec(33, 30, False, None) == 33
    assert final_sec(None, 30, False, None) == 30
    dog = {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}
    assert final_sec(30, 33, False, dog) == 33  # yerine koymayı geçen her zaman önce


def test_capraz_model(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 33\n```" if pal_mi(p) else "\\boxed{33}")
    sonuc = YONTEMLER["pal_dogrulama"]("qwen3.5:4b|bulut:cloud", SORU, ORNEK)
    modeller = [c["model"] for c in sahte_ollama.cagrilar]
    assert modeller == ["qwen3.5:4b", "bulut:cloud"]
    assert (sonuc["cot_model"], sonuc["pal_model"], sonuc["guven"]) == ("qwen3.5:4b", "bulut:cloud", "yuksek")
    assert modelleri_ayir("a") == ("a", "a")


# ---------- Deney betiği ----------

def test_tuzak_sorusu_puanlamasi():
    tuzak = {"id": "t", "soru": "s", "dogru_cevap": None, "beklenen": "tanimsiz"}
    assert deney.dogru_mu(tuzak, {"tanimsiz": True}) is True
    assert deney.dogru_mu(tuzak, {"tahmin": 5, "tanimsiz": False}) is False
    normal = {"id": "n", "soru": "s", "dogru_cevap": 5}
    assert deney.dogru_mu(normal, {"tahmin": None, "tanimsiz": True}) is False  # yanlış alarm


def test_dusunme_modu_ayri_etiketle_kaydedilir(sahte_ollama, tmp_path):
    from cozucu.veri import jsonl_oku
    sahte_ollama.yanitla(lambda p, g: "\\boxed{1}")
    args = ["--model", "qwen3.5:4b", "--yontem", "cot", "--n", "2", "--cikti", str(tmp_path)]
    deney.main(args)
    assert deney.main(args + ["--dusunme"]) == 2  # normal kayıtlar düşünme koşulunu "tamamlamaz"
    assert sahte_ollama.cagrilar[-1]["think"] is True and sahte_ollama.cagrilar[0]["think"] is False
    modeller = {k["model"] for d in tmp_path.glob("*.jsonl") for k in jsonl_oku(d)}
    assert modeller == {"qwen3.5:4b", "qwen3.5:4b +dusunme"}


def test_on_kontrol_kapali_secenegi(sahte_ollama, tmp_path):
    ornek = [{"id": "t1", "soru": "f(x) = 2x + 3 ise y(4) kaçtır?", "dogru_cevap": None, "beklenen": "tanimsiz"}]
    import json
    yol = tmp_path / "tuzak.jsonl"
    yol.write_text(json.dumps(ornek[0], ensure_ascii=False) + "\n", encoding="utf-8")
    deney.main(["--model", "m", "--yontem", "cot", "--veri", str(yol), "--cikti", str(tmp_path / "a")])
    assert sahte_ollama.cagrilar == []  # ön kontrol yakaladı
    deney.main(["--model", "m", "--yontem", "cot", "--veri", str(yol), "--cikti", str(tmp_path / "b"),
                "--on-kontrol-kapali"])
    assert len(sahte_ollama.cagrilar) == 1
