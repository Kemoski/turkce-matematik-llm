"""
Pilot test setini oluşturur: 50 sözel (gsm8k_tr_v02) + 30 fonksiyon + 20 denklem.

Kullanım:
    python -m data.pilot_seti_olustur
"""
import json
import re
from pathlib import Path

import pandas as pd

from cozucu.ayarlar import GSM8K_TR_V02, PILOT_SET, TOHUM
from data.uret_sorular import denklem_sorulari, fonksiyon_sorulari

GSM_ADET = 50


def gsm_cevabi(cevap_metni: str) -> int | None:
    """
    GSM8K cevabındaki '#### 72' kısmını tam sayıya çevirir.
    Çeviride nokta/virgül tutarsız ('276.000' binlik, '3.5' ondalık), bu yüzden
    yalnızca düz tam sayılar kabul edilir; diğerleri None döner ve setten çıkarılır.
    """
    son = cevap_metni.split("####")[-1]
    son = re.sub(r"[\s$₺%]", "", son)
    return int(son) if re.fullmatch(r"-?\d+", son) else None


def gsm_sorulari(parquet_yolu: Path = GSM8K_TR_V02, adet: int = GSM_ADET) -> list[dict]:
    df = pd.read_parquet(parquet_yolu)
    df = df[df["answer"].map(gsm_cevabi).notna()]
    secilen = df.sample(n=adet, random_state=TOHUM)
    return [
        {
            "id": f"gsm_{i:04d}",
            "kaynak": "gsm8k_tr_v02",
            "tur": "sozel",
            "soru": satir.question.strip(),
            "dogru_cevap": gsm_cevabi(satir.answer),
            "yazim": "standart",
            "dogrulama": None,
        }
        for i, satir in enumerate(secilen.itertuples(), start=1)
    ]


def pilot_seti(parquet_yolu: Path = GSM8K_TR_V02) -> list[dict]:
    return gsm_sorulari(parquet_yolu) + fonksiyon_sorulari(30) + denklem_sorulari(20)


def jsonl_yaz(satirlar: list[dict], yol: Path) -> None:
    yol.parent.mkdir(parents=True, exist_ok=True)
    with open(yol, "w", encoding="utf-8", newline="\n") as f:
        for s in satirlar:
            f.write(json.dumps(s, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    satirlar = pilot_seti()
    jsonl_yaz(satirlar, PILOT_SET)
    print(f"{len(satirlar)} soru yazıldı: {PILOT_SET}")
