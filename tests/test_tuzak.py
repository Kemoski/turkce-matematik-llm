"""Tuzak (çözülemez) soru seti: tür dağılımı, gerçekten çözümsüz olmaları, ön kontrol kapsamı."""
import re
from collections import Counter

import sympy

from cozucu.on_kontrol import kontrol_et
from data.tuzak_sorular import tuzak_sorulari

x = sympy.Symbol("x")


def test_dagilim_ve_alanlar():
    sorular = tuzak_sorulari()
    assert len(sorular) == 40 and len({q["id"] for q in sorular}) == 40
    assert Counter(q["alt_tur"] for q in sorular) == {
        "tanimsiz_fonksiyon": 10, "gercek_kok_yok": 10, "eksik_bilgi": 10, "celiski": 10}
    assert all(q["beklenen"] == "tanimsiz" and q["dogru_cevap"] is None for q in sorular)


def test_gercek_koku_olmayan_denklemler_gercekten_cozumsuz():
    for q in tuzak_sorulari():
        if q["alt_tur"] != "gercek_kok_yok":
            continue
        # "f(x) = 3x² + 6 ve f(a) = -7" → katsayıları metinden oku
        m = re.search(r"= (-?\d*)[xX](?:²|\^2) \+ (\d+) ve f\(a\) = (-?\d+)", q["soru"].replace("+", " + ").replace("  ", " "))
        assert m, q["soru"]
        a2 = int(m.group(1) or 1)
        c, b = int(m.group(2)), int(m.group(3))
        assert not [k for k in sympy.solve(sympy.Eq(a2 * x**2 + c, b), x) if k.is_real], q["soru"]


def test_ön_kontrol_tanimsiz_fonksiyonlarin_hepsini_yakalar():
    sorular = tuzak_sorulari()
    yakalanan = Counter(q["alt_tur"] for q in sorular if kontrol_et(q["soru"]))
    assert yakalanan == {"tanimsiz_fonksiyon": 10}  # diğer türler modele bırakılır


def test_deterministik():
    assert tuzak_sorulari() == tuzak_sorulari()
