"""
Tüm prompt şablonları tek yerde (CLAUDE.md §7.1). Tüm modellerde aynı prompt kullanılır.
Şablonlarda \\boxed{} süslü parantezleri olduğu için str.format yerine {soru} yer değiştirmesi yapılır.

Sürüm geçmişi:
  v1  pilot deney (CLAUDE.md §7.1 şablonları birebir)
  v2  çözülemeyen sorular için TANIMSIZ kuralı; PAL'a SymPy denklem çözme örneği (Örnek 3);
      PAL kod hatasında tek seferlik düzeltme prompt'u (PAL_DUZELTME)
"""
PROMPT_SURUMU = "v2"  # Şablon değişirse artır; sonuç kayıtlarına yazılır.

# Soru eksik/çelişkili/tanımsızsa model sayı uydurmak yerine bunu söylesin.
TANIMSIZ_KURALI = ("Soru eksik bilgi içeriyorsa, kendi içinde çelişkiliyse ya da tanımlanmamış bir şey "
                   "soruyorsa (ör. hiç verilmemiş bir fonksiyon, gerçek çözümü olmayan bir denklem), sayı "
                   "uydurma: \\boxed{TANIMSIZ} yaz ve nedenini bir cümleyle açıkla.")

ZERO_SHOT = """Aşağıdaki matematik sorusunun yalnızca sayısal cevabını ver. Açıklama yazma.
Cevabı \\boxed{} içine yaz. Örnek: \\boxed{42}
""" + TANIMSIZ_KURALI + """
Soru: {soru}"""

COT = """Sen bir matematik öğretmenisin. Soruyu Türkçe olarak adım adım çöz.
Her adımda yaptığın işlemi kısaca yaz.
En sonda nihai sayısal cevabı yalnızca \\boxed{} içine yaz. Örnek: \\boxed{42}
""" + TANIMSIZ_KURALI + """
Soru: {soru}"""

PAL = """Aşağıdaki matematik sorusunu çözen bir Python programı yaz.
Kurallar:
- Yalnızca math, fractions ve sympy kütüphanelerini kullanabilirsin.
- Sonucu `cevap` adlı bir değişkene ata.
- Kodu tek bir ```python ... ``` bloğu içinde ver, başka açıklama yazma.
- Soru eksik, çelişkili ya da tanımsız bir şey soruyorsa cevap = "TANIMSIZ" ata ve nedenini bir yorum satırında yaz.

{ornekler}
Soru: {soru}"""

# Few-shot örnekler: sözel problem, fonksiyon değeri ve denklem (SymPy solve/Eq doğru kullanımı).
# Örnek 3, pilot deneydeki en sık PAL hatalarına (IndexError, Eq.solve, sp kısaltması) karşı eklendi.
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

Örnek 3
Soru: f(x) = x² - 2x - 3 ve f(a) = 5 ise a'nın pozitif değeri kaçtır?
```python
import sympy
x = sympy.Symbol("x")
f = x**2 - 2*x - 3
kokler = sympy.solve(sympy.Eq(f, 5), x)          # f(x) = 5 denklemini çöz
pozitif = [k for k in kokler if k.is_real and k > 0]
cevap = pozitif[0]
```
"""

PAL_DUZELTME = """Aşağıdaki soru için yazdığın Python kodu çalıştırıldığında hata verdi.
Kodu düzelt. Aynı kurallar geçerli: yalnızca math, fractions, sympy; sonuç `cevap` değişkeninde;
kod tek bir ```python ... ``` bloğu içinde, başka açıklama yok.

Soru: {soru}

Önceki kod:
```python
{kod}
```

Hata:
{hata}"""


def doldur(sablon: str, soru: str, **ekler: str) -> str:
    metin = sablon.replace("{ornekler}", PAL_ORNEKLERI) if "{ornekler}" in sablon else sablon
    for ad, deger in ekler.items():
        metin = metin.replace("{" + ad + "}", deger)
    return metin.replace("{soru}", soru.strip())
