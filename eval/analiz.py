"""
Deney sonuçlarının analizi (CLAUDE.md §8.5).

    python -m eval.analiz --sonuclar results/

Üretilenler (varsayılan results/analiz/):
  ozet.csv            model × yöntem: n, doğruluk, %95 Wilson aralığı, süre, token, PAL kod hata oranı
  kirilim_tur.csv     doğruluk, soru türüne göre (sözel / fonksiyon / denklem)
  kirilim_yazim.csv   doğruluk, yazıma göre (standart / gayriresmî)
  guven_gruplari.csv  güven etiketine göre doğruluk — doğrulamanın işe yaradığının kanıtı
  ece.csv             beklenen kalibrasyon hatası (guven_skoru, 5 kutu)
  dogruluk_cubuk.png, sure_dogruluk.png, guven_dogruluk.png
  ../hatalar.csv      yanlış cevaplanan sorular (hata analizi için)
"""
import argparse
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # ekransız ortamda PNG üretimi
import matplotlib.pyplot as plt
import pandas as pd

from cozucu.ayarlar import SONUC_KLASORU
from cozucu.veri import jsonl_oku

YONTEM_SIRASI = ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]
GUVEN_SIRASI = ["yuksek", "orta", "dusuk"]
PAL_YONTEMLERI = ["pal", "pal_dogrulama"]
# Rapor renksiz basılacağı için seriler gri ton + desen + işaretle ayrılır.
GRI_TONLAR = ["#f2f2f2", "#bdbdbd", "#7a7a7a", "#404040", "#ffffff"]
DESENLER = ["", "//", "..", "xx", "\\\\"]
ISARETLER = ["o", "s", "^", "D", "v"]


# ---------- İstatistik ----------

def wilson(dogru: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """Wilson skor aralığı. n = 100 gibi küçük örneklerde normal yaklaşımdan daha güvenilirdir."""
    if n == 0:
        return (float("nan"), float("nan"))
    p = dogru / n
    payda = 1 + z * z / n
    merkez = (p + z * z / (2 * n)) / payda
    yari = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / payda
    return (max(0.0, merkez - yari), min(1.0, merkez + yari))


def ece(skorlar: pd.Series, dogrular: pd.Series, kutu: int = 5) -> float:
    """
    Beklenen kalibrasyon hatası: skorlar [0,1] eşit genişlikte kutulara bölünür,
    her kutuda |ortalama güven − doğruluk| farkı kutudaki örnek oranıyla ağırlıklandırılır.
    """
    df = pd.DataFrame({"s": skorlar.astype(float), "d": dogrular.astype(float)}).dropna()
    if df.empty:
        return float("nan")
    df["kutu"] = (df["s"] * kutu).clip(upper=kutu - 1e-9).astype(int)  # 1.0 son kutuya
    toplam = 0.0
    for _, g in df.groupby("kutu"):
        toplam += len(g) / len(df) * abs(g["s"].mean() - g["d"].mean())
    return toplam


# ---------- Veri ----------

def yukle(klasor: Path) -> pd.DataFrame:
    """results/*.jsonl kayıtlarını okur; aynı (id, model, yontem) varsa en sonuncusu kalır."""
    satirlar = [k for d in sorted(Path(klasor).glob("*.jsonl")) for k in jsonl_oku(d)]
    if not satirlar:
        raise FileNotFoundError(f"{klasor} içinde sonuç kaydı (*.jsonl) yok")
    df = pd.DataFrame(satirlar)
    for alan in ("guven", "guven_skoru", "kod_hatasi", "kod", "tur", "yazim", "token", "sure_sn"):
        if alan not in df:
            df[alan] = None
    df["dogru_mu"] = df["dogru_mu"].fillna(False).astype(bool)
    return df.drop_duplicates(["id", "model", "yontem"], keep="last").reset_index(drop=True)


def _sirala(df: pd.DataFrame) -> pd.DataFrame:
    sira = {y: i for i, y in enumerate(YONTEM_SIRASI)}
    return df.sort_values(["model", "yontem"], key=lambda s: s.map(sira).fillna(99) if s.name == "yontem" else s)


# ---------- Tablolar ----------

def ozet_tablosu(df: pd.DataFrame) -> pd.DataFrame:
    satirlar = []
    for (model, yontem), g in df.groupby(["model", "yontem"]):
        n, dogru = len(g), int(g["dogru_mu"].sum())
        alt, ust = wilson(dogru, n)
        kod_hata = (g["kod_hatasi"].notna().mean() * 100) if yontem in PAL_YONTEMLERI else float("nan")
        satirlar.append({
            "model": model, "yontem": yontem, "n": n, "dogru": dogru,
            "dogruluk": round(dogru / n * 100, 1),
            "ga_alt": round(alt * 100, 1), "ga_ust": round(ust * 100, 1),
            "ort_sure_sn": round(pd.to_numeric(g["sure_sn"], errors="coerce").mean(), 2),
            "ort_token": round(pd.to_numeric(g["token"], errors="coerce").mean(), 1),
            "kod_hata_orani": round(kod_hata, 1),
        })
    return _sirala(pd.DataFrame(satirlar)).reset_index(drop=True)


def kirilim(df: pd.DataFrame, alan: str) -> pd.DataFrame:
    """Model × yöntem satırları, `alan` değerleri sütunlar; hücre = doğruluk (%)."""
    tablo = (df.dropna(subset=[alan]).groupby(["model", "yontem", alan])["dogru_mu"]
             .mean().mul(100).round(1).unstack(alan).reset_index())
    tablo.columns.name = None
    return _sirala(tablo).reset_index(drop=True)


def guven_gruplari(df: pd.DataFrame) -> pd.DataFrame:
    g = df.dropna(subset=["guven"])
    if g.empty:
        return pd.DataFrame(columns=["model", "yontem", "guven", "n", "dogruluk"])
    tablo = (g.groupby(["model", "yontem", "guven"])["dogru_mu"]
             .agg(n="size", dogruluk=lambda s: round(s.mean() * 100, 1)).reset_index())
    tablo["guven"] = pd.Categorical(tablo["guven"], GUVEN_SIRASI, ordered=True)
    return tablo.sort_values(["model", "yontem", "guven"]).reset_index(drop=True)


def ece_tablosu(df: pd.DataFrame) -> pd.DataFrame:
    satirlar = []
    for (model, yontem), g in df.dropna(subset=["guven_skoru"]).groupby(["model", "yontem"]):
        satirlar.append({"model": model, "yontem": yontem, "n": len(g),
                         "ort_guven_skoru": round(g["guven_skoru"].astype(float).mean(), 3),
                         "dogruluk": round(g["dogru_mu"].mean(), 3),
                         "ece": round(ece(g["guven_skoru"], g["dogru_mu"]), 3)})
    return pd.DataFrame(satirlar, columns=["model", "yontem", "n", "ort_guven_skoru", "dogruluk", "ece"])


def hatalar(df: pd.DataFrame) -> pd.DataFrame:
    sutunlar = ["model", "yontem", "id", "tur", "yazim", "soru", "dogru_cevap", "tahmin",
                "cot_cevap", "pal_cevap", "guven", "kod_hatasi", "hata", "ham_cikti"]
    yanlis = df[~df["dogru_mu"]].reindex(columns=sutunlar)
    yanlis["ham_cikti"] = yanlis["ham_cikti"].astype(str).str.slice(0, 500)
    return _sirala(yanlis).reset_index(drop=True)


# ---------- Grafikler ----------

def _eksen_sade(ax):
    for kenar in ("top", "right"):
        ax.spines[kenar].set_visible(False)
    ax.grid(axis="y", color="#dddddd", linewidth=0.6)
    ax.set_axisbelow(True)


def dogruluk_grafigi(ozet: pd.DataFrame, yol: Path) -> None:
    """Yöntem × model doğruluk çubukları; hata çubukları %95 Wilson aralığı."""
    yontemler = [y for y in YONTEM_SIRASI if y in set(ozet["yontem"])]
    modeller = sorted(ozet["model"].unique())
    genislik = 0.8 / max(len(modeller), 1)
    fig, ax = plt.subplots(figsize=(9, 4.8))
    for i, model in enumerate(modeller):
        m = ozet[ozet["model"] == model].set_index("yontem").reindex(yontemler)
        xler = [j + (i - (len(modeller) - 1) / 2) * genislik for j in range(len(yontemler))]
        hata = [m["dogruluk"] - m["ga_alt"], m["ga_ust"] - m["dogruluk"]]
        ax.bar(xler, m["dogruluk"], genislik * 0.92, label=model,
               color=GRI_TONLAR[i % len(GRI_TONLAR)], hatch=DESENLER[i % len(DESENLER)],
               edgecolor="black", linewidth=0.6, yerr=hata, capsize=2,
               error_kw={"elinewidth": 0.8, "ecolor": "black"})
    ax.set_xticks(range(len(yontemler)), yontemler)
    ax.set_ylabel("Doğruluk (%)")
    ax.set_ylim(0, 105)
    ax.set_title("Yöntem ve modele göre doğruluk (hata çubuğu: %95 Wilson aralığı)")
    ax.legend(title="Model", frameon=False, ncols=min(len(modeller), 3), loc="upper left")
    _eksen_sade(ax)
    fig.tight_layout()
    fig.savefig(yol, dpi=150)
    plt.close(fig)


def sure_dogruluk_grafigi(ozet: pd.DataFrame, yol: Path) -> None:
    """Ortalama süre – doğruluk saçılımı; her nokta bir model × yöntem, işaret şekli modeli gösterir."""
    fig, ax = plt.subplots(figsize=(8, 4.8))
    for i, (model, g) in enumerate(ozet.groupby("model")):
        ax.scatter(g["ort_sure_sn"], g["dogruluk"], s=55, marker=ISARETLER[i % len(ISARETLER)],
                   facecolor=GRI_TONLAR[(i + 1) % len(GRI_TONLAR)], edgecolor="black",
                   linewidth=0.7, label=model, zorder=3)
        for _, r in g.iterrows():
            ax.annotate(r["yontem"], (r["ort_sure_sn"], r["dogruluk"]), fontsize=7,
                        xytext=(5, 3), textcoords="offset points")
    ax.set_xlabel("Ortalama süre (sn / soru)")
    ax.set_ylabel("Doğruluk (%)")
    ax.set_title("Süre – doğruluk dengesi")
    ax.legend(title="Model", frameon=False)
    _eksen_sade(ax)
    fig.tight_layout()
    fig.savefig(yol, dpi=150)
    plt.close(fig)


def guven_grafigi(gruplar: pd.DataFrame, yol: Path) -> None:
    """Güven etiketine göre doğruluk; iyi bir doğrulayıcıda yüksek > orta > düşük olmalı."""
    if gruplar.empty:
        return
    gruplar = gruplar.assign(seri=gruplar["model"] + " / " + gruplar["yontem"])
    seriler = list(dict.fromkeys(gruplar["seri"]))
    genislik = 0.8 / len(seriler)
    fig, ax = plt.subplots(figsize=(9, 4.8))
    for i, seri in enumerate(seriler):
        g = gruplar[gruplar["seri"] == seri].set_index("guven").reindex(GUVEN_SIRASI)
        xler = [j + (i - (len(seriler) - 1) / 2) * genislik for j in range(3)]
        ax.bar(xler, g["dogruluk"], genislik * 0.92, label=seri,
               color=GRI_TONLAR[i % len(GRI_TONLAR)], hatch=DESENLER[i % len(DESENLER)],
               edgecolor="black", linewidth=0.6)
        for x, (d, n) in zip(xler, zip(g["dogruluk"], g["n"])):
            if pd.notna(n):
                ax.annotate(f"n={int(n)}", (x, 0 if pd.isna(d) else d), ha="center", fontsize=6,
                            xytext=(0, 2), textcoords="offset points")
    ax.set_xticks(range(3), ["yüksek", "orta", "düşük"])
    ax.set_xlabel("Güven etiketi")
    ax.set_ylabel("Doğruluk (%)")
    ax.set_ylim(0, 110)
    ax.set_title("Güven etiketine göre doğruluk")
    ax.legend(frameon=False, fontsize=7, ncols=2, loc="upper right")
    _eksen_sade(ax)
    fig.tight_layout()
    fig.savefig(yol, dpi=150)
    plt.close(fig)


# ---------- Ana akış ----------

def analiz_et(sonuclar: Path, cikti: Path | None = None) -> dict[str, pd.DataFrame]:
    sonuclar = Path(sonuclar)
    cikti = Path(cikti) if cikti else sonuclar / "analiz"
    cikti.mkdir(parents=True, exist_ok=True)
    df = yukle(sonuclar)
    tablolar = {
        "ozet": ozet_tablosu(df),
        "kirilim_tur": kirilim(df, "tur"),
        "kirilim_yazim": kirilim(df, "yazim"),
        "guven_gruplari": guven_gruplari(df),
        "ece": ece_tablosu(df),
    }
    for ad, tablo in tablolar.items():
        tablo.to_csv(cikti / f"{ad}.csv", index=False, encoding="utf-8-sig")  # Excel Türkçe karakter
    hatalar(df).to_csv(sonuclar / "hatalar.csv", index=False, encoding="utf-8-sig")
    dogruluk_grafigi(tablolar["ozet"], cikti / "dogruluk_cubuk.png")
    sure_dogruluk_grafigi(tablolar["ozet"], cikti / "sure_dogruluk.png")
    guven_grafigi(tablolar["guven_gruplari"], cikti / "guven_dogruluk.png")
    return tablolar


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Deney sonuçlarını analiz eder.")
    ap.add_argument("--sonuclar", type=Path, default=SONUC_KLASORU)
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: <sonuclar>/analiz")
    args = ap.parse_args(argv)
    tablolar = analiz_et(args.sonuclar, args.cikti)
    with pd.option_context("display.width", 200, "display.max_columns", 20):
        for ad in ("ozet", "kirilim_tur", "kirilim_yazim", "guven_gruplari", "ece"):
            print(f"\n=== {ad} ===")
            print(tablolar[ad].to_string(index=False) if not tablolar[ad].empty else "(veri yok)")
    print(f"\nCSV ve PNG dosyaları: {args.cikti or args.sonuclar / 'analiz'}")


if __name__ == "__main__":
    main()
