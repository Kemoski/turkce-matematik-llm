"""
v2 test seti: 150 sözel (gsm8k_tr_v02, her zorluk seviyesinden 30) + 150 üretilmiş (uret_sorular_v2).

    python -m data.test_v2_olustur

Sözel soruların her seviyede yarısı gayriresmî yazıma çevrilir (gayriresmi_sozel).
Sözel havuzdan çıkarılanlar: pilot setteki sorular, cevabı düz tam sayı olmayanlar,
çözüm adımı sayılamayanlar (adım = 0). Pilot set (pilot_test.jsonl) değiştirilmez.
"""
import re
from pathlib import Path

import pandas as pd

from cozucu.ayarlar import GSM8K_TR_V02, PILOT_SET, PROJE_KOK, TOHUM
from cozucu.veri import jsonl_oku
from data.pilot_seti_olustur import gsm_cevabi, jsonl_yaz
from data.uret_sorular_v2 import uretilen_sorular_v2
from data.zorluk import adim_sayisi, sozel_ozellikleri, sozel_zorluk

V2_SET = PROJE_KOK / "data" / "test_v2.jsonl"
SEVIYE_BASINA_SOZEL = 30


TR_ASCII = str.maketrans("çğıöşüÇĞİÖŞÜâîû", "cgiosuCGIOSUaiu")


def gayriresmi_sozel(metin: str) -> str:
    """
    Sözel soruyu gerçek kullanıcıların hızlı yazımına çevirir: Türkçe karakter yok, hepsi küçük harf,
    noktalama ve kesme işareti yok. Sayılar ve ondalık/binlik ayraçları (2,5 / 1.000) korunur;
    sorunun matematiksel içeriği değişmez.
    """
    metin = metin.replace("I", "ı").replace("İ", "i").lower().translate(TR_ASCII)
    metin = re.sub(r"['’]", "", metin)  # Ali'nin → alinin (hızlı yazımda bitişik)
    metin = re.sub(r"(?<!\d)[.,](?!\d)|[?!:;\"“”()]", " ", metin)
    return re.sub(r"\s+", " ", metin).strip()


def sozel_havuzu(parquet_yolu: Path = GSM8K_TR_V02) -> pd.DataFrame:
    df = pd.read_parquet(parquet_yolu)
    df["soru"] = df["question"].str.strip()
    df["dogru_cevap"] = df["answer"].map(gsm_cevabi)
    df["adim"] = df["answer"].map(adim_sayisi)
    pilot = {s["soru"] for s in jsonl_oku(PILOT_SET)} if PILOT_SET.exists() else set()
    df = df[df["dogru_cevap"].notna() & (df["adim"] > 0) & ~df["soru"].isin(pilot)].copy()
    df["zorluk"] = df["adim"].map(sozel_zorluk)
    return df


def sozel_sorular_v2(parquet_yolu: Path = GSM8K_TR_V02) -> list[dict]:
    havuz = sozel_havuzu(parquet_yolu)
    secilen = []
    for seviye in range(1, 6):
        aday = havuz[havuz["zorluk"] == seviye]
        if len(aday) < SEVIYE_BASINA_SOZEL:
            raise ValueError(f"Zorluk {seviye} için yalnızca {len(aday)} aday var")
        secilen.append(aday.sample(n=SEVIYE_BASINA_SOZEL, random_state=TOHUM))
    secilen = pd.concat(secilen)
    sorular = []
    for i, r in enumerate(secilen.itertuples(), start=1):
        gayriresmi = (i - 1) % SEVIYE_BASINA_SOZEL % 2 == 1  # her seviyede 15 standart + 15 gayriresmî
        sorular.append({
            "id": f"s2_{i:04d}",
            "kaynak": "gsm8k_tr_v02",
            "tur": "sozel",
            "alt_tur": "sozel",
            "derece": None,
            "adim": int(r.adim),
            "ozellikler": sozel_ozellikleri(r.soru),  # özgün metinden
            "zorluk": int(r.zorluk),
            "yazim": "gayriresmi" if gayriresmi else "standart",
            "soru": gayriresmi_sozel(r.soru) if gayriresmi else r.soru,
            "dogru_cevap": int(r.dogru_cevap),
            "dogrulama": None,
        })
    return sorular


def test_v2(parquet_yolu: Path = GSM8K_TR_V02) -> list[dict]:
    return sozel_sorular_v2(parquet_yolu) + uretilen_sorular_v2()


if __name__ == "__main__":
    satirlar = test_v2()
    jsonl_yaz(satirlar, V2_SET)
    df = pd.DataFrame(satirlar)
    print(f"{len(satirlar)} soru yazıldı: {V2_SET}")
    print(df.pivot_table(index="zorluk", columns="alt_tur", values="id", aggfunc="count",
                         fill_value=0).to_string())
