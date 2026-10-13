"""
Rapor şekillerini pilot sonuçlarından üretir (renksiz, Word sayfa genişliğine uygun).

    python docs/rapor/sekiller_olustur.py          → docs/rapor/sekiller/*.png
"""
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KOK))

import matplotlib.pyplot as plt  # noqa: E402

from eval import analiz  # noqa: E402

CIKTI = Path(__file__).parent / "sekiller"
RAPOR_YONTEMLERI = ["zero_shot", "cot", "pal_dogrulama"]


def kaydet(fig, ad):
    fig.savefig(CIKTI / f"{ad}.png", dpi=170, bbox_inches="tight")
    plt.close(fig)


def main():
    CIKTI.mkdir(parents=True, exist_ok=True)
    df = analiz.normal_sorular(analiz.yukle(KOK / "results"))
    tablolar = analiz.tablolari_hesapla(df)
    kaydet(analiz.dogruluk_grafigi(tablolar["ozet"]), "dogruluk_cubuk")
    oz = tablolar["model_ozeti"]
    kaydet(analiz.zorluk_egrisi_grafigi(oz[oz["yontem"].isin(RAPOR_YONTEMLERI)]), "zorluk_egrisi")
    kaydet(analiz.guven_grafigi(tablolar["guven_gruplari"]), "guven_dogruluk")
    print("Şekiller:", ", ".join(p.name for p in sorted(CIKTI.glob("*.png"))))


if __name__ == "__main__":
    main()
