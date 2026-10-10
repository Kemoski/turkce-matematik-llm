"""
Gerçek Ollama ile duman testleri. Varsayılan olarak atlanır; çalıştırmak için:
    pytest -m ollama
"""
import pytest

from cozucu.ayarlar import VARSAYILAN_MODEL
from cozucu.model_client import modelleri_listele
from cozucu.solvers import YONTEMLER

pytestmark = pytest.mark.ollama


def test_varsayilan_model_kurulu():
    assert VARSAYILAN_MODEL in modelleri_listele(), f"ollama pull {VARSAYILAN_MODEL}"


def test_demo_sorusu_pal_dogrulama():
    ornek = {"dogru_cevap": 33, "dogrulama": {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}}
    sonuc = YONTEMLER["pal_dogrulama"](VARSAYILAN_MODEL, "fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?", ornek)
    assert sonuc["hata"] is None
    assert sonuc["tahmin"] == 33
