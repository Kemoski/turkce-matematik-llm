"""
Model çıktısından sayısal cevabı ayıklama ve cevap karşılaştırma.

Öncelik: \\boxed{} > "Cevap: ..." > metindeki son sayı.
Türkçe ve İngilizce sayı biçimleri desteklenir: 3,5 = 3.5; 1.000 = 1000;
1,000 = 1000; 7/2 = 3.5; %, $, ₺ ve TL temizlenir. Arapça (٣٫٥) ve tam genişlikli (１２)
rakamlar önce ASCII'ye çevrilir.
"""
import math
import re

from cozucu.ayarlar import GORELI_TOLERANS

# Önünde harf/rakam/kapanış parantezi olmayan eksi işareti sayının parçasıdır ("x - 5" değil, "= -5").
SAYI_DESENI = re.compile(r"(?<![\w)\]])-?\d+(?:[.,]\d+)*(?:\s*/\s*\d+(?:[.,]\d+)?)?")
FRAC_DESENI = re.compile(r"\\[dt]?frac\s*\{\s*(-?[\d.,]+)\s*\}\s*\{\s*(-?[\d.,]+)\s*\}")
CEVAP_DESENI = re.compile(r"cevap\s*[:=]\s*(.+)", re.IGNORECASE)
DUSUNCE_DESENI = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


# Arapça (٠-٩), Farsça (۰-۹) ve tam genişlikli Çince (０-９) rakamlar ile ayraçlar ASCII'ye çevrilir:
# "٣٫٥" → "3.5", "１２" → "12", "％" → "%". Arapça virgül "،" noktalama işaretidir, dokunulmaz.
RAKAM_TABLOSU = str.maketrans({
    **{c: str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}, **{c: str(i) for i, c in enumerate("۰۱۲۳۴۵۶۷۸۹")},
    **{c: str(i) for i, c in enumerate("０１２３４５６７８９")},
    # Çince "，" ondalık değil liste ayracıdır: "3，5" 3,5 okunmasın diye boşlukla ayrılır
    "٫": ".", "٬": ",", "．": ".", "，": ", ", "－": "-", "％": "%", "／": "/", "：": ":", "＝": "=", "＄": "$",
})


def rakamlari_duzelt(metin: str) -> str:
    return (metin or "").translate(RAKAM_TABLOSU)


def dusunceyi_sil(metin: str) -> str:
    """<think>...</think> bloklarını siler; kapanmamış blokta etiketten sonrasını atar. Rakamları ASCII'ye çevirir."""
    metin = DUSUNCE_DESENI.sub("", rakamlari_duzelt(metin))
    if "</think>" in metin:  # açılış etiketi şablonda kalmış olabilir
        metin = metin.split("</think>")[-1]
    if "<think>" in metin:  # düşünme yarıda kesilmiş
        metin = metin.split("<think>")[0]
    return metin


def _temizle(s: str) -> str:
    s = rakamlari_duzelt(s).replace("−", "-").replace("\u00a0", " ")
    s = re.sub(r"(?i)\\text\{[^}]*\}|\\[,;! ]|\\%|tl\b", " ", s)
    return re.sub(r"[%$₺]", "", s)


def sayiya_cevir(s: str) -> float | None:
    """Tek bir sayı metnini float'a çevirir. Çevrilemezse None."""
    if s is None:
        return None
    s = _temizle(str(s)).strip().rstrip(".").replace(" ", "")
    if not s:
        return None
    if "/" in s:
        pay, _, payda = s.partition("/")
        a, b = sayiya_cevir(pay), sayiya_cevir(payda)
        return a / b if a is not None and b not in (None, 0) else None
    isaret = -1.0 if s.startswith("-") else 1.0
    s = s.lstrip("+-")
    if not re.fullmatch(r"\d+(?:[.,]\d+)*", s):
        return None
    nokta, virgul = "." in s, "," in s
    if nokta and virgul:
        # Sonda gelen ayraç ondalıktır: 1.234,5 (TR) veya 1,234.5 (EN)
        ondalik = "," if s.rfind(",") > s.rfind(".") else "."
        binlik = "." if ondalik == "," else ","
        s = s.replace(binlik, "").replace(ondalik, ".")
    elif virgul:
        # 1,000 / 12,500,000 → binlik; 3,5 ve 0,125 → ondalık
        s = s.replace(",", "") if re.fullmatch(r"[1-9]\d{0,2}(?:,\d{3})+", s) else s.replace(",", ".")
    elif nokta:
        # 1.000 / 1.450.000 → binlik (Türkçe); 2.25 ve 0.125 → ondalık
        if s.count(".") > 1 or re.fullmatch(r"[1-9]\d{0,2}\.\d{3}", s):
            s = s.replace(".", "")
    try:
        return isaret * float(s)
    except ValueError:
        return None


def _icerikten_sayi(icerik: str) -> float | None:
    """'x = 4', '33 \\text{ dolar}', '\\frac{7}{2}' gibi içerikten sayıyı çıkarır."""
    icerik = FRAC_DESENI.sub(lambda m: f"{m.group(1)}/{m.group(2)}", icerik)
    deger = sayiya_cevir(icerik)
    if deger is not None:
        return deger
    sayilar = SAYI_DESENI.findall(_temizle(icerik))
    return sayiya_cevir(sayilar[-1]) if sayilar else None


def boxed_icerikleri(metin: str) -> list[str]:
    """\\boxed{...} içeriklerini iç içe süslü parantezleri dengeleyerek döndürür."""
    icerikler = []
    for m in re.finditer(r"\\boxed\s*\{", metin):
        derinlik, i = 1, m.end()
        while i < len(metin) and derinlik:
            derinlik += {"{": 1, "}": -1}.get(metin[i], 0)
            i += 1
        if derinlik == 0:
            icerikler.append(metin[m.end():i - 1])
    return icerikler


TANIMSIZ_DESENI = re.compile(r"tan[ıi]ms[ıi]z|undefined|çözüm(süz| yok)|غير معر|未定义", re.IGNORECASE)


def tanimsiz_mi(metin: str) -> bool:
    """
    Model soruyu çözülemez/tanımsız buldu mu? Yalnızca nihai cevap yerine bakılır
    (son \\boxed{} içeriği ya da son "Cevap:" satırı); açıklama içinde geçen kelime sayılmaz.
    """
    metin = dusunceyi_sil(metin)
    kutular = boxed_icerikleri(metin)
    if kutular:
        return bool(TANIMSIZ_DESENI.search(kutular[-1]))
    satirlar = CEVAP_DESENI.findall(metin)
    return bool(satirlar) and bool(TANIMSIZ_DESENI.search(satirlar[-1]))


def cevabi_ayikla(metin: str) -> float | None:
    """Model çıktısından nihai sayısal cevabı ayıklar. Nihai cevap TANIMSIZ ise None."""
    metin = dusunceyi_sil(metin)
    if tanimsiz_mi(metin):
        return None  # açıklamadaki sayılar cevap sanılmasın
    for icerik in reversed(boxed_icerikleri(metin)):
        deger = _icerikten_sayi(icerik)
        if deger is not None:
            return deger
    eslesmeler = CEVAP_DESENI.findall(metin)
    if eslesmeler:
        satir = eslesmeler[-1].strip()
        # "Cevap: 18 dolar." → ilk sayı; "Cevap: 16 - 7 = 9" gibi işlemlerde son sayı
        sayilar = SAYI_DESENI.findall(_temizle(FRAC_DESENI.sub(r"\1/\2", satir)))
        if sayilar:
            return sayiya_cevir(sayilar[-1] if "=" in satir else sayilar[0])
    sayilar = SAYI_DESENI.findall(_temizle(FRAC_DESENI.sub(r"\1/\2", metin)))
    return sayiya_cevir(sayilar[-1]) if sayilar else None


# "2,625" ve "2.625": binlik (2625) de ondalık (2,625) da okunabilir; ayıklayıcı binlik okur
BELIRSIZ_AYRAC_DESENI = re.compile(r"(?<![\d.,])(-?)([1-9]\d{0,2})[.,](\d{3})(?![\d.,])")


def ondalik_okuma(metin: str | None, tahmin: float | None) -> float | None:
    """
    Tahmin, metindeki "2,625" / "2.625" gibi tek ayraçlı ve iki türlü okunabilen bir yazımdan
    binlik olarak okunduysa aynı yazımın ondalık okumasını döndürür; değilse None.
    Notlandırma iki okumadan biri doğruysa cevabı doğru sayar (bkz. eval.calistir.notlandir).
    """
    if tahmin is None or not metin:
        return None
    for isaret, tam, kesir in reversed(BELIRSIZ_AYRAC_DESENI.findall(dusunceyi_sil(metin))):
        if esit_mi(float(f"{isaret}{tam}{kesir}"), tahmin):
            return float(f"{isaret}{tam}.{kesir}")
    return None


def esit_mi(a: float | None, b: float | None, tolerans: float = GORELI_TOLERANS) -> bool:
    """Göreli toleransla sayısal eşitlik; biri None ise False."""
    if a is None or b is None:
        return False
    try:
        return math.isclose(float(a), float(b), rel_tol=tolerans, abs_tol=1e-9)
    except (TypeError, ValueError):
        return False
