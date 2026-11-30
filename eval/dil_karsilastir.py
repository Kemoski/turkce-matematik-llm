"""
Dil deneyi: aynı soruların Türkçe çözümlerini başka bir dildeki (İngilizce, Arapça, Çince) çözümlerle
soru soru eşleştirerek karşılaştırır.

    python -m eval.dil_karsilastir                          # results/ana ↔ results/ana_en
    python -m eval.dil_karsilastir --dil ar                 # results/ana ↔ results/ana_ar
    python -m eval.dil_karsilastir --dil hepsi              # sonucu olan tüm diller + ortak özet

Çıktılar (results/ana_<dil>/dil klasörü):
  dil_ozet.csv      model × yöntem: soru sayısı, Türkçe / hedef dil doğruluğu, fark, McNemar p
  dil_zorluk.csv    aynısı zorluk seviyesine göre (yalnızca düşünce zinciri)
  dil_konu.csv      aynısı konuya göre (yalnızca düşünce zinciri)
  dil_cubuk.png     düşünce zinciri: her model için Türkçe ve hedef dil doğruluğu
--dil hepsi ayrıca results/dil_tum/ altına dil_tum.csv ve dil_tum.png (dört dil yan yana) yazar.
Yalnızca iki dilde de çözülmüş (aynı id, model, yöntem) sorular karşılaştırılır.
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from cozucu.ayarlar import DIL_ADLARI, DILLER, SONUC_KLASORU
from eval.analiz import mcnemar_p, yukle

ZORLUK = {1: "Kolay", 2: "Orta", 3: "Zor"}
KONU = {"sozel": "Sözel", "denklem": "Denklem", "fonksiyon": "Fonksiyon", "sayilar": "Sayılar"}
RENK = {"tr": "#2a78d6", "en": "#eb6834", "ar": "#1f9e74", "zh": "#c0392b"}


def sonuc_klasoru(dil: str) -> Path:
    return SONUC_KLASORU / ("ana" if dil == "tr" else f"ana_{dil}")


def eslestir(tr: pd.DataFrame, hedef: pd.DataFrame) -> pd.DataFrame:
    """Her (id, model, yöntem) için Türkçe ve hedef dilin doğru/yanlış sonucu yan yana."""
    anahtar = ["id", "model", "yontem"]
    a = tr[anahtar + ["tur", "zorluk", "dogru_mu"]].rename(columns={"dogru_mu": "dogru_tr"})
    b = hedef[anahtar + ["dogru_mu"]].rename(columns={"dogru_mu": "dogru_hedef"})
    return a.merge(b, on=anahtar, how="inner")


def karsilastir(df: pd.DataFrame, gruplar: list[str]) -> pd.DataFrame:
    satirlar = []
    for anahtar, g in df.groupby(gruplar):
        anahtar = anahtar if isinstance(anahtar, tuple) else (anahtar,)
        yalniz_tr, yalniz_hedef, p = mcnemar_p(g["dogru_tr"], g["dogru_hedef"])
        tr, hd = g["dogru_tr"].mean() * 100, g["dogru_hedef"].mean() * 100
        satirlar.append({**dict(zip(gruplar, anahtar)), "n": len(g), "turkce": round(tr, 1), "hedef": round(hd, 1),
                         "fark": round(hd - tr, 1), "yalniz_tr_dogru": yalniz_tr,
                         "yalniz_hedef_dogru": yalniz_hedef, "p": round(p, 4), "anlamli_0.05": p < 0.05})
    return pd.DataFrame(satirlar)


def _eksen_bicimle(ax) -> None:
    ax.set_ylabel("Düşünce zinciri doğruluğu (%)")
    ax.set_ylim(0, 105)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#e6e5e0", linewidth=0.6)
    ax.set_axisbelow(True)


def cubuk_grafik(ozet: pd.DataFrame, yol: Path, dil: str = "en") -> None:
    c = ozet[ozet["yontem"] == "cot"].sort_values("turkce", ascending=False)
    if c.empty:
        return
    x = np.arange(len(c))
    fig, ax = plt.subplots(figsize=(7.2, 3.6))
    ax.bar(x - 0.2, c["turkce"], 0.38, color=RENK["tr"], label="Türkçe")
    ax.bar(x + 0.2, c["hedef"], 0.38, color=RENK.get(dil, "#888"), label=DIL_ADLARI.get(dil, dil))
    for i, (_, r) in enumerate(c.iterrows()):
        ax.text(i + 0.2, r["hedef"] + 1.5, f"{r['fark']:+.1f}", ha="center", fontsize=8)
    ax.set_xticks(x, c["model"], fontsize=8, rotation=10)
    _eksen_bicimle(ax)
    ax.legend(frameon=False, ncol=2, loc="upper right")
    fig.savefig(yol, dpi=200, bbox_inches="tight")
    plt.close(fig)


def dil_karsilastir(tr_klasor: Path, hedef_klasor: Path, cikti: Path, dil: str = "en") -> dict[str, pd.DataFrame]:
    df = eslestir(yukle(tr_klasor), yukle(hedef_klasor))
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
        t.insert(0, "dil", dil)
        t.to_csv(cikti / f"{ad}.csv", index=False, encoding="utf-8-sig")
    cubuk_grafik(tablolar["dil_ozet"], cikti / "dil_cubuk.png", dil)
    return tablolar


def tum_diller(klasorler: dict[str, Path], yontem: str = "cot") -> pd.DataFrame:
    """
    Model × dil doğruluğu (tek yöntem). Yalnızca o modelin sonucu olan TÜM dillerde çözülmüş sorular sayılır,
    böylece dört dilin oranı aynı soru kümesine dayanır.
    """
    parcalar = []
    for dil, klasor in klasorler.items():
        try:
            d = yukle(klasor)
        except FileNotFoundError:
            continue
        d = d[d["yontem"] == yontem][["id", "model", "dogru_mu"]]
        parcalar.append(d.assign(dil=dil))
    if not parcalar:
        return pd.DataFrame()
    df = pd.concat(parcalar)
    satirlar = []
    for model, g in df.groupby("model"):
        diller = [d for d in klasorler if d in set(g["dil"])]
        ortak = set.intersection(*(set(g[g["dil"] == d]["id"]) for d in diller))
        g = g[g["id"].isin(ortak)]
        satir = {"model": model, "n": len(ortak)}
        satir.update({d: round(g[g["dil"] == d]["dogru_mu"].mean() * 100, 1) for d in diller})
        satirlar.append(satir)
    return pd.DataFrame(satirlar)


def tum_grafik(t: pd.DataFrame, yol: Path) -> None:
    diller = [d for d in DILLER if d in t.columns]
    if t.empty or len(diller) < 2:
        return
    t = t.sort_values(diller[0], ascending=False)
    x, w = np.arange(len(t)), 0.8 / len(diller)
    fig, ax = plt.subplots(figsize=(8, 3.8))
    for i, d in enumerate(diller):
        ax.bar(x + (i - (len(diller) - 1) / 2) * w, t[d], w * 0.95, color=RENK.get(d, "#888"), label=DIL_ADLARI[d])
    ax.set_xticks(x, t["model"], fontsize=8, rotation=10)
    _eksen_bicimle(ax)
    ax.legend(frameon=False, ncol=len(diller), loc="upper right")
    fig.savefig(yol, dpi=200, bbox_inches="tight")
    plt.close(fig)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Türkçe sonuçları başka dildeki sonuçlarla soru soru karşılaştırır.")
    ap.add_argument("--dil", default="en", choices=[d for d in DILLER if d != "tr"] + ["hepsi"])
    ap.add_argument("--tr", type=Path, default=sonuc_klasoru("tr"))
    ap.add_argument("--hedef", "--en", dest="hedef", type=Path, default=None, help="varsayılan: results/ana_<dil>")
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: <hedef>/dil")
    a = ap.parse_args(argv)
    pd.set_option("display.width", 200)
    diller = [d for d in DILLER if d != "tr"] if a.dil == "hepsi" else [a.dil]
    for dil in diller:
        hedef = a.hedef or sonuc_klasoru(dil)
        if a.dil == "hepsi" and not hedef.exists():
            continue
        cikti = a.cikti or hedef / "dil"
        t = dil_karsilastir(a.tr, hedef, cikti, dil)
        print(f"\n=== Türkçe ↔ {DIL_ADLARI[dil]} ===")
        print(t["dil_ozet"].to_string(index=False))
        print(f"CSV ve PNG: {cikti}")
    if a.dil == "hepsi":
        t = tum_diller({d: sonuc_klasoru(d) for d in DILLER})
        cikti = SONUC_KLASORU / "dil_tum"
        cikti.mkdir(parents=True, exist_ok=True)
        t.to_csv(cikti / "dil_tum.csv", index=False, encoding="utf-8-sig")
        tum_grafik(t, cikti / "dil_tum.png")
        print("\n=== Tüm diller (düşünce zinciri, her modelde ortak sorular) ===")
        print(t.to_string(index=False))
        print(f"CSV ve PNG: {cikti}")


if __name__ == "__main__":
    main()
