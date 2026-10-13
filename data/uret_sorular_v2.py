"""
v2 test seti için fonksiyon/denklem sorusu üretici: 5 zorluk seviyesinin her birinde 30 soru,
her seviyede yarısı standart yarısı gayriresmî yazım (yazım zorluktan bağımsız tutulur).

Tipler (alt_tur):
  deger            f(a) = ?                     (derece 1, 2, 3; kesirli girdi seçeneği)
  denklem          f(a) = b ise a = ?           (derece 1, 2 [pozitif kök], 3 [tek gerçek kök])
  ters             f⁻¹(b) = ?                   (doğrusal f)
  bileske          (f∘g)(a) = ?                 (biri 2. derece)
  bileske_denklem  f(g(a)) = b ise pozitif a = ?

Doğru cevaplar SymPy ile hesaplanır; zorluk data/zorluk.py kuralıyla türetilir.
"""
import random

import sympy

from cozucu.ayarlar import TOHUM
from data.uret_sorular import (DENKLEM_SABLONLARI, FONKSIYON_SABLONLARI, POZITIF_KOK_SABLONLARI,
                               fonksiyon_metni, ifade_olustur, pozitif_kokler, rastgele_katsayilar)
from data.zorluk import TIP_TURU, uretilen_zorluk

x = sympy.Symbol("x")

# Seviye → [(tip, derece, kesirli, adet)]. Her satırın zorluğu kural ile seviyeye eşit olmalı (testte doğrulanır).
TARIF = {
    1: [("deger", 1, False, 30)],
    2: [("deger", 2, False, 15), ("denklem", 1, False, 15)],
    3: [("deger", 3, False, 10), ("denklem", 2, False, 10), ("ters", 1, False, 10)],
    4: [("denklem", 3, False, 10), ("bileske", 2, False, 10), ("deger", 3, True, 10)],
    5: [("bileske_denklem", 2, False, 30)],
}
KESIRLI_GIRDILER = [sympy.Rational(1, 2), sympy.Rational(3, 2), sympy.Rational(-1, 2),
                    sympy.Rational(5, 2), sympy.Rational(-3, 2)]

TERS_SABLONLARI = [
    "{f} = {p} ise {ters}({b}) kaçtır?",
    "{f} = {p} fonksiyonunun tersi için {ters}({b}) değeri nedir?",
    "{f} = {p} olduğuna göre {ters}({b}) = ?",
]
BILESKE_SABLONLARI = [
    "{f} = {pf} ve {g} = {pg} ise {fog}({a}) kaçtır?",
    "{f} = {pf} ve {g} = {pg} olduğuna göre f(g({a})) değeri nedir?",
    "{f} = {pf}, {g} = {pg} için {fog}({a}) = ?",
]
BILESKE_DENKLEM_SABLONLARI = [
    "{f} = {pf} ve {g} = {pg} olmak üzere f(g(a)) = {b} eşitliğini sağlayan pozitif a değeri kaçtır?",
    "{f} = {pf} ve {g} = {pg} ise {fog}(a) = {b} için a'nın pozitif değeri nedir?",
]


def sayi(deger) -> int | float:
    """SymPy değerini JSON'a uygun sayıya çevirir: tam sayı → int, değilse float."""
    deger = sympy.nsimplify(deger)
    return int(deger) if deger.is_integer else float(deger)


def girdi_yaz(a, gayriresmi: bool) -> str:
    """Kesirli girdi: standartta 1/2, gayriresmîde 0,5 (Türkçe ondalık)."""
    if isinstance(a, sympy.Rational) and not a.is_integer:
        return f"{float(a):g}".replace(".", ",") if gayriresmi else f"{a.p}/{a.q}"
    return str(a)


# ---------- Tip üreticileri: (soru metni, doğru cevap, dogrulama) döndürür; uygun değilse None ----------

def deger_sorusu(rng, derece, kesirli, gayriresmi):
    katsayilar = rastgele_katsayilar(rng, derece)
    if derece == 3:  # sayılar makul kalsın
        katsayilar[0] = rng.choice([-3, -2, -1, 1, 2, 3])
    a = rng.choice(KESIRLI_GIRDILER) if kesirli else rng.randint(-4 if derece == 3 else -5, 4 if derece == 3 else 6)
    if a == 0:
        return None  # f(0) sabit terimin kendisidir, hesap gerektirmez
    f, p = fonksiyon_metni(rng, katsayilar, gayriresmi)
    soru = rng.choice(FONKSIYON_SABLONLARI).format(f=f, p=p, a=girdi_yaz(a, gayriresmi))
    ifade = ifade_olustur(katsayilar)
    return soru, sayi(ifade.subs(x, a)), {"tip": "deger", "ifade": str(ifade), "x": sayi(a)}


def tek_gercek_kok_kubik(rng):
    """Kesin artan/azalan (dolayısıyla tek gerçek köklü) 3. derece katsayılar: f' > 0 her yerde."""
    while True:
        a3 = rng.choice([-3, -2, -1, 1, 2, 3])
        a1 = (1 if a3 > 0 else -1) * rng.randint(1, 9)
        a2 = rng.randint(-9, 9)
        if 4 * a2 * a2 - 12 * a3 * a1 < 0:  # türevin diskriminantı negatif → monoton
            return [a3, a2, a1, rng.randint(-9, 9)]


def denklem_sorusu(rng, derece, kesirli, gayriresmi):
    katsayilar = tek_gercek_kok_kubik(rng) if derece == 3 else rastgele_katsayilar(rng, derece)
    ifade = ifade_olustur(katsayilar)
    if derece == 2:
        a = rng.randint(1, 9)
        b = int(ifade.subs(x, a))
        if pozitif_kokler(ifade, b) != [a]:
            return None
        sablonlar = POZITIF_KOK_SABLONLARI
    else:
        a = rng.randint(-4, 4) if derece == 3 else rng.randint(-9, 9)
        b = int(ifade.subs(x, a))
        gercek = [k for k in sympy.solve(sympy.Eq(ifade, b), x) if k.is_real]
        if gercek != [a]:
            return None
        sablonlar = DENKLEM_SABLONLARI
    f, p = fonksiyon_metni(rng, katsayilar, gayriresmi)
    dogrulama = {"tip": "kok", "ifade": str(ifade), "hedef": b}
    if derece == 2:
        dogrulama["pozitif"] = True
    return rng.choice(sablonlar).format(f=f, p=p, b=b), a, dogrulama


def ters_sorusu(rng, derece, kesirli, gayriresmi):
    katsayilar = rastgele_katsayilar(rng, 1)
    if abs(katsayilar[0]) == 1:
        return None  # f(x) = x + c'nin tersi fazla basit
    ifade = ifade_olustur(katsayilar)
    a = rng.randint(-9, 9)
    b = int(ifade.subs(x, a))
    f, p = fonksiyon_metni(rng, katsayilar, gayriresmi)
    ters = "f^-1" if gayriresmi else "f⁻¹"
    soru = rng.choice(TERS_SABLONLARI).format(f=f, p=p, ters=ters, b=b)
    return soru, a, {"tip": "kok", "ifade": str(ifade), "hedef": b}  # f⁻¹(b) = a ⇔ f(a) = b


def _bileske_fonksiyonlar(rng, gayriresmi):
    """Biri 2. derece biri doğrusal f ve g; f∘g'nin derecesi 2'dir. Özdeşlik çıkarsa None."""
    dis_derece = rng.choice([1, 2])
    kf = rastgele_katsayilar(rng, dis_derece)
    kg = rastgele_katsayilar(rng, 3 - dis_derece)
    if [1, 0] in (kf, kg):
        return None  # özdeşlik fonksiyonu (x) bileşkeyi anlamsız kılar
    F = sympy.expand(ifade_olustur(kf).subs(x, ifade_olustur(kg)))
    f, pf = fonksiyon_metni(rng, kf, gayriresmi, ad="f")
    g, pg = fonksiyon_metni(rng, kg, gayriresmi, ad="g")
    return F, {"f": f, "pf": pf, "g": g, "pg": pg, "fog": "fog" if gayriresmi else "(f∘g)"}


def bileske_sorusu(rng, derece, kesirli, gayriresmi):
    fonksiyonlar = _bileske_fonksiyonlar(rng, gayriresmi)
    if fonksiyonlar is None:
        return None
    F, metin = fonksiyonlar
    a = rng.randint(-3, 3)
    soru = rng.choice(BILESKE_SABLONLARI).format(a=a, **metin)
    return soru, sayi(F.subs(x, a)), {"tip": "deger", "ifade": str(F), "x": a}


def bileske_denklem_sorusu(rng, derece, kesirli, gayriresmi):
    fonksiyonlar = _bileske_fonksiyonlar(rng, gayriresmi)
    if fonksiyonlar is None:
        return None
    F, metin = fonksiyonlar
    a = rng.randint(1, 6)
    b = int(F.subs(x, a))
    if pozitif_kokler(F, b) != [a]:
        return None
    soru = rng.choice(BILESKE_DENKLEM_SABLONLARI).format(b=b, **metin)
    return soru, a, {"tip": "kok", "ifade": str(F), "hedef": b, "pozitif": True}


URETICILER = {"deger": deger_sorusu, "denklem": denklem_sorusu, "ters": ters_sorusu,
              "bileske": bileske_sorusu, "bileske_denklem": bileske_denklem_sorusu}


def uretilen_sorular_v2(tohum: int = TOHUM) -> list[dict]:
    """TARIF'e göre 150 soru; seviye içinde sıra numarası tek olanlar gayriresmî (15/15)."""
    rng = random.Random(tohum)
    sorular, gorulen = [], set()
    for seviye, satirlar in TARIF.items():
        sira = 0
        for tip, derece, kesirli, adet in satirlar:
            uretilen = 0
            while uretilen < adet:
                gayriresmi = sira % 2 == 1
                sonuc = URETICILER[tip](rng, derece, kesirli, gayriresmi)
                if sonuc is None or sonuc[0] in gorulen:
                    continue
                soru, cevap, dogrulama = sonuc
                gorulen.add(soru)
                sorular.append({
                    "id": f"u2_{len(sorular) + 1:04d}",
                    "kaynak": "uretilen_v2",
                    "tur": TIP_TURU[tip],
                    "alt_tur": tip,
                    "derece": derece,
                    "adim": None,
                    "ozellikler": ["kesirli_girdi"] if kesirli else [],
                    "zorluk": uretilen_zorluk(tip, derece, kesirli),
                    "yazim": "gayriresmi" if gayriresmi else "standart",
                    "soru": soru,
                    "dogru_cevap": cevap,
                    "dogrulama": dogrulama,
                })
                uretilen += 1
                sira += 1
    return sorular


if __name__ == "__main__":
    for s in uretilen_sorular_v2():
        if int(s["id"][3:]) % 10 == 1:
            print(f"{s['id']} z{s['zorluk']} {s['alt_tur']:<15} d{s['derece']} {s['yazim']:<10} "
                  f"{s['soru']}  →  {s['dogru_cevap']}")
