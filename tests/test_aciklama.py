import pytest

from cozucu.aciklama import aciklama_uret, adimlara_bol, cozum_metni


@pytest.mark.parametrize("metin, beklenen", [
    ("**Adım 1:** f(4) yazılır.\n$$f(4)=16+12+5$$\n\n**Adım 2:** Toplanır.\n\\boxed{33}",
     ["**Adım 1:** f(4) yazılır.\n$$f(4)=16+12+5$$", "**Adım 2:** Toplanır.\n\\boxed{33}"]),
    ("1. Önce 4-2=2\n2. Sonra 2*4=8\n\\boxed{8}", ["1. Önce 4-2=2", "2. Sonra 2*4=8\n\\boxed{8}"]),
    ("İlk paragraf.\n\nİkinci paragraf.", ["İlk paragraf.", "İkinci paragraf."]),
    ("<think>gizli</think>Tek satır", ["Tek satır"]),
    ("", []), (None, []),
])
def test_adimlara_bol(metin, beklenen):
    assert adimlara_bol(metin) == beklenen


def test_cozum_metni_pal_ara_degerleri():
    metin = cozum_metni({"kod": "a = 2\ncevap = a * 3", "ara_degerler": [["a", "2"]], "ham_cikti": "```"})
    assert "Python kodu" in metin and "a = 2" in metin and "ara değerler: a = 2" in metin


def test_aciklama_uret(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "Soru f(4)'ü istiyor. 16 + 12 + 5 = 33 bulunur.")
    sonuc = aciklama_uret("qwen3.5:4b|bulut", "fx = x^2 + 3X + 5 ise f(4)?",
                          {"tahmin": 33.0, "cot_cikti": "Adım 1 ... \\boxed{33}", "kod": "cevap = 33"})
    prompt = sahte_ollama.cagrilar[0]["messages"][0]["content"]
    assert sonuc["hata"] is None and "33 bulunur" in sonuc["metin"]
    assert "Bulunan cevap: 33" in prompt and "Python kodu" in prompt
    assert sahte_ollama.cagrilar[0]["model"] == "qwen3.5:4b"  # çapraz modelde CoT modeli açıklar
