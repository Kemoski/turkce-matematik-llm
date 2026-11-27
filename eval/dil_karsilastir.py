"""
Dil deneyi: aynı soruların Türkçe ve İngilizce çözümlerini soru soru eşleştirerek karşılaştırır.

    python -m eval.dil_karsilastir                                  # results/ana ↔ results/ana_en
    python -m eval.dil_karsilastir --tr results/ana --en results/ana_en --cikti results/ana_en/dil

Çıktılar (cikti klasörü):
  dil_ozet.csv      model × yöntem: soru sayısı, Türkçe / İngilizce doğruluk, fark, McNemar p
  dil_zorluk.csv    aynısı zorluk seviyesine göre (yalnızca düşünce zinciri)
  dil_konu.csv      aynısı konuya göre (yalnızca düşünce zinciri)
  dil_cubuk.png     düşünce zinciri: her model için Türkçe ve İngilizce doğruluk
Yalnızca iki dilde de çözülmüş (aynı id, model, yöntem) sorular karşılaştırılır.
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from cozucu.ayarlar import SONUC_KLASORU
from eval.analiz import mcnemar_p, yukle

ZORLUK = {1: "Kolay", 2: "Orta", 3: "Zor"}
KONU = {"sozel": "Sözel", "denklem": "Denklem", "fonksiyon": "Fonksiyon", "sayilar": "Sayılar"}


def eslestir(tr: pd.DataFrame, en: pd.DataFrame) -> pd.DataFrame:
    """Her (id, model, yöntem) için iki dilin doğru/yanlış sonucu yan yana."""
    anahtar = ["id", "model", "yontem"]
    a = tr[anahtar + ["tur", "zorluk", "dogru_mu"]].rename(columns={"dogru_mu": "dogru_tr"})
    b = en[anahtar + ["dogru_mu"]].rename(columns={"dogru_mu": "dogru_en"})
    return a.merge(b, on=anahtar, how="inner")


def karsilastir(df: pd.DataFrame, gruplar: list[str]) -> pd.DataFrame:
    satirlar = []
    for anahtar, g in df.groupby(gruplar):
        anahtar = anahtar if isinstance(anahtar, tuple) else (anahtar,)
        yalniz_tr, yalniz_en, p = mcnemar_p(g["dogru_tr"], g["dogru_en"])
        tr, en = g["dogru_tr"].mean() * 100, g["dogru_en"].mean() * 100
        satirlar.append({**dict(zip(gruplar, anahtar)), "n": len(g), "turkce": round(tr, 1), "ingilizce": round(en, 1),
                         "fark_en_eksi_tr": round(en - tr, 1), "yalniz_tr_dogru": yalniz_tr,
                         "yalniz_en_dogru": yalniz_en, "p": round(p, 4), "anlamli_0.05": p < 0.05})
    return pd.DataFrame(satirlar)


def cubuk_grafik(ozet: pd.DataFrame, yol: Path) -> None:
    c = ozet[ozet["yontem"] == "cot"].sort_values("turkce", ascending=False)
    if c.empty:
        return
    x = np.arange(len(c))
    fig, ax = plt.subplots(figsize=(7.2, 3.6))
    ax.bar(x - 0.2, c["turkce"], 0.38, color="#2a78d6", label="Türkçe")
    ax.bar(x + 0.2, c["ingilizce"], 0.38, color="#eb6834", label="İngilizce")
    for i, (_, r) in enumerate(c.iterrows()):
        ax.text(i + 0.2, r["ingilizce"] + 1.5, f"{r['fark_en_eksi_tr']:+.1f}", ha="center", fontsize=8)
    ax.set_xticks(x, c["model"], fontsize=8, rotation=10)
    ax.set_ylabel("Düşünce zinciri doğruluğu (%)")
    ax.set_ylim(0, 105)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#e6e5e0", linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend(frameon=False, ncol=2, loc="upper right")
    fig.savefig(yol, dpi=200, bbox_inches="tight")
    plt.close(fig)


def dil_karsilastir(tr_klasor: Path, en_klasor: Path, cikti: Path) -> dict[str, pd.DataFrame]:
    df = eslestir(yukle(tr_klasor), yukle(en_klasor))
    if df.empty:
        raise SystemExit("İki dilde de çözülmüş ortak soru yok (aynı id, model, yöntem).")
    cot = df[df["yontem"] == "cot"]
    tablolar = {
        "dil_ozet": karsilastir(df, ["model", "yontem"]),
        "dil_zorluk": karsilastir(cot.assign(zorluk=cot["zorluk"].map(ZORLUK)), ["model", "zorluk"]),
        "dil_konu": karsilastir(cot.assign(tur=cot["tur"].map(KONU)), ["model", "tur"]),
    }
    cikti.mkdir(parents=True, exist_ok=True)
    for ad, t in tablolar.items():
        t.to_csv(cikti / f"{ad}.csv", index=False, encoding="utf-8-sig")
    cubuk_grafik(tablolar["dil_ozet"], cikti / "dil_cubuk.png")
    return tablolar


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Türkçe ve İngilizce sonuçları soru soru karşılaştırır.")
    ap.add_argument("--tr", type=Path, default=SONUC_KLASORU / "ana")
    ap.add_argument("--en", type=Path, default=SONUC_KLASORU / "ana_en")
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: <en>/dil")
    a = ap.parse_args(argv)
    t = dil_karsilastir(a.tr, a.en, a.cikti or a.en / "dil")
    pd.set_option("display.width", 200)
    print(t["dil_ozet"].to_string(index=False))
    print(f"\nCSV ve PNG: {a.cikti or a.en / 'dil'}")


if __name__ == "__main__":
    main()
