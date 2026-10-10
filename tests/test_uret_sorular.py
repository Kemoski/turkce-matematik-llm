import hashlib
import re

import pytest
import sympy

from cozucu.ayarlar import GSM8K_TR_V02
from data.pilot_seti_olustur import gsm_cevabi, jsonl_yaz, pilot_seti
from data.uret_sorular import (denklem_sorulari, fonksiyon_sorulari, polinom_yaz,
                               pozitif_kokler)

x = sympy.Symbol("x")


def test_fonksiyon_cevaplari_sympy_ile_eslesir():
    for s in fonksiyon_sorulari(30):
        d = s["dogrulama"]
        assert d["tip"] == "deger"
        assert sympy.sympify(d["ifade"]).subs(x, d["x"]) == s["dogru_cevap"]
        assert f"f({d['x']})" in s["soru"] or f"x = {d['x']}" in s["soru"]


def test_denklem_kokleri_yerine_konunca_saglar_ve_tektir():
    for s in denklem_sorulari(20):
        d = s["dogrulama"]
        ifade = sympy.sympify(d["ifade"])
        assert d["tip"] == "kok"
        assert ifade.subs(x, s["dogru_cevap"]) == d["hedef"]
        kokler = sympy.solve(sympy.Eq(ifade, d["hedef"]), x)
        if d.get("pozitif"):
            assert pozitif_kokler(ifade, d["hedef"]) == [s["dogru_cevap"]]
            assert "pozitif" in s["soru"]
        else:
            assert kokler == [s["dogru_cevap"]]


def test_gayriresmi_dagilimi():
    fonk = fonksiyon_sorulari(30)
    denk = denklem_sorulari(20)
    assert sum(s["yazim"] == "gayriresmi" for s in fonk) == 15
    assert sum(s["yazim"] == "gayriresmi" for s in denk) == 10
    # Gayriresmî işaret: fx, büyük X, ^ veya boşluksuz işlem; standart soruda hiçbiri yok.
    isaret = re.compile(r"fx|X|\^|[0-9x][+\-][0-9x]")
    for s in fonk + denk:
        assert bool(isaret.search(s["soru"])) == (s["yazim"] == "gayriresmi"), s["soru"]


def test_idler_ve_sorular_benzersiz():
    sorular = fonksiyon_sorulari(30) + denklem_sorulari(20)
    assert len({s["id"] for s in sorular}) == 50
    assert len({s["soru"] for s in sorular}) == 50


def test_uretim_deterministik():
    assert fonksiyon_sorulari(30) == fonksiyon_sorulari(30)
    assert denklem_sorulari(20) == denklem_sorulari(20)


def test_polinom_yaz():
    assert polinom_yaz([1, 3, 5]) == "x² + 3x + 5"
    assert polinom_yaz([-1, 0, -4]) == "-x² - 4"
    assert polinom_yaz([2, -1]) == "2x - 1"
    assert polinom_yaz([1, 3, 5], us="^2", degisken="X") == "X^2 + 3X + 5"


@pytest.mark.parametrize("metin, beklenen", [
    ("... \n#### 72", 72),
    ("#### %20", 20),
    ("#### -5", -5),
    ("#### 276.000", None),
    ("#### 3.5", None),
    ("#### 14:00", None),
])
def test_gsm_cevabi(metin, beklenen):
    assert gsm_cevabi(metin) == beklenen


@pytest.mark.skipif(not GSM8K_TR_V02.exists(), reason="gsm8k_tr_v02 indirilmemiş")
def test_pilot_seti_dagilim_ve_determinizm(tmp_path):
    satirlar = pilot_seti()
    turler = [s["tur"] for s in satirlar]
    assert (turler.count("sozel"), turler.count("fonksiyon"), turler.count("denklem")) == (50, 30, 20)
    assert len({s["id"] for s in satirlar}) == 100
    assert all(isinstance(s["dogru_cevap"], int) for s in satirlar)

    yol1, yol2 = tmp_path / "a.jsonl", tmp_path / "b.jsonl"
    jsonl_yaz(satirlar, yol1)
    jsonl_yaz(pilot_seti(), yol2)
    ozet = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    assert ozet(yol1) == ozet(yol2)
