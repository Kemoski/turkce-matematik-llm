"""
Soru zorluğu (1–5) ve soru özellikleri.

Zorluk, modellerin sonuçlarına bakılmadan, yalnızca sorunun yapısından önceden tanımlı
kurallarla hesaplanır. Aksi hâlde "zorluğu modellerin başarısından türetip sonra modelleri
zorluğa göre karşılaştırmak" döngüsel olurdu. Kuralların gerçekten zorluğu ölçtüğü, sonradan
bağımsız sonuçlarla (pilot deney, bulut modeli) doğrulanır.
"""
import re

# ---------- Üretilmiş sorular ----------

# Soru tipinin taban zorluğu: değer hesaplamak < denklem çözmek < ters / bileşke < bileşke denklemi
TIP_TABANI = {"deger": 1, "denklem": 2, "ters": 3, "bileske": 3, "bileske_denklem": 4}
# Tiplerin kaba tür karşılığı (pilot setle uyumlu analiz için)
TIP_TURU = {"deger": "fonksiyon", "ters": "fonksiyon", "bileske": "fonksiyon",
            "denklem": "denklem", "bileske_denklem": "denklem"}


def uretilen_zorluk(tip: str, derece: int, kesirli: bool = False) -> int:
    """
    zorluk = tip tabanı + (derece − 1) + kesirli girdi; 1–5 arasına sıkıştırılır.
    Örnek: 2. derece denklem → 2 + 1 = 3; f(1/2) ile 3. derece değer → 1 + 2 + 1 = 4.
    `derece`, hesaplanması/çözülmesi gereken son polinomun derecesidir (bileşkede f∘g'nin derecesi).
    """
    return max(1, min(5, TIP_TABANI[tip] + (derece - 1) + int(kesirli)))


# ---------- Sözel sorular ----------

OZELLIK_DESENLERI = {
    "yuzde": re.compile(r"%|yüzde", re.IGNORECASE),
    "kesir": re.compile(r"\d\s*/\s*\d|yarısı|yarım|çeyre|üçte|dörtte|beşte|onda bir", re.IGNORECASE),
    # 0,5 / 2.5 gibi ondalıklar; 1.000 gibi binlik ayraçlar sayılmaz
    "ondalik": re.compile(r"\d[.,]\d(?!\d\d)"),
}


def adim_sayisi(cozum: str) -> int:
    """
    Veri setindeki çözümün işlem sayısı. GSM8K çözümlerinde hesaplar <<4-2=2>> biçiminde
    işaretlidir; işaret yoksa '=' sayılır ('= <<a=b>>' çift sayılmasın diye ikisi karıştırılmaz).
    """
    govde = cozum.split("####")[0]
    isaretli = re.findall(r"<<[^>]*>>", govde)
    return len(isaretli) if isaretli else govde.count("=")


def sozel_ozellikleri(soru: str) -> list[str]:
    return [ad for ad, desen in OZELLIK_DESENLERI.items() if desen.search(soru)]


def adim_puani(adim: int) -> int:
    """≤2 adım → 1, 3 → 2, 4 → 3, 5–6 → 4, ≥7 → 5. Adımı 0 olan (sayılamayan) çözümler setten çıkarılır."""
    if adim <= 2:
        return 1
    if adim == 3:
        return 2
    if adim == 4:
        return 3
    if adim <= 6:
        return 4
    return 5


def pilot_soru_bilgisi() -> dict[str, dict]:
    """
    Pilot setteki (zorluk alanı olmadan üretilmiş) sorulara aynı kuralla geriye dönük
    alt_tur/derece/adim/zorluk atar. Sözel sorularda adım sayısı için gsm8k_tr_v02 gerekir;
    veri seti yoksa sözel soruların zorluğu boş kalır.
    """
    from cozucu.ayarlar import GSM8K_TR_V02, PILOT_SET
    from cozucu.veri import jsonl_oku

    if not PILOT_SET.exists():
        return {}
    cozumler = {}
    if GSM8K_TR_V02.exists():
        import pandas as pd
        gsm = pd.read_parquet(GSM8K_TR_V02)
        cozumler = dict(zip(gsm["question"].str.strip(), gsm["answer"]))
    bilgi = {}
    for q in jsonl_oku(PILOT_SET):
        if q["tur"] == "sozel":
            adim = adim_sayisi(cozumler[q["soru"]]) if q["soru"] in cozumler else None
            bilgi[q["id"]] = {"alt_tur": "sozel", "derece": None, "adim": adim,
                              "zorluk": sozel_zorluk(adim) if adim else None}
        else:
            tip = "deger" if q["tur"] == "fonksiyon" else "denklem"
            derece = 2 if "x**2" in q["dogrulama"]["ifade"] else 1
            bilgi[q["id"]] = {"alt_tur": tip, "derece": derece, "adim": None,
                              "zorluk": uretilen_zorluk(tip, derece)}
    return bilgi


def sozel_zorluk(adim: int) -> int:
    """
    Sözel sorunun zorluğu = adım puanı.
    Yüzde/kesir/ondalık özellikleri bilinçli olarak zorluğa katılmaz: pilot sonuçlarında
    (47 soru, 15 model×yöntem) bu özellikleri içeren sorular neredeyse aynı oranda çözüldü
    (%61'e %66) ve kurala eklenmeleri zorlukla ilişkiyi zayıflattı (Spearman −0,35 → −0,33).
    Özellikler ayrı bir sütunda tutulur, kırılım analizinde kullanılabilir.
    """
    return adim_puani(adim)
