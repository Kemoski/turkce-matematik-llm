"""v2 test seti: zorluk kuralı, tip dengesi, cevapların SymPy ile doğrulanması, determinizm."""
import re
from collections import Counter

import pytest
import sympy

from cozucu.ayarlar import GSM8K_TR_V02, PILOT_SET
from cozucu.cevap import esit_mi
from cozucu.veri import jsonl_oku
from cozucu.verifiers.yerine_koyma import kontrol
from data.uret_sorular import polinom_yaz
from data.uret_sorular_v2 import TARIF, uretilen_sorular_v2
from data.zorluk import adim_puani, adim_sayisi, sozel_ozellikleri, uretilen_zorluk

x = sympy.Symbol("x")


@pytest.fixture(scope="module")
def uretilen():
    return uretilen_sorular_v2()


def test_tarif_zorluk_kurali_ile_tutarli():
    for seviye, satirlar in TARIF.items():
        assert sum(adet for *_, adet in satirlar) == 30
        for tip, derece, kesirli, _ in satirlar:
            assert uretilen_zorluk(tip, derece, kesirli) == seviye, (tip, derece, kesirli)


def test_seviye_basina_30_ve_yazim_dengeli(uretilen):
    assert len(uretilen) == 150
    for seviye in range(1, 6):
        s = [q for q in uretilen if q["zorluk"] == seviye]
        assert len(s) == 30
        assert Counter(q["yazim"] for q in s) == {"standart": 15, "gayriresmi": 15}


def test_tum_cevaplar_yerine_koyma_ile_dogrulanir(uretilen):
    for q in uretilen:
        assert kontrol(q["dogru_cevap"], q["dogrulama"]) is True, q["soru"]


def test_degerler_sympy_ile_yeniden_hesaplanir(uretilen):
    for q in uretilen:
        d = q["dogrulama"]
        if d["tip"] == "deger":
            beklenen = float(sympy.sympify(d["ifade"]).subs(x, sympy.nsimplify(d["x"])))
            assert esit_mi(q["dogru_cevap"], beklenen), q["soru"]


def test_denklemlerin_tek_cozumu_var(uretilen):
    for q in uretilen:
        d = q["dogrulama"]
        if d["tip"] != "kok":
            continue
        kokler = [k for k in sympy.solve(sympy.Eq(sympy.sympify(d["ifade"]), d["hedef"]), x) if k.is_real]
        if d.get("pozitif"):
            kokler = [k for k in kokler if k > 0]
            assert "pozitif" in q["soru"]
        assert kokler == [q["dogru_cevap"]], q["soru"]


def test_onemsiz_sorular_yok(uretilen):
    for q in uretilen:
        # özdeşlik: tanım tek başına "x" ile biter (f(x) = x ve ..., gx = X, ...)
        assert not re.search(r"\b[fg](\(x\)|x) = [xX](?=,| ve | ise | için | olmak | olduğuna )",
                             q["soru"]), q["soru"]
        if q["alt_tur"] == "deger":
            assert q["dogrulama"]["x"] != 0, q["soru"]


def test_ucuncu_derece_ve_kesirli_yazim(uretilen):
    kubik = [q for q in uretilen if q["derece"] == 3]
    assert len(kubik) == 30
    for q in kubik:
        if q["yazim"] == "standart":
            assert "³" in q["soru"]
        else:
            assert "^3" in q["soru"]
    kesirli = [q for q in uretilen if "kesirli_girdi" in q["ozellikler"]]
    assert len(kesirli) == 10 and all(not float(q["dogrulama"]["x"]).is_integer() for q in kesirli)


def test_ters_ve_bileske_gosterimi(uretilen):
    for q in uretilen:
        if q["alt_tur"] == "ters":
            assert ("f^-1" if q["yazim"] == "gayriresmi" else "f⁻¹") in q["soru"]
        if q["alt_tur"] in ("bileske", "bileske_denklem"):
            assert "g" in q["soru"]


def test_deterministik():
    assert uretilen_sorular_v2() == uretilen_sorular_v2()


def test_polinom_yaz_ucuncu_derece():
    assert polinom_yaz([2, 0, -3, 1]) == "2x³ - 3x + 1"
    assert polinom_yaz([-1, 1, 0, 0], us="^2", degisken="X") == "-X^3 + X^2"


@pytest.mark.parametrize("cozum, adim", [
    ("4 - 2 = <<4-2=2>>2 gol. 2 + 4 = <<2+4=6>>6 #### 6", 2),  # işaretli hesaplar çift sayılmaz
    ("10-3=7, 7-4=3, 3+3=6, 6*4=24 #### 24", 4),
    ("çözüm metni #### 5", 0),
])
def test_adim_sayisi(cozum, adim):
    assert adim_sayisi(cozum) == adim


def test_adim_puani_ve_ozellikler():
    assert [adim_puani(a) for a in (1, 2, 3, 4, 5, 6, 7, 12)] == [1, 1, 2, 3, 4, 4, 5, 5]
    assert sozel_ozellikleri("Fiyat %20 indirimli, yarısını aldı, 2,5 kg") == ["yuzde", "kesir", "ondalik"]
    assert sozel_ozellikleri("1.000 lira") == []


@pytest.mark.parametrize("metin, beklenen", [
    ("Ali'nin 2,5 kg elması var. İnci 1.000 TL öder?", "alinin 2,5 kg elmasi var inci 1.000 tl oder"),
    ("IŞIK, ÇİÇEK (güzel): 4.20 dolar!", "isik cicek guzel 4.20 dolar"),
])
def test_gayriresmi_sozel(metin, beklenen):
    from data.test_v2_olustur import gayriresmi_sozel
    assert gayriresmi_sozel(metin) == beklenen


@pytest.mark.skipif(not GSM8K_TR_V02.exists(), reason="gsm8k_tr_v02 indirilmemiş")
def test_tam_v2_seti():
    from data.test_v2_olustur import test_v2
    sorular = test_v2()
    assert len(sorular) == 300 and len({q["id"] for q in sorular}) == 300
    sozel = [q for q in sorular if q["tur"] == "sozel"]
    assert Counter(q["zorluk"] for q in sozel) == {z: 30 for z in range(1, 6)}
    assert all(q["adim"] > 0 and adim_puani(q["adim"]) == q["zorluk"] for q in sozel)
    assert Counter((q["zorluk"], q["yazim"]) for q in sozel) == {
        (z, y): 15 for z in range(1, 6) for y in ("standart", "gayriresmi")}
    for q in sozel:
        if q["yazim"] == "gayriresmi":
            assert not re.search(r"[çğıöşüÇĞİÖŞÜA-Z?']", q["soru"]), q["soru"]
    if PILOT_SET.exists():
        pilot = {q["soru"] for q in jsonl_oku(PILOT_SET)}
        assert not pilot & {q["soru"] for q in sozel}
