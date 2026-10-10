"""
Tüm prompt şablonları tek yerde (CLAUDE.md §7.1). Tüm modellerde aynı prompt kullanılır.
Şablonlarda \\boxed{} süslü parantezleri olduğu için str.format yerine {soru} yer değiştirmesi yapılır.
"""
PROMPT_SURUMU = "v1"  # Şablon değişirse artır; sonuç kayıtlarına yazılır.

ZERO_SHOT = """Aşağıdaki matematik sorusunun yalnızca sayısal cevabını ver. Açıklama yazma.
Cevabı \\boxed{} içine yaz. Örnek: \\boxed{42}
Soru: {soru}"""

COT = """Sen bir matematik öğretmenisin. Soruyu Türkçe olarak adım adım çöz.
Her adımda yaptığın işlemi kısaca yaz.
En sonda nihai sayısal cevabı yalnızca \\boxed{} içine yaz. Örnek: \\boxed{42}
Soru: {soru}"""

PAL = """Aşağıdaki matematik sorusunu çözen bir Python programı yaz.
Kurallar:
- Yalnızca math, fractions ve sympy kütüphanelerini kullanabilirsin.
- Sonucu `cevap` adlı bir değişkene ata.
- Kodu tek bir ```python ... ``` bloğu içinde ver, başka açıklama yazma.

{ornekler}
Soru: {soru}"""

# Few-shot örnekler: biri sözel problem, biri fonksiyon sorusu.
PAL_ORNEKLERI = """Örnek 1
Soru: Ali'nin 12 elması var. Elmaların üçte birini kardeşine veriyor, sonra 5 elma daha alıyor. Ali'nin kaç elması olur?
```python
elma = 12
elma = elma - elma / 3
elma = elma + 5
cevap = elma
```

Örnek 2
Soru: fx = 2x^2 - 3X + 1 ise f(3) kaçtır?
```python
import sympy
x = sympy.Symbol("x")
f = 2*x**2 - 3*x + 1
cevap = f.subs(x, 3)
```
"""


def doldur(sablon: str, soru: str) -> str:
    metin = sablon.replace("{ornekler}", PAL_ORNEKLERI) if "{ornekler}" in sablon else sablon
    return metin.replace("{soru}", soru.strip())
