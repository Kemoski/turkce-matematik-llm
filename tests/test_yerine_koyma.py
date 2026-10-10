import pytest

from cozucu.verifiers.uzlasma import uzlasiyor_mu
from cozucu.verifiers.yerine_koyma import kontrol

KOK = {"tip": "kok", "ifade": "2*x + 3", "hedef": 11}
POZITIF_KOK = {"tip": "kok", "ifade": "x**2", "hedef": 9, "pozitif": True}
DEGER = {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}


@pytest.mark.parametrize("tahmin, dogrulama, beklenen", [
    (4, KOK, True), (4.0000000001, KOK, True), (5, KOK, False),
    (3, POZITIF_KOK, True), (-3, POZITIF_KOK, False),
    (33, DEGER, True), (33.0, DEGER, True), (32, DEGER, False),
    (None, KOK, None), (4, None, None), (4, {}, None),
    (4, {"tip": "kok", "ifade": "2*x +", "hedef": 1}, None),  # bozuk ifade → yapılamadı
    (4, {"tip": "bilinmeyen", "ifade": "x"}, None),
])
def test_kontrol(tahmin, dogrulama, beklenen):
    assert kontrol(tahmin, dogrulama) is beklenen


@pytest.mark.parametrize("a, b, beklenen", [
    (33, 33.0, True), (3.5, 3.50001, True), (33, 34, False), (None, 33, False), (None, None, False),
])
def test_uzlasma(a, b, beklenen):
    assert uzlasiyor_mu(a, b) is beklenen
