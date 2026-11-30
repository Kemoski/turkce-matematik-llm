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


# ---------------------------------------------------------------------------------------------
# İngilizce şablonlar (dil deneyi): Türkçe şablonların birebir çevirisi. ayarlar.PROMPT_DILI = "en"
# iken doldur() Türkçe şablonun yerine bunları kullanır; Türkçe şablonlar ve sonuçları değişmez.
# "Soruyu Türkçe olarak çöz" ifadesi yerine dil belirtilmez (soru İngilizce olduğundan).
UNDEFINED_RULE = ("If the question has missing information, is self-contradictory or asks for something that is "
                  "not defined (e.g. a function that was never given, an equation with no real solution), do not "
                  "make up a number: write \\boxed{UNDEFINED} and explain why in one sentence.")

ZERO_SHOT_EN = """Give only the numerical answer to the following math question. Do not write an explanation.
Write the answer inside \\boxed{}. Example: \\boxed{42}
""" + UNDEFINED_RULE + """
Question: {soru}"""

COT_EN = """You are a math teacher. Solve the question step by step.
Briefly write the operation you perform at each step.
At the end, write only the final numerical answer inside \\boxed{}. Example: \\boxed{42}
""" + UNDEFINED_RULE + """
Question: {soru}"""

PAL_EN = """Write a Python program that solves the following math question.
Rules:
- You may only use the math, fractions and sympy libraries.
- Assign the result to a variable named `cevap`.
- Give the code in a single ```python ... ``` block and write no other explanation.
- If the question is missing information, contradictory or asks for something undefined, assign cevap = "UNDEFINED" and write the reason in a comment.

{ornekler}
Question: {soru}"""

PAL_EXAMPLES = """Example 1
Question: Ali has 12 apples. He gives one third of the apples to his brother, then buys 5 more apples. How many apples does Ali have?
```python
apples = 12
apples = apples - apples / 3
apples = apples + 5
cevap = apples
```

Example 2
Question: If fx = 2x^2 - 3X + 1, what is f(3)?
```python
import sympy
x = sympy.Symbol("x")
f = 2*x**2 - 3*x + 1
cevap = f.subs(x, 3)
```

Example 3
Question: If f(x) = x² - 2x - 3 and f(a) = 5, what is the positive value of a?
```python
import sympy
x = sympy.Symbol("x")
f = x**2 - 2*x - 3
roots = sympy.solve(sympy.Eq(f, 5), x)          # solve the equation f(x) = 5
positive = [r for r in roots if r.is_real and r > 0]
cevap = positive[0]
```
"""

PAL_DUZELTME_EN = """The Python code you wrote for the question below raised an error when it was run.
Fix the code. The same rules apply: only math, fractions, sympy; the result in the `cevap` variable;
the code in a single ```python ... ``` block, no other explanation.

Question: {soru}

Previous code:
```python
{kod}
```

Error:
{hata}"""

# ---------------------------------------------------------------------------------------------
# Arapça ve Çince şablonlar (dil deneyi): İngilizce şablonların birebir çevirisi. Kod örneklerindeki
# değişken adları ve `cevap` değişkeni aynı kalır; çözülemez soru için her dilde \boxed{UNDEFINED}.
UNDEFINED_RULE_AR = ("إذا كان السؤال ينقصه معلومات، أو كان متناقضًا، أو يسأل عن شيء غير معرَّف (مثل دالة لم "
                     "تُعطَ، أو معادلة ليس لها حل حقيقي)، فلا تخترع رقمًا: اكتب \\boxed{UNDEFINED} واشرح السبب في جملة واحدة.")

ZERO_SHOT_AR = """أعطِ الإجابة العددية فقط لسؤال الرياضيات التالي. لا تكتب أي شرح.
اكتب الإجابة داخل \\boxed{}. مثال: \\boxed{42}
""" + UNDEFINED_RULE_AR + """
السؤال: {soru}"""

COT_AR = """أنت معلم رياضيات. حُلَّ السؤال خطوة بخطوة.
اكتب باختصار العملية التي تقوم بها في كل خطوة.
في النهاية، اكتب الإجابة العددية النهائية فقط داخل \\boxed{}. مثال: \\boxed{42}
""" + UNDEFINED_RULE_AR + """
السؤال: {soru}"""

PAL_AR = """اكتب برنامج Python يحل سؤال الرياضيات التالي.
القواعد:
- يمكنك استخدام مكتبات math و fractions و sympy فقط.
- أسند النتيجة إلى متغير اسمه `cevap`.
- ضع الشيفرة في كتلة واحدة ```python ... ``` ولا تكتب أي شرح آخر.
- إذا كان السؤال ناقص المعلومات أو متناقضًا أو يسأل عن شيء غير معرَّف، فأسند cevap = "UNDEFINED" واكتب السبب في تعليق.

{ornekler}
السؤال: {soru}"""

PAL_ORNEKLER_AR = """مثال 1
السؤال: لدى علي 12 تفاحة. يعطي ثلث التفاحات لأخيه، ثم يشتري 5 تفاحات أخرى. كم تفاحة لدى علي؟
```python
apples = 12
apples = apples - apples / 3
apples = apples + 5
cevap = apples
```

مثال 2
السؤال: إذا كانت fx = 2x^2 - 3X + 1، فما قيمة f(3)؟
```python
import sympy
x = sympy.Symbol("x")
f = 2*x**2 - 3*x + 1
cevap = f.subs(x, 3)
```

مثال 3
السؤال: إذا كانت f(x) = x² - 2x - 3 و f(a) = 5، فما القيمة الموجبة لـ a؟
```python
import sympy
x = sympy.Symbol("x")
f = x**2 - 2*x - 3
roots = sympy.solve(sympy.Eq(f, 5), x)          # حل المعادلة f(x) = 5
positive = [r for r in roots if r.is_real and r > 0]
cevap = positive[0]
```
"""

PAL_DUZELTME_AR = """عند تشغيل شيفرة Python التي كتبتها للسؤال أدناه حدث خطأ.
أصلِح الشيفرة. تنطبق القواعد نفسها: math و fractions و sympy فقط؛ النتيجة في المتغير `cevap`؛
الشيفرة في كتلة واحدة ```python ... ```، دون أي شرح آخر.

السؤال: {soru}

الشيفرة السابقة:
```python
{kod}
```

الخطأ:
{hata}"""

UNDEFINED_RULE_ZH = ("如果题目缺少信息、自相矛盾，或者问的是没有定义的内容（例如从未给出的函数、没有实数解的方程），"
                     "不要编造数字：请写 \\boxed{UNDEFINED}，并用一句话说明原因。")

ZERO_SHOT_ZH = """请只给出下面这道数学题的数值答案，不要写任何解释。
把答案写在 \\boxed{} 中。例如：\\boxed{42}
""" + UNDEFINED_RULE_ZH + """
题目：{soru}"""

COT_ZH = """你是一名数学老师。请一步一步地解答这道题。
简要写出每一步所做的运算。
最后，只把最终的数值答案写在 \\boxed{} 中。例如：\\boxed{42}
""" + UNDEFINED_RULE_ZH + """
题目：{soru}"""

PAL_ZH = """请编写一个 Python 程序来解答下面这道数学题。
规则：
- 只能使用 math、fractions 和 sympy 库。
- 把结果赋值给名为 `cevap` 的变量。
- 把代码放在一个 ```python ... ``` 代码块中，不要写其他解释。
- 如果题目缺少信息、自相矛盾或问的是没有定义的内容，请赋值 cevap = "UNDEFINED"，并在注释中写明原因。

{ornekler}
题目：{soru}"""

PAL_ORNEKLER_ZH = """示例 1
题目：阿里有 12 个苹果。他把三分之一的苹果给了弟弟，然后又买了 5 个苹果。阿里现在有多少个苹果？
```python
apples = 12
apples = apples - apples / 3
apples = apples + 5
cevap = apples
```

示例 2
题目：如果 fx = 2x^2 - 3X + 1，那么 f(3) 是多少？
```python
import sympy
x = sympy.Symbol("x")
f = 2*x**2 - 3*x + 1
cevap = f.subs(x, 3)
```

示例 3
题目：如果 f(x) = x² - 2x - 3 且 f(a) = 5，那么 a 的正值是多少？
```python
import sympy
x = sympy.Symbol("x")
f = x**2 - 2*x - 3
roots = sympy.solve(sympy.Eq(f, 5), x)          # 解方程 f(x) = 5
positive = [r for r in roots if r.is_real and r > 0]
cevap = positive[0]
```
"""

PAL_DUZELTME_ZH = """你为下面这道题编写的 Python 代码运行时出错。
请修正代码。规则不变：只能使用 math、fractions、sympy；结果放在 `cevap` 变量中；
代码放在一个 ```python ... ``` 代码块中，不要写其他解释。

题目：{soru}

之前的代码：
```python
{kod}
```

错误：
{hata}"""

# Türkçe şablon → dile göre karşılığı (Türkçe şablonların kendisi anahtardır)
SABLONLAR = {
    "en": {ZERO_SHOT: ZERO_SHOT_EN, COT: COT_EN, PAL: PAL_EN, PAL_DUZELTME: PAL_DUZELTME_EN},
    "ar": {ZERO_SHOT: ZERO_SHOT_AR, COT: COT_AR, PAL: PAL_AR, PAL_DUZELTME: PAL_DUZELTME_AR},
    "zh": {ZERO_SHOT: ZERO_SHOT_ZH, COT: COT_ZH, PAL: PAL_ZH, PAL_DUZELTME: PAL_DUZELTME_ZH},
}
ORNEKLER = {"tr": PAL_ORNEKLERI, "en": PAL_EXAMPLES, "ar": PAL_ORNEKLER_AR, "zh": PAL_ORNEKLER_ZH}
INGILIZCE = SABLONLAR["en"]


def doldur(sablon: str, soru: str, **ekler: str) -> str:
    from cozucu import ayarlar
    dil = ayarlar.PROMPT_DILI
    sablon = SABLONLAR.get(dil, {}).get(sablon, sablon)
    ornekler = ORNEKLER.get(dil, PAL_ORNEKLERI)
    metin = sablon.replace("{ornekler}", ornekler) if "{ornekler}" in sablon else sablon
    for ad, deger in ekler.items():
        metin = metin.replace("{" + ad + "}", deger)
    return metin.replace("{soru}", soru.strip())
