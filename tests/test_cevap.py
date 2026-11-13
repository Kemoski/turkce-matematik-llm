import pytest

from cozucu.cevap import (boxed_icerikleri, cevabi_ayikla, dusunceyi_sil, esit_mi,
                          sayiya_cevir)


@pytest.mark.parametrize("metin, beklenen", [
    ("42", 42), ("-7", -7), ("3,5", 3.5), ("3.5", 3.5), ("0,25", 0.25),
    ("1.000", 1000), ("1.450.000", 1450000), ("1,000", 1000), ("12,500,000", 12500000),
    ("1.234,5", 1234.5), ("1,234.5", 1234.5), ("7/2", 3.5), ("-7/2", -3.5),
    ("%40", 40), ("$18", 18), ("18 ₺", 18), ("18 TL", 18), ("2.25", 2.25), ("0.125", 0.125),
    ("18.", 18), ("−5", -5), ("abc", None), ("", None), ("5/0", None), ("0,125", 0.125),
])
def test_sayiya_cevir(metin, beklenen):
    assert sayiya_cevir(metin) == beklenen


@pytest.mark.parametrize("metin, tahmin, beklenen", [
    ("Sonuç \\boxed{2,625}", 2625, 2.625), ("\\boxed{2.625}", 2625, 2.625), ("\\boxed{-6,375}", -6375, -6.375),
    ("\\boxed{2625}", 2625, None), ("\\boxed{12,500,000}", 12500000, None), ("\\boxed{3,5}", 3.5, None),
])
def test_ondalik_okuma(metin, tahmin, beklenen):
    from cozucu.cevap import ondalik_okuma
    assert ondalik_okuma(metin, tahmin) == beklenen


@pytest.mark.parametrize("metin, beklenen", [
    # \boxed{} önceliklidir
    ("Önce 16 - 3 = 13 bulunur. Cevap: 12. Sonuç \\boxed{18}", 18),
    ("\\boxed{x = 4}", 4),
    ("\\boxed{33 \\text{ dolar}}", 33),
    ("\\boxed{\\frac{7}{2}}", 3.5),
    ("\\boxed{\\dfrac{-1}{4}}", -0.25),
    ("ilk \\boxed{3} sonra düzeltme \\boxed{5}", 5),
    ("\\boxed{1.000}", 1000),
    # "Cevap:" ikinci öncelik
    ("16 - 3 - 4 = 9 yumurta kalır. Cevap: 18 dolar.", 18),
    ("Cevap: 16 - 7 = 9", 9),
    ("cevap = 3,5", 3.5),
    # son sayı
    ("Toplam 9 * 2 = 18 dolar kazanır.", 18),
    ("f(-2) = -18 + 1 = -17", -17),
    ("x - 5 sonucu 7", 7),
    # düşünme bloğu silinir
    ("<think>belki \\boxed{99}</think> Sonuç \\boxed{7}", 7),
    ("<think>uzun düşünme 99", None),
    ("hiç sayı yok", None),
    ("", None),
])
def test_cevabi_ayikla(metin, beklenen):
    assert cevabi_ayikla(metin) == beklenen


@pytest.mark.parametrize("metin, tanimsiz", [
    ("y(x) hiç verilmemiş. \\boxed{TANIMSIZ}", True),
    ("\\boxed{\\text{Tanımsız}}", True),
    ("Gerçek çözüm yok. Cevap: tanımsız", True),
    ("Önce tanımsız sandım ama 4 çıktı. \\boxed{4}", False),  # açıklamadaki kelime sayılmaz
    ("\\boxed{12}", False),
    ("", False),
])
def test_tanimsiz_mi(metin, tanimsiz):
    from cozucu.cevap import tanimsiz_mi
    assert tanimsiz_mi(metin) is tanimsiz
    if tanimsiz:
        assert cevabi_ayikla("x = 4 için f(4) = 33 olurdu ama " + metin) is None


def test_boxed_ic_ice_parantez():
    assert boxed_icerikleri("\\boxed{\\frac{1}{2}}") == ["\\frac{1}{2}"]


def test_dusunceyi_sil():
    assert dusunceyi_sil("<think>a</think>b") == "b"
    assert dusunceyi_sil("a</think>b") == "b"
    assert dusunceyi_sil(None) == ""


@pytest.mark.parametrize("a, b, sonuc", [
    (33, 33.0, True), (3.5, 3.50001, True), (1000, 1000.2, False),
    (0, 0.0, True), (None, 3, False), (3, None, False), (-4, 4, False),
])
def test_esit_mi(a, b, sonuc):
    assert esit_mi(a, b) is sonuc
