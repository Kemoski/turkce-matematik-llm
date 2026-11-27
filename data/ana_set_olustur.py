"""
Ana test seti: 4 konu (sözel, denklem, fonksiyon, sayılar) × 3 zorluk (Kolay, Orta, Zor).

Ekipçe elle etiketlenen Excel dosyalarından (Veri Seti Etiketleme Kılavuzu) deney setini kurar:

    python -m data.ana_set_olustur                       # her hücreden 100 soru
    python -m data.ana_set_olustur --hucre 150           # her hücreden 150 soru (varsa)
    python -m data.ana_set_olustur --klasor etiketleme --ingilizce-dahil

Girdi: `etiketleme/etiketleme_*.xlsx` (sütunlar: soru_id, konu, soru_tr, soru_en, cevap, bizim_zorluk,
etiketleyen, notlar). Bu klasör veri kümelerinin soru metinlerini içerdiği için depoya girmez.
İsteğe bağlı `etiketleme/ceviriler.csv` (soru_id, soru_tr): sonradan çevrilen soruların Türkçesi.

Kurallar (kılavuzla aynı):
- notlar sütununda "konu dışı", "kararsız" veya "cevap şüpheli" olan ya da zorluğu boş satırlar alınmaz.
- Cevap tek bir sayı olmalı (tam sayı, ondalık ya da kesir); \\frac{a}{b} biçimi sayıya çevrilir.
- Aynı soru metni iki kez alınmaz.
- Seçim tohum sabit (42) ve Türkçesi hazır olan sorular önce seçilir; çeviri yükü azalır.

Çıktılar:
  data/ana_set.jsonl                  deney seti (yalnızca Türkçesi olan sorular)
  data/ana_set_secim.csv              seçilen tüm soruların listesi (set dondurulunca değişmez)
  data/ana_set_ceviri_bekleyen.csv    seçilmiş ama Türkçesi henüz olmayan sorular
"""
import argparse
import hashlib
import random
import re
from pathlib import Path

import pandas as pd

from cozucu.ayarlar import ANA_SET, ANA_SET_EN, ETIKET_KLASORU, TOHUM
from cozucu.cevap import sayiya_cevir
from data.pilot_seti_olustur import jsonl_yaz

KONULAR = {"sözel problem": "sozel", "sözel": "sozel", "denklem": "denklem",
           "fonksiyon": "fonksiyon", "sayılar": "sayilar", "sayilar": "sayilar"}
ZORLUKLAR = {"Kolay": 1, "Orta": 2, "Zor": 3}
DISLANAN_NOTLAR = ("konu dışı", "kararsız", "cevap şüpheli")
GEREKLI_SUTUNLAR = ["soru_id", "konu", "soru_tr", "soru_en", "cevap", "bizim_zorluk"]
SECIMLI_SUTUNLAR = ["etiketleyen", "notlar"]  # yoksa "gerekce" sayfasından ya da boş alınır
SECIM_DOSYASI = ANA_SET.with_name("ana_set_secim.csv")
CEVIRI_BEKLEYEN = ANA_SET.with_name("ana_set_ceviri_bekleyen.csv")

_FRAC = re.compile(r"^(-?)\\[dt]?frac\{(\d+)\}\{(\d+)\}$")


def cevap_sayisi(cevap) -> float | None:
    """Cevap anahtarını sayıya çevirir: 72, 35.0, -3.5, 7/2, \\frac{15}{4}, -\\tfrac{32}{3}. Değilse None."""
    if cevap is None or (isinstance(cevap, float) and pd.isna(cevap)):
        return None
    if isinstance(cevap, (int, float)):
        return float(cevap)
    s = str(cevap).strip().replace("$", "").replace(" ", "")
    m = _FRAC.match(s)
    if m:
        isaret = -1.0 if m.group(1) else 1.0
        return isaret * int(m.group(2)) / int(m.group(3)) if int(m.group(3)) else None
    if not re.fullmatch(r"-?\d+(?:\.\d+)?(?:/\d+)?", s):
        return None  # ifade, kök, küme, aralık: kılavuza göre alınmaz
    return sayiya_cevir(s)


def kaynak_adi(soru_id: str) -> str:
    sid = str(soru_id)
    for onek, ad in (("gsm8k", "gsm8k_tr"), ("MATH", "MATH"), ("DM", "DeepMind"), ("URETILEN", "uretilen")):
        if sid.startswith(onek):
            return ad
    return re.split(r"[-_]", sid, maxsplit=1)[0]


def _bos(v) -> bool:
    return v is None or (isinstance(v, float) and pd.isna(v)) or str(v).strip() == ""


def _gerekce_sayfasindan(dosya: Path, sutun: str, idler: pd.Series) -> pd.Series:
    """Ön etiketli dosyalardaki 'gerekce' sayfasında aynı sütun varsa soru_id ile eşleyerek döndürür."""
    try:
        g = pd.read_excel(dosya, sheet_name="gerekce", dtype=object)
    except ValueError:
        return pd.Series(None, index=idler.index, dtype=object)
    if sutun not in g.columns or "soru_id" not in g.columns:
        return pd.Series(None, index=idler.index, dtype=object)
    return idler.map(dict(zip(g["soru_id"], g[sutun])))


def etiketleri_oku(klasor: Path) -> pd.DataFrame:
    """Klasördeki tüm etiketleme Excel'lerini tek tabloda toplar (yalnızca ilk sayfa)."""
    dosyalar = sorted(Path(klasor).glob("etiketleme_*.xlsx"))
    if not dosyalar:
        raise FileNotFoundError(f"{klasor} içinde etiketleme_*.xlsx yok")
    parcalar = []
    for d in dosyalar:
        df = pd.read_excel(d, sheet_name=0, dtype=object)
        eksik = [s for s in GEREKLI_SUTUNLAR if s not in df.columns]
        if eksik:
            raise ValueError(f"{d.name}: eksik sütun {eksik} (sütun adları değiştirilmemeli)")
        for s in SECIMLI_SUTUNLAR:
            if s not in df.columns:
                df[s] = _gerekce_sayfasindan(d, s, df["soru_id"])
                print(f"UYARI: {d.name} ilk sayfasında '{s}' sütunu yok; "
                      + ("'gerekce' sayfasından alındı." if df[s].notna().any() else "boş kabul edildi."))
        parcalar.append(df.assign(dosya=d.name))
    return pd.concat(parcalar, ignore_index=True)


def ceviri_ekle(df: pd.DataFrame, ceviri_yolu: Path) -> pd.DataFrame:
    if not ceviri_yolu.exists():
        return df
    cev = pd.read_csv(ceviri_yolu, dtype=str).dropna(subset=["soru_id", "soru_tr"])
    harita = dict(zip(cev["soru_id"].str.strip(), cev["soru_tr"].str.strip()))
    df = df.copy()
    bos = df["soru_tr"].map(_bos)
    df.loc[bos, "soru_tr"] = df.loc[bos, "soru_id"].map(harita)
    return df


def kullanilabilir(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(kullanılabilir satırlar, elenenler + neden) döndürür."""
    df = df.copy()
    df["tur"] = df["konu"].astype(str).str.strip().str.lower().map(KONULAR)
    df["zorluk"] = df["bizim_zorluk"].astype(str).str.strip().str.capitalize().map(ZORLUKLAR)
    df["dogru_cevap"] = df["cevap"].map(cevap_sayisi)
    notlar = df["notlar"].fillna("").astype(str).str.lower()
    metin = df["soru_tr"].where(~df["soru_tr"].map(_bos), df["soru_en"]).fillna("").astype(str).str.strip()

    neden = pd.Series("", index=df.index)
    neden[df["tur"].isna()] = "konu tanınmadı"
    neden[(neden == "") & df["zorluk"].isna()] = "zorluk boş"
    for n in DISLANAN_NOTLAR:
        neden[(neden == "") & notlar.str.contains(n, regex=False)] = n
    neden[(neden == "") & df["dogru_cevap"].isna()] = "cevap sayı değil"
    neden[(neden == "") & (metin == "")] = "soru metni boş"
    # tekrar kontrolü yalnızca henüz elenmemiş satırlar arasında: ilk kopya elendiyse ikincisi kalır
    for alan, ad in ((metin, "tekrar eden soru"), (df["soru_id"].astype(str), "tekrar eden kimlik")):
        aday = neden == ""
        tekrar = alan[aday].duplicated()
        neden[tekrar[tekrar].index] = ad
    return df[neden == ""], df[neden != ""].assign(neden=neden[neden != ""])


def sec(df: pd.DataFrame, hucre: int, tohum: int = TOHUM) -> pd.DataFrame:
    """Her (tür, zorluk) hücresinden en fazla `hucre` soru; Türkçesi olanlar önce, sabit tohumla."""
    secilen = []
    for (_, _), g in df.groupby(["tur", "zorluk"], sort=True):
        g = g.sort_values("soru_id").copy()
        sira = list(range(len(g)))
        random.Random(f"{tohum}-{g['tur'].iloc[0]}-{g['zorluk'].iloc[0]}").shuffle(sira)
        g["_rastgele"] = sira
        g["_ceviri_yok"] = g["soru_tr"].map(_bos)
        secilen.append(g.sort_values(["_ceviri_yok", "_rastgele"]).head(hucre))
    return pd.concat(secilen).drop(columns=["_rastgele", "_ceviri_yok"]) if secilen else df.head(0)


def kayit(satir: pd.Series, ingilizce: bool = False) -> dict:
    z = int(satir["zorluk"])
    return {
        "id": str(satir["soru_id"]),
        "kaynak": kaynak_adi(satir["soru_id"]),
        "tur": satir["tur"],
        "zorluk": z,
        "zorluk_etiket": {v: k for k, v in ZORLUKLAR.items()}[z],
        "soru": str(satir["soru_en"] if ingilizce else satir["soru_tr"]).strip(),
        "dil": "en" if ingilizce else "tr",
        "dogru_cevap": satir["dogru_cevap"],
        "yazim": "standart",
        "dogrulama": None,
        "etiketleyen": None if _bos(satir.get("etiketleyen")) else str(satir.get("etiketleyen")),
    }


def ana_set(klasor: Path = ETIKET_KLASORU, hucre: int = 100, ingilizce_dahil: bool = False, dil: str = "tr"):
    """
    (jsonl kayıtları, seçim tablosu, çeviri bekleyenler, elenenler) döndürür.
    dil="en": seçim Türkçe setle birebir aynıdır (aynı sorular, aynı sıra), yalnızca soru metni İngilizcedir.
    """
    df = ceviri_ekle(etiketleri_oku(klasor), Path(klasor) / "ceviriler.csv")
    uygun, elenen = kullanilabilir(df)
    secim = sec(uygun, hucre)
    turkce = ~secim["soru_tr"].map(_bos)
    if dil == "en":
        secilen = secim[turkce]  # Türkçe sette olan soruların İngilizcesi: iki set eşleşsin
        eksik = secilen[secilen["soru_en"].map(_bos)]["soru_id"].tolist()
        if eksik:
            raise ValueError(f"İngilizce metni boş sorular var: {eksik[:10]}")
        kayitlar = [kayit(r, ingilizce=True) for _, r in secilen.iterrows()]
    else:
        kayitlar = [kayit(r) for _, r in secim[turkce].iterrows()]
        if ingilizce_dahil:
            kayitlar += [kayit(r, ingilizce=True) for _, r in secim[~turkce].iterrows()]
    sira = {t: i for i, t in enumerate(["sozel", "denklem", "fonksiyon", "sayilar"])}
    # Hücre içi sıra karışık ama sabit: deney "hücrenin ilk N sorusunu" aldığı için kimliğe göre
    # sıralansaydı ilk N soru tek kaynaktan (ör. hepsi DeepMind) gelirdi.
    kayitlar.sort(key=lambda k: (sira.get(k["tur"], 9), k["zorluk"],
                                 hashlib.sha256(f"{TOHUM}-{k['id']}".encode("utf-8")).hexdigest()))
    secim_tablo = secim.assign(ceviri_var=turkce)[["soru_id", "tur", "zorluk", "bizim_zorluk", "ceviri_var", "dosya"]]
    bekleyen = secim[~turkce][["soru_id", "tur", "bizim_zorluk", "soru_en", "cevap"]]
    return kayitlar, secim_tablo, bekleyen, elenen


def hucre_ozeti(uygun_veya_secim: pd.DataFrame) -> pd.DataFrame:
    """Satırlar konu, sütunlar Kolay/Orta/Zor; hiç sorusu olmayan seviye 0 olarak görünür."""
    if uygun_veya_secim.empty:
        return pd.DataFrame(columns=list(ZORLUKLAR))
    t = uygun_veya_secim.groupby(["tur", "zorluk"]).size().unstack("zorluk", fill_value=0)
    t = t.reindex(columns=list(ZORLUKLAR.values()), fill_value=0)
    return t.rename(columns={v: k for k, v in ZORLUKLAR.items()})


def main():
    p = argparse.ArgumentParser(description="Etiketlenmiş Excel'lerden ana test setini kurar")
    p.add_argument("--klasor", type=Path, default=ETIKET_KLASORU)
    p.add_argument("--hucre", type=int, default=100, help="her konu × zorluk hücresinden alınacak soru sayısı")
    p.add_argument("--cikti", type=Path, default=None, help="varsayılan: data/ana_set.jsonl (en: data/ana_set_en.jsonl)")
    p.add_argument("--ingilizce-dahil", action="store_true",
                   help="Türkçesi olmayan seçilmiş soruları İngilizce metinle sete ekle (dil = en)")
    p.add_argument("--dil", choices=["tr", "en"], default="tr",
                   help="en: Türkçe setteki soruların aynılarını İngilizce metinleriyle yazar (dil deneyi)")
    a = p.parse_args()
    a.cikti = a.cikti or (ANA_SET_EN if a.dil == "en" else ANA_SET)
    kayitlar, secim, bekleyen, elenen = ana_set(a.klasor, a.hucre, a.ingilizce_dahil, a.dil)
    jsonl_yaz(kayitlar, a.cikti)
    if a.dil == "en":
        print(f"İngilizce set: {len(kayitlar)} soru → {a.cikti}")
        return
    secim.to_csv(a.cikti.with_name("ana_set_secim.csv"), index=False, encoding="utf-8-sig")
    bekleyen.to_csv(a.cikti.with_name("ana_set_ceviri_bekleyen.csv"), index=False, encoding="utf-8-sig")
    print(f"Seçilen soru sayısı (hücre başına en fazla {a.hucre}):")
    print(hucre_ozeti(secim).to_string())
    eksik = hucre_ozeti(secim)
    eksik = eksik[eksik.lt(a.hucre).any(axis=1)] if not eksik.empty else eksik
    if not eksik.empty:
        print(f"\nUYARI: {a.hucre} sorunun altında kalan hücreler var (yeni aday gerekli).")
    print("\nSete yazılan (Türkçesi olan) soru sayısı:")
    yazilan = pd.DataFrame(kayitlar, columns=["tur", "zorluk"]) if kayitlar else pd.DataFrame(columns=["tur", "zorluk"])
    print(hucre_ozeti(yazilan).to_string() if len(yazilan) else "(yok)")
    print(f"\nSete yazılan: {len(kayitlar)} soru → {a.cikti}")
    print(f"Çeviri bekleyen: {len(bekleyen)} soru → {a.cikti.with_name('ana_set_ceviri_bekleyen.csv')}")
    print("Elenenler:", elenen["neden"].value_counts().to_dict())


if __name__ == "__main__":
    main()
