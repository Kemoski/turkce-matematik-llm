"""
Fonksiyon değeri ve denklem sorusu üretici.

Doğru cevaplar SymPy ile hesaplanır; çıktı sabit tohumla deterministiktir.
Soruların yarısı gayriresmî yazımlıdır (fx, büyük X, ^ ile üs, boşluksuz).
"""
import random

import sympy

from cozucu.ayarlar import TOHUM

x = sympy.Symbol("x")

FONKSIYON_SABLONLARI = [
    "{f} = {p} ise f({a}) kaçtır?",
    "{f} = {p} olduğuna göre f({a}) değeri nedir?",
    "{f} = {p} için x = {a} iken f(x) = ?",
    "{f} fonksiyonu {p} olarak tanımlanıyor. f({a}) kaçtır?",
]

DENKLEM_SABLONLARI = [
    "{f} = {p} ve f(a) = {b} ise a kaçtır?",
    "{f} = {p} fonksiyonunda f(a) = {b} olduğuna göre a nedir?",
    "{f} = {p} olmak üzere f(a) = {b} ise a değeri kaçtır?",
]

POZITIF_KOK_SABLONLARI = [
    "{f} = {p} ve f(a) = {b} ise a'nın pozitif değeri kaçtır?",
    "{f} = {p} fonksiyonunda f(a) = {b} eşitliğini sağlayan pozitif a değeri nedir?",
]


def katsayi(rng: random.Random, sifir_olabilir: bool = True) -> int:
    """−9…9 arasında tam sayı katsayı."""
    secenekler = [k for k in range(-9, 10) if sifir_olabilir or k != 0]
    return rng.choice(secenekler)


def rastgele_katsayilar(rng: random.Random, derece: int) -> list[int]:
    """En yüksek dereceden başlayarak katsayılar; öncül katsayı sıfır olmaz."""
    return [katsayi(rng, sifir_olabilir=False)] + [katsayi(rng) for _ in range(derece)]


def ifade_olustur(katsayilar: list[int]) -> sympy.Expr:
    derece = len(katsayilar) - 1
    return sum(k * x ** (derece - i) for i, k in enumerate(katsayilar))


UST_SIMGELER = {2: "²", 3: "³"}


def polinom_yaz(katsayilar: list[int], us: str = "²", degisken: str = "x") -> str:
    """
    [1, 3, 5] → 'x² + 3x + 5'. `us` üs yazım biçimidir: '²' üst simge (x², x³),
    '^2' şapka (gayriresmî: x^2, x^3).
    """
    derece = len(katsayilar) - 1
    parcalar = []
    for i, k in enumerate(katsayilar):
        if k == 0:
            continue
        kuvvet = derece - i
        mutlak = abs(k)
        if kuvvet == 0:
            terim = str(mutlak)
        else:
            terim = ("" if mutlak == 1 else str(mutlak)) + degisken
            if kuvvet >= 2:
                terim += UST_SIMGELER[kuvvet] if us == "²" else f"^{kuvvet}"
        if not parcalar:
            parcalar.append(("-" if k < 0 else "") + terim)
        else:
            parcalar.append(("- " if k < 0 else "+ ") + terim)
    return " ".join(parcalar)


def gayriresmi_bicim(rng: random.Random, derece: int) -> dict:
    """Hangi gayriresmî dönüşümlerin uygulanacağını seçer (en az biri)."""
    secenekler = ["fx", "buyuk_x", "bosluksuz"]
    secilen = set(rng.sample(secenekler, rng.randint(1, 3)))
    if derece >= 2:
        secilen.add("us_sapka")
    return {
        "f": "fx" if "fx" in secilen else "f(x)",  # fonksiyon_metni başka ad için değiştirir
        "us": "^2" if "us_sapka" in secilen else "²",
        "degisken": "X" if "buyuk_x" in secilen else "x",
        "bosluksuz": "bosluksuz" in secilen,
    }


def fonksiyon_metni(rng: random.Random, katsayilar: list[int], gayriresmi: bool,
                    ad: str = "f") -> tuple[str, str]:
    """(fonksiyon adı yazımı, polinom yazımı) döndürür; ad='g' → 'g(x)' / 'gx'."""
    if not gayriresmi:
        return f"{ad}(x)", polinom_yaz(katsayilar)
    bicim = gayriresmi_bicim(rng, len(katsayilar) - 1)
    p = polinom_yaz(katsayilar, us=bicim["us"], degisken=bicim["degisken"])
    if bicim["bosluksuz"]:
        p = p.replace(" ", "")
    if (bicim["f"], p) == ("f(x)", polinom_yaz(katsayilar)):
        return f"{ad}x", p  # dönüşüm görünür bir fark yaratmadıysa
    return bicim["f"].replace("f", ad), p


def fonksiyon_sorulari(n: int = 30, tohum: int = TOHUM) -> list[dict]:
    """f(a) = ? tipi sorular; tek indisliler gayriresmî."""
    rng = random.Random(tohum)
    sorular, gorulen = [], set()
    while len(sorular) < n:
        derece = rng.choice([1, 2])
        katsayilar = rastgele_katsayilar(rng, derece)
        a = rng.randint(-5, 6)
        gayriresmi = len(sorular) % 2 == 1
        f, p = fonksiyon_metni(rng, katsayilar, gayriresmi)
        soru = rng.choice(FONKSIYON_SABLONLARI).format(f=f, p=p, a=a)
        if soru in gorulen:
            continue
        gorulen.add(soru)
        ifade = ifade_olustur(katsayilar)
        sorular.append({
            "id": f"fonk_{len(sorular) + 1:04d}",
            "kaynak": "uretilen",
            "tur": "fonksiyon",
            "soru": soru,
            "dogru_cevap": int(ifade.subs(x, a)),
            "yazim": "gayriresmi" if gayriresmi else "standart",
            "dogrulama": {"tip": "deger", "ifade": str(ifade), "x": a},
        })
    return sorular


def pozitif_kokler(ifade: sympy.Expr, hedef: int) -> list:
    kokler = sympy.solve(sympy.Eq(ifade, hedef), x)
    return [k for k in kokler if k.is_real and k > 0]


def denklem_sorulari(n: int = 20, tohum: int = TOHUM + 1) -> list[dict]:
    """f(a) = b ise a = ? tipi sorular; kök tam sayı ve tektir."""
    rng = random.Random(tohum)
    sorular, gorulen = [], set()
    while len(sorular) < n:
        derece = 2 if rng.random() < 0.4 else 1
        katsayilar = rastgele_katsayilar(rng, derece)
        ifade = ifade_olustur(katsayilar)
        if derece == 1:
            a = rng.randint(-9, 9)
            b = int(ifade.subs(x, a))
            sablonlar = DENKLEM_SABLONLARI
        else:
            a = rng.randint(1, 9)
            b = int(ifade.subs(x, a))
            # Tek pozitif kök a olmalı; diğer kök pozitif değilse soru belirsiz değildir.
            if pozitif_kokler(ifade, b) != [a]:
                continue
            sablonlar = POZITIF_KOK_SABLONLARI
        gayriresmi = len(sorular) % 2 == 1
        f, p = fonksiyon_metni(rng, katsayilar, gayriresmi)
        soru = rng.choice(sablonlar).format(f=f, p=p, b=b)
        if soru in gorulen:
            continue
        gorulen.add(soru)
        dogrulama = {"tip": "kok", "ifade": str(ifade), "hedef": b}
        if derece == 2:
            dogrulama["pozitif"] = True
        sorular.append({
            "id": f"denk_{len(sorular) + 1:04d}",
            "kaynak": "uretilen",
            "tur": "denklem",
            "soru": soru,
            "dogru_cevap": a,
            "yazim": "gayriresmi" if gayriresmi else "standart",
            "dogrulama": dogrulama,
        })
    return sorular


if __name__ == "__main__":
    for s in fonksiyon_sorulari(6) + denklem_sorulari(6):
        print(f"{s['id']:<10} {s['yazim']:<11} {s['soru']}  →  {s['dogru_cevap']}")
