import pytest

from cozucu.verifiers.kod_calistir import ast_denetle, calistir, kod_ayikla


def test_gecerli_kod():
    sonuc = calistir("a = 16 - 3 - 4\ncevap = a * 2")
    assert sonuc == {"cevap": 18.0, "hata": None, "tum_cevaplar": [18.0], "cikti": "",
                     "tanimsiz": False, "ara_degerler": [["a", "9"]]}


def test_ara_degerler_atanma_sirasiyla():
    kod = ("import sympy\nx = sympy.Symbol('x')\nilk_yari = 4 + 2\nikinci = 2 / 4 + 8\n"
           "liste = [1, 2]\ncevap = ilk_yari + ikinci")
    ara = calistir(kod)["ara_degerler"]
    assert ara == [["ilk_yari", "6"], ["ikinci", "8.5"]]  # modül, sembol ve liste atlanır


@pytest.mark.parametrize("deger", ['"TANIMSIZ"', "'tanımsız'", '"Tanimsiz "'])
def test_tanimsiz_cevap_hata_sayilmaz(deger):
    sonuc = calistir(f"# y(x) verilmemiş\ncevap = {deger}")
    assert sonuc["tanimsiz"] is True and sonuc["hata"] is None and sonuc["cevap"] is None


def test_sympy_ve_fractions():
    kod = ("import sympy\nfrom fractions import Fraction\nx = sympy.Symbol('x')\n"
           "cevap = (x**2 + 3*x + 5).subs(x, 4) + Fraction(1, 2)")
    assert calistir(kod)["cevap"] == 33.5


def test_kok_listesinde_ilk_gercek_kok():
    kod = "import sympy\nx = sympy.Symbol('x')\ncevap = sympy.solve(x**2 - 4, x)"
    sonuc = calistir(kod)
    assert sonuc["cevap"] == -2.0 and sonuc["tum_cevaplar"] == [-2.0, 2.0]


def test_karmasik_kokler_atlanir():
    kod = "import sympy\nx = sympy.Symbol('x')\ncevap = sympy.solve(x**2 + 1, x)"
    sonuc = calistir(kod)
    assert sonuc["cevap"] is None and "çevrilemedi" in sonuc["hata"]


def test_print_ciktisi_yakalanir():
    sonuc = calistir("print('ara sonuç:', 5)\ncevap = 5")
    assert sonuc["cevap"] == 5.0 and "ara sonuç: 5" in sonuc["cikti"]


@pytest.mark.parametrize("kod", [
    "import os\ncevap = 1",
    "import subprocess\ncevap = 1",
    "from os import system\ncevap = 1",
    "import socket\ncevap = 1",
    "import sys\ncevap = 1",
    "import shutil\ncevap = 1",
    "from . import x\ncevap = 1",
    "cevap = open('a.txt').read()",
    "cevap = eval('1+1')",
    "exec('cevap = 1')",
    "cevap = __import__('os')",
    "cevap = compile('1', 'a', 'eval')",
    "cevap = input()",
    "cevap = ().__class__.__bases__",
    "cevap = getattr(1, 'real')",
    "import sympy\ncevap = sympy.sympify('1+1')",
    "from sympy import parse_expr\ncevap = 1",
    "import sympy\ncevap = sympy.S('1')",
    "from sympy import *\ncevap = sympify('2')",
])
def test_yasakli_kod_reddedilir(kod):
    assert ast_denetle(kod) is not None
    sonuc = calistir(kod)
    assert sonuc["cevap"] is None and sonuc["hata"].startswith("Yasaklı")


def test_s_degisken_adi_serbest():
    assert calistir("S = 3 + 4\ncevap = S")["cevap"] == 7.0


def test_sonsuz_dongu_zaman_asimi():
    sonuc = calistir("while True:\n    pass\ncevap = 1", zaman_asimi=2)
    assert sonuc["cevap"] is None and "Zaman aşımı" in sonuc["hata"]


def test_sozdizimi_hatasi():
    sonuc = calistir("cevap = (1 + ")
    assert sonuc["cevap"] is None and "Sözdizimi" in sonuc["hata"]


def test_cevap_tanimsiz():
    sonuc = calistir("sonuc = 5")
    assert sonuc["cevap"] is None and "tanımlanmamış" in sonuc["hata"]


def test_calisma_zamani_hatasi_cokmez():
    sonuc = calistir("cevap = 1 / 0")
    assert sonuc["cevap"] is None and "ZeroDivisionError" in sonuc["hata"]


def test_bos_kod():
    assert calistir(None)["hata"] == "Model çıktısında Python kodu bulunamadı"


@pytest.mark.parametrize("metin, beklenen", [
    ("Açıklama\n```python\ncevap = 2\n```\nbitti", "cevap = 2"),
    ("```\ncevap = 3\n```", "cevap = 3"),
    ("<think>```python\ncevap = 9\n```</think>```python\ncevap = 1\n```", "cevap = 1"),
    ("cevap = 4", "cevap = 4"),
    ("kod yok", None),
])
def test_kod_ayikla(metin, beklenen):
    assert kod_ayikla(metin) == beklenen
