"""Kural tabanlı ön kontrol: tanımlanmamış fonksiyon sorularını yakalar, geçerli soruları geçirir."""
import pytest

from cozucu import ayarlar
from cozucu.on_kontrol import kontrol_et
from cozucu.solvers import YONTEMLER


@pytest.mark.parametrize("soru", [
    "f(x) = 2x + 3 ise y(4) kaçtır?",
    "fx = x^2+3X ise g(2) değeri nedir?",
    "f(x) = x² - 1 ve g(x) = 2x ise h(3) kaçtır?",
    "f(x) = 3x - 5 olduğuna göre y(-2) = ?",
])
def test_tanimsiz_fonksiyon_yakalanir(soru):
    mesaj = kontrol_et(soru)
    assert mesaj and "tanımlanmamış" in mesaj


def test_mesaj_oneri_icerir():
    assert kontrol_et("f(x) = 2x + 3 ise y(4) kaçtır?") == \
        "Soruda y(x) tanımlanmamış; yalnızca f(x) verilmiş. f(x) mi demek istediniz?"


@pytest.mark.parametrize("soru", [
    "f(x) = 2x + 3 ise f(4) kaçtır?",
    "fx = x^2 + 3X + 5 ise f(4) kaçtır?",
    "f(x) = 2x + 3 ve f(a) = 11 ise a kaçtır?",
    "f(x) = x² ve g(x) = 2x - 1 ise (f∘g)(3) kaçtır?",
    "f(x) = x² ve g(x) = 2x - 1 olduğuna göre f(g(3)) değeri nedir?",
    "f(x) = 2x - 7 ise f⁻¹(-11) kaçtır?",
    "f(x) = 2x³ - 9x + 8 ise f(-1/2) kaçtır?",
    "fx = 2X^3 - 9X + 8 ise f(0,5) kaçtır?",
    "Ali'nin 12 elması var. 3 tanesini (yarısını değil) verdi. Kaç elması kaldı?",  # sözel
    "Bir kutuda 5 kalem (mavi) var.",
])
def test_gecerli_sorular_gecer(soru):
    assert kontrol_et(soru) is None


def test_v2_ve_pilot_setinde_yanlis_alarm_yok():
    from cozucu.ayarlar import PILOT_SET, PROJE_KOK
    from cozucu.veri import jsonl_oku
    for yol in (PILOT_SET, PROJE_KOK / "data" / "test_v2.jsonl"):
        if yol.exists():
            alarmlar = [q["soru"] for q in jsonl_oku(yol) if kontrol_et(q["soru"])]
            assert alarmlar == [], alarmlar[:3]


@pytest.mark.parametrize("yontem", list(YONTEMLER))
def test_on_kontrol_modeli_cagirmaz(sahte_ollama, yontem):
    sonuc = YONTEMLER[yontem]("qwen3.5:4b", "f(x) = 2x + 3 ise y(4) kaçtır?")
    assert sonuc["tanimsiz"] is True and sonuc["tahmin"] is None and "y(x)" in sonuc["on_kontrol"]
    assert sahte_ollama.cagrilar == []


def test_on_kontrol_kapatilabilir(sahte_ollama, monkeypatch):
    monkeypatch.setattr(ayarlar, "ON_KONTROL", False)
    YONTEMLER["cot"]("qwen3.5:4b", "f(x) = 2x + 3 ise y(4) kaçtır?")
    assert len(sahte_ollama.cagrilar) == 1
