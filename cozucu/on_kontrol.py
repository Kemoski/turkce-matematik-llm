"""
Kural tabanlı ön kontrol: model çağrılmadan önce sorudaki bariz mantık hatalarını yakalar.

Şu an tek kural vardır: soruda tanımlanan fonksiyonlar (f(x) = ..., fx = ...) ile sorulan
fonksiyonlar (y(4), g(2), h(a) ...) karşılaştırılır. Tanımlanmamış bir fonksiyon soruluyorsa
soru çözülemez. Bu kontrol kesin sonuçludur ve modelden bağımsızdır; daha geniş hata türleri
(eksik bilgi, gerçek kökü olmayan denklem) prompt'taki TANIMSIZ kuralıyla modele bırakılır.
"""
import re

HARF = r"(?<![\wçğıöşüÇĞİÖŞÜ])([a-zA-Z])"  # tek harfli ad; kelimenin parçası değil
# f(x) = ..., g(X)=..., fx = ..., gX = ...  ("g(x) = ?" bir tanım değil, sorudur)
TANIM = re.compile(HARF + r"\s*(?:\(\s*[xX]\s*\)|[xX])\s*=(?!\s*\?)")
# "f(x) fonksiyonu 9x - 3 olarak tanımlanıyor" gibi sözle yapılan tanım
SOZLU_TANIM = re.compile(HARF + r"\s*(?:\(\s*[xX]\s*\)|[xX])\s+fonksiyon", re.IGNORECASE)
# "x = 4 için g(x) = ?" kalıbında sorulan fonksiyon
SORU_KALIBI = re.compile(HARF + r"\s*\(\s*[xX]\s*\)\s*=\s*\?")
# f(4), y(-2), h(a), g(1/2), f(0,5) — argümanı x olmayan çağrılar
CAGRI = re.compile(HARF + r"\s*\(\s*(-?\s*[\d.,/]+|[a-wyzA-WYZ])\s*\)")


def tanimli_fonksiyonlar(soru: str) -> set[str]:
    return ({m.group(1).lower() for m in TANIM.finditer(soru)}
            | {m.group(1).lower() for m in SOZLU_TANIM.finditer(soru)})


def sorulan_fonksiyonlar(soru: str) -> set[str]:
    return ({m.group(1).lower() for m in CAGRI.finditer(soru)}
            | {m.group(1).lower() for m in SORU_KALIBI.finditer(soru)})


def kontrol_et(soru: str) -> str | None:
    """Soru çözülemezse kullanıcıya gösterilecek açıklamayı, yoksa None döndürür."""
    tanimli = tanimli_fonksiyonlar(soru)
    if not tanimli:
        return None  # sözel soru ya da fonksiyon tanımı olmayan soru: bu kural uygulanmaz
    eksik = sorted(sorulan_fonksiyonlar(soru) - tanimli)
    if not eksik:
        return None
    verilen = ", ".join(f"{f}(x)" for f in sorted(tanimli))
    sorulan = ", ".join(f"{f}(x)" for f in eksik)
    oneri = f" {sorted(tanimli)[0]}(x) mi demek istediniz?" if len(tanimli) == 1 else ""
    return f"Soruda {sorulan} tanımlanmamış; yalnızca {verilen} verilmiş.{oneri}"


def on_kontrol_sonucu(mesaj: str) -> dict:
    """Çözücü arayüzüyle aynı biçimde 'çözülemez' sonucu (model çağrılmadı)."""
    return {"tahmin": None, "tanimsiz": True, "on_kontrol": mesaj, "ham_cikti": mesaj,
            "sure_sn": 0.0, "token": 0, "girdi_token": 0, "hata": None,
            "guven": "yuksek", "guven_skoru": 1.0}
