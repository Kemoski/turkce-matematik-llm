"""
Yerine koyma testi (Weng vd. 2023 öz-doğrulama fikrinin modelden bağımsız hâli).

Sorunun `dogrulama` alanı test setindeki üretilmiş sorularda bulunur:
  {"tip": "kok",   "ifade": "2*x + 3", "hedef": 11, "pozitif": true?}  → f(â) = hedef mi?
  {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}                  → â = f(4) mi?
Serbest sorularda alan yoktur; test atlanır (None döner).
"""
import sympy

from cozucu.cevap import esit_mi

KOK_TOLERANSI = 1e-6
x = sympy.Symbol("x")


def kontrol(tahmin: float | None, dogrulama: dict | None) -> bool | None:
    """True: geçti, False: kaldı, None: test yapılmadı/yapılamadı."""
    if not dogrulama or tahmin is None:
        return None
    try:
        # Veri test setinden gelir (güvenilir); yine de yalnızca x sembolüne izin verilir.
        f = sympy.sympify(dogrulama["ifade"], locals={"x": x})
        if dogrulama["tip"] == "kok":
            if dogrulama.get("pozitif") and tahmin <= 0:
                return False
            return abs(float(f.subs(x, tahmin)) - float(dogrulama["hedef"])) < KOK_TOLERANSI
        if dogrulama["tip"] == "deger":
            return esit_mi(tahmin, float(f.subs(x, dogrulama["x"])))
    except (sympy.SympifyError, KeyError, TypeError, ValueError):
        return None
    return None
