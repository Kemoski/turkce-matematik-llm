"""
PAL kodunu güvenli şekilde çalıştırma (CLAUDE.md §10).

Model tarafından üretilen kod güvenilmezdir. İki katmanlı savunma:
  1. AST denetimi: yalnızca math, fractions, sympy import edilebilir; dosya/işletim sistemi
     erişimi, eval/exec, dunder (__xxx__) erişimi ve SymPy'nin metni koda çeviren
     fonksiyonları (sympify, parse_expr, lambdify, S) reddedilir.
  2. Ayrı alt süreç: kod `sys.executable -I` ile, geçici bir klasörde ve zaman aşımıyla çalışır.
     Sonsuz döngü ya da çökme ana süreci etkilemez. (`resource` modülü Windows'ta yok, kullanılmaz.)
AST denetimi tam bir sandbox değildir; pilot için model hatalarına karşı yeterli bir korumadır.
"""
import ast
import json
import re
import subprocess
import sys
import tempfile

from cozucu.ayarlar import KOD_ZAMAN_ASIMI
from cozucu.cevap import dusunceyi_sil

IZINLI_MODULLER = {"math", "fractions", "sympy"}
YASAK_ISIMLER = {
    "open", "eval", "exec", "compile", "__import__", "input", "globals", "locals", "vars",
    "getattr", "setattr", "delattr", "breakpoint", "exit", "quit", "help", "memoryview",
    "os", "sys", "subprocess", "shutil", "socket",
    # SymPy'nin metni Python koduna çevirip eval eden giriş noktaları
    "sympify", "parse_expr", "lambdify", "preview",
}
# `S` sık kullanılan bir değişken adı olabilir; yalnızca sympy.S / from sympy import S yasak.
YASAK_SYMPY_ADLARI = YASAK_ISIMLER | {"S"}
SONUC_ISARETI = "@@PAL_SONUC@@"

# Alt süreçte çalışan sarmalayıcı: kodu stdin'den okur, çalıştırır, `cevap`'ı JSON olarak yazar.
SARMALAYICI = r'''
import json, sys
sys.stdout.reconfigure(encoding="utf-8")
kod = sys.stdin.buffer.read().decode("utf-8")
alan = {"__name__": "__pal__"}
try:
    exec(compile(kod, "<pal>", "exec"), alan)
except BaseException as e:
    print("%(isaret)s" + json.dumps({"hata": f"{type(e).__name__}: {e}"}))
    sys.exit(0)
if "cevap" not in alan:
    print("%(isaret)s" + json.dumps({"hata": "'cevap' değişkeni tanımlanmamış"}))
    sys.exit(0)

def sayi(v):
    try:
        import sympy
        if isinstance(v, sympy.Basic):
            v = complex(sympy.N(v))
    except Exception:
        pass
    if isinstance(v, bool):
        return None
    if isinstance(v, complex):
        return v.real if abs(v.imag) < 1e-9 else None
    try:
        return float(v)
    except Exception:
        return None

# Açıklama için ara değerler: koddaki sayısal değişkenler, atanma sırasıyla (en fazla 25)
ara = []
for ad, v in alan.items():
    if ad.startswith("_") or ad == "cevap" or isinstance(v, (list, tuple, set, dict, str)):
        continue
    s = sayi(v)
    if s is not None:
        ara.append([ad, str(v)[:60]])
ara = ara[:25]

c = alan["cevap"]
if isinstance(c, str) and c.strip().upper().replace("İ", "I") in ("TANIMSIZ", "UNDEFINED"):
    print("%(isaret)s" + json.dumps({"tanimsiz": True, "ara": ara}))
    sys.exit(0)
if isinstance(c, dict):
    c = list(c.values())
degerler = [sayi(v) for v in c] if isinstance(c, (list, tuple, set)) else [sayi(c)]
print("%(isaret)s" + json.dumps({"degerler": degerler, "repr": repr(c)[:300], "ara": ara}))
''' % {"isaret": SONUC_ISARETI}


def kod_ayikla(metin: str) -> str | None:
    """Model çıktısından ```python``` bloğunu çıkarır; yoksa düz ``` bloğu, o da yoksa None."""
    metin = dusunceyi_sil(metin)
    for desen in (r"```python\s*\n(.*?)```", r"```\s*\n(.*?)```"):
        bloklar = re.findall(desen, metin, re.DOTALL | re.IGNORECASE)
        if bloklar:
            return max(bloklar, key=len).strip()  # örnek blok + asıl blok varsa uzun olan
    if re.search(r"^\s*cevap\s*=", metin, re.MULTILINE):
        return metin.strip()  # model kod bloğu kullanmadan düz kod yazmış
    return None


def ast_denetle(kod: str) -> str | None:
    """Kod güvenliyse None, değilse reddetme gerekçesini döndürür."""
    try:
        agac = ast.parse(kod)
    except SyntaxError as e:
        return f"Sözdizimi hatası (satır {e.lineno}): {e.msg}"
    for dugum in ast.walk(agac):
        if isinstance(dugum, ast.Import):
            for ad in dugum.names:
                if ad.name.split(".")[0] not in IZINLI_MODULLER:
                    return f"Yasaklı import: {ad.name}"
        elif isinstance(dugum, ast.ImportFrom):
            if dugum.level or (dugum.module or "").split(".")[0] not in IZINLI_MODULLER:
                return f"Yasaklı import: {dugum.module}"
            for ad in dugum.names:
                if ad.name in YASAK_SYMPY_ADLARI:
                    return f"Yasaklı isim: {ad.name}"
        elif isinstance(dugum, ast.Name):
            if dugum.id in YASAK_ISIMLER or dugum.id.startswith("__"):
                return f"Yasaklı isim: {dugum.id}"
        elif isinstance(dugum, ast.Attribute):
            if dugum.attr.startswith("__") or dugum.attr in YASAK_SYMPY_ADLARI:
                return f"Yasaklı öznitelik erişimi: .{dugum.attr}"
    return None


def calistir(kod: str | None, zaman_asimi: float = KOD_ZAMAN_ASIMI) -> dict:
    """
    Dönüş: {"cevap": float|None, "hata": str|None, "tum_cevaplar": list, "cikti": str,
            "tanimsiz": bool, "ara_degerler": [[ad, değer], ...]}
    Birden çok değer (ör. kök listesi) varsa cevap ilk gerçek değerdir. Kod cevap = "TANIMSIZ"
    atadıysa tanimsiz=True döner (hata değildir). Hiçbir durumda çökmez.
    """
    sonuc = {"cevap": None, "hata": None, "tum_cevaplar": [], "cikti": "", "tanimsiz": False,
             "ara_degerler": []}
    if not kod:
        sonuc["hata"] = "Model çıktısında Python kodu bulunamadı"
        return sonuc
    red = ast_denetle(kod)
    if red:
        sonuc["hata"] = red
        return sonuc
    try:
        with tempfile.TemporaryDirectory() as gecici:
            surec = subprocess.run(
                [sys.executable, "-I", "-c", SARMALAYICI],
                input=kod.encode("utf-8"), capture_output=True, timeout=zaman_asimi, cwd=gecici,
            )
    except subprocess.TimeoutExpired:
        sonuc["hata"] = f"Zaman aşımı ({zaman_asimi} sn)"
        return sonuc
    except OSError as e:
        sonuc["hata"] = f"Alt süreç başlatılamadı: {e}"
        return sonuc

    cikti = surec.stdout.decode("utf-8", errors="replace")
    satirlar = cikti.splitlines()
    isaretli = [s for s in satirlar if s.startswith(SONUC_ISARETI)]
    sonuc["cikti"] = "\n".join(s for s in satirlar if not s.startswith(SONUC_ISARETI))[-2000:]
    if not isaretli:
        hata = surec.stderr.decode("utf-8", errors="replace").strip().splitlines()
        sonuc["hata"] = hata[-1] if hata else f"Alt süreç sonuç döndürmedi (kod {surec.returncode})"
        return sonuc
    veri = json.loads(isaretli[-1][len(SONUC_ISARETI):])
    if "hata" in veri:
        sonuc["hata"] = veri["hata"]
        return sonuc
    sonuc["ara_degerler"] = veri.get("ara", [])
    if veri.get("tanimsiz"):
        sonuc["tanimsiz"] = True
        return sonuc
    sonuc["tum_cevaplar"] = veri["degerler"]
    gercekler = [d for d in veri["degerler"] if d is not None]
    if gercekler:
        sonuc["cevap"] = gercekler[0]
    else:
        sonuc["hata"] = f"`cevap` sayıya çevrilemedi: {veri['repr']}"
    return sonuc
