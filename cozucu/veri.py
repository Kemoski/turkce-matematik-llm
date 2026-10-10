"""
Veri seti okuma. Ham setlerde sütun adları sete göre değiştiği için soru ve cevap
sütunları aday listesinden otomatik bulunur. Pilot test seti JSONL formatındadır.
"""
import json
from pathlib import Path

import pandas as pd

from cozucu.cevap import cevabi_ayikla, sayiya_cevir

SUTUN_ADAYLARI = {
    "soru": ["question", "soru", "problem", "Problem", "Body", "input", "query", "instruction"],
    "cevap": ["answer", "cevap", "Answer", "final_answer", "solution", "output", "response"],
}
DESTEKLENEN_UZANTILAR = (".jsonl", ".json", ".parquet", ".csv")


def sutun_bul(df: pd.DataFrame, tur: str) -> str | None:
    """'soru' veya 'cevap' için df'te bulunan ilk aday sütun adını döndürür."""
    for aday in SUTUN_ADAYLARI[tur]:
        if aday in df.columns:
            return aday
    kucuk = {c.lower(): c for c in df.columns}
    for aday in SUTUN_ADAYLARI[tur]:
        if aday.lower() in kucuk:
            return kucuk[aday.lower()]
    return None


def veri_dosyasi_bul(yol: Path) -> Path:
    """Klasör verilirse içindeki veri dosyasını seçer; adında 'test' geçen tercih edilir."""
    yol = Path(yol)
    if yol.is_file():
        return yol
    dosyalar = sorted(p for p in yol.rglob("*") if p.suffix in DESTEKLENEN_UZANTILAR
                      and ".cache" not in p.parts)
    if not dosyalar:
        raise FileNotFoundError(f"{yol} içinde veri dosyası yok ({', '.join(DESTEKLENEN_UZANTILAR)})")
    testler = [p for p in dosyalar if "test" in p.name.lower()]
    return (testler or dosyalar)[0]


def tablo_oku(yol: Path) -> pd.DataFrame:
    yol = veri_dosyasi_bul(yol)
    if yol.suffix == ".parquet":
        return pd.read_parquet(yol)
    if yol.suffix == ".jsonl":
        return pd.read_json(yol, lines=True)
    if yol.suffix == ".json":
        return pd.read_json(yol)
    return pd.read_csv(yol)


def jsonl_oku(yol: Path) -> list[dict]:
    """JSONL dosyasını satır satır okur; bozuk (yarım yazılmış) satırları atlar."""
    satirlar = []
    with open(yol, encoding="utf-8") as f:
        for satir in f:
            satir = satir.strip()
            if not satir:
                continue
            try:
                satirlar.append(json.loads(satir))
            except json.JSONDecodeError:
                continue
    return satirlar


def ham_cevap(metin) -> float | None:
    """Ham set cevabı: GSM8K '#### 72' biçimi, düz sayı veya çözüm metni olabilir."""
    if metin is None:
        return None
    if isinstance(metin, (int, float)):
        return float(metin)
    metin = str(metin)
    if "####" in metin:
        return sayiya_cevir(metin.split("####")[-1])
    return sayiya_cevir(metin) if sayiya_cevir(metin) is not None else cevabi_ayikla(metin)


def ornekleri_yukle(yol: Path) -> list[dict]:
    """
    Pilot JSONL setini olduğu gibi, ham bir veri setini ise pilot formatına çevirerek döndürür.
    Ortak format: id, kaynak, tur, soru, dogru_cevap, yazim, dogrulama.
    """
    yol = Path(yol)
    if yol.is_file() and yol.suffix == ".jsonl":
        satirlar = jsonl_oku(yol)
        if satirlar and {"id", "soru", "dogru_cevap"} <= satirlar[0].keys():
            return satirlar
    df = tablo_oku(yol)
    soru_s, cevap_s = sutun_bul(df, "soru"), sutun_bul(df, "cevap")
    if soru_s is None:
        raise ValueError(f"Soru sütunu bulunamadı. Sütunlar: {list(df.columns)}")
    kaynak = yol.name if yol.is_dir() else yol.parent.name
    return [
        {
            "id": f"{kaynak}_{i:05d}",
            "kaynak": kaynak,
            "tur": "sozel",
            "soru": str(satir[soru_s]).strip(),
            "dogru_cevap": ham_cevap(satir[cevap_s]) if cevap_s else None,
            "yazim": "standart",
            "dogrulama": None,
        }
        for i, satir in enumerate(df.to_dict("records"), start=1)
    ]
