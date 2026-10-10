"""
Deney sonuçlarının analizi (CLAUDE.md §8.5).

    python -m eval.analiz --sonuclar results/

Üretilenler (varsayılan results/analiz/):
  ozet.csv            model × yöntem: n, doğruluk, %95 Wilson aralığı, süre, token, PAL kod hata oranı
  kirilim_tur.csv     doğruluk, soru türüne göre (sözel / fonksiyon / denklem)
  kirilim_yazim.csv   doğruluk, yazıma göre (standart / gayriresmî)
  guven_gruplari.csv  güven etiketine göre doğruluk — doğrulamanın işe yaradığının kanıtı
  ece.csv             beklenen kalibrasyon hatası (guven_skoru, 5 kutu)
  dogruluk_cubuk.png  yöntem × model doğruluk (Wilson hata çubuklarıyla)
  kirilim_tur.png     soru türüne göre doğruluk (model başına panel)
  kirilim_yazim.png   standart / gayriresmî yazıma göre doğruluk
  guven_dogruluk.png  güven etiketine göre doğruluk
  kalibrasyon.png     güvenilirlik diyagramı (güven skoru ↔ gerçek doğruluk, ECE)
  sure_dogruluk.png   ortalama süre – doğruluk saçılımı
  sure_dagilimi.png   soru başına süre dağılımı (kutu grafiği)
  token.png           yönteme göre ortalama token
  ../hatalar.csv      yanlış cevaplanan sorular (hata analizi için)
"""
import argparse
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # ekransız ortamda PNG üretimi
import matplotlib.pyplot as plt
import pandas as pd
from matplotlib.figure import Figure

from cozucu.ayarlar import SONUC_KLASORU
from cozucu.veri import jsonl_oku

YONTEM_SIRASI = ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]
GUVEN_SIRASI = ["yuksek", "orta", "dusuk"]
PAL_YONTEMLERI = ["pal", "pal_dogrulama"]
EKSEN_ETIKETLERI = {"sozel": "Sözel", "fonksiyon": "Fonksiyon", "denklem": "Denklem",
                    "standart": "Standart", "gayriresmi": "Gayriresmî"}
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


def _gruplu_cubuk(ax, df: pd.DataFrame, x_alan: str, x_sira: list, seri_alan: str, deger_alan: str,
                  seriler: list | None = None, alt: str | None = None, ust: str | None = None) -> None:
    """x_sira gruplarında her seri için yan yana çubuk; alt/ust verilirse hata çubuğu çizer."""
    seriler = seriler or list(dict.fromkeys(df[seri_alan]))
    genislik = 0.8 / max(len(seriler), 1)
    for i, seri in enumerate(seriler):
        g = df[df[seri_alan] == seri].set_index(x_alan).reindex(x_sira)
        xler = [j + (i - (len(seriler) - 1) / 2) * genislik for j in range(len(x_sira))]
        degerler = g[deger_alan].to_numpy(dtype=float)
        hata = [degerler - g[alt].to_numpy(dtype=float), g[ust].to_numpy(dtype=float) - degerler] if alt else None
        ax.bar(xler, degerler, genislik * 0.92, label=seri,
               color=GRI_TONLAR[i % len(GRI_TONLAR)], hatch=DESENLER[i % len(DESENLER)],
               edgecolor="black", linewidth=0.6, yerr=hata, capsize=2,
               error_kw={"elinewidth": 0.8, "ecolor": "black"})
    ax.set_xticks(range(len(x_sira)), x_sira)


def _mevcut_yontemler(df: pd.DataFrame) -> list[str]:
    return [y for y in YONTEM_SIRASI if y in set(df["yontem"])] + \
           sorted(set(df["yontem"]) - set(YONTEM_SIRASI))


def dogruluk_grafigi(ozet: pd.DataFrame) -> Figure:
    """Yöntem × model doğruluk çubukları; hata çubukları %95 Wilson aralığı."""
    fig, ax = plt.subplots(figsize=(9, 4.8))
    _gruplu_cubuk(ax, ozet, "yontem", _mevcut_yontemler(ozet), "model", "dogruluk",
                  seriler=sorted(ozet["model"].unique()), alt="ga_alt", ust="ga_ust")
    ax.set_ylabel("Doğruluk (%)")
    ax.set_ylim(0, 105)
    ax.set_title("Yöntem ve modele göre doğruluk (hata çubuğu: %95 Wilson aralığı)")
    ax.legend(title="Model", frameon=False, ncols=3, loc="upper left")
    _eksen_sade(ax)
    fig.tight_layout()
    return fig


def sure_dogruluk_grafigi(ozet: pd.DataFrame) -> Figure:
    """Ortalama süre – doğruluk saçılımı; her nokta bir model × yöntem, işaret şekli modeli gösterir."""
    fig, ax = plt.subplots(figsize=(8, 4.8))
    for i, (model, g) in enumerate(ozet.groupby("model")):
        ax.scatter(g["ort_sure_sn"].to_numpy(dtype=float), g["dogruluk"].to_numpy(dtype=float), s=55, marker=ISARETLER[i % len(ISARETLER)],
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
    return fig


def guven_grafigi(gruplar: pd.DataFrame) -> Figure | None:
    """Güven etiketine göre doğruluk; iyi bir doğrulayıcıda yüksek > orta > düşük olmalı."""
    if gruplar.empty:
        return None
    gruplar = gruplar.assign(seri=gruplar["model"] + " / " + gruplar["yontem"],
                             guven=gruplar["guven"].astype(str))
    fig, ax = plt.subplots(figsize=(9, 4.8))
    _gruplu_cubuk(ax, gruplar, "guven", GUVEN_SIRASI, "seri", "dogruluk")
    seriler = list(dict.fromkeys(gruplar["seri"]))
    genislik = 0.8 / len(seriler)
    for i, seri in enumerate(seriler):
        g = gruplar[gruplar["seri"] == seri].set_index("guven").reindex(GUVEN_SIRASI)
        for j, (d, n) in enumerate(zip(g["dogruluk"], g["n"])):
            if pd.notna(n):
                x = j + (i - (len(seriler) - 1) / 2) * genislik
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
    return fig


def kirilim_grafigi(df: pd.DataFrame, alan: str, sira: list[str], baslik: str) -> Figure | None:
    """Her model için ayrı panel: x = alan değerleri (tür / yazım), çubuklar = yöntemler."""
    veri = df.dropna(subset=[alan])
    if veri.empty:
        return None
    tablo = (veri.groupby(["model", "yontem", alan])["dogru_mu"].mean().mul(100).reset_index())
    sira = [s for s in sira if s in set(tablo[alan])]
    modeller = sorted(tablo["model"].unique())
    yontemler = _mevcut_yontemler(tablo)
    fig, eksenler = plt.subplots(1, len(modeller), figsize=(4.2 * len(modeller) + 1.5, 4.6),
                                 sharey=True, squeeze=False)
    for ax, model in zip(eksenler[0], modeller):
        _gruplu_cubuk(ax, tablo[tablo["model"] == model], alan, sira, "yontem", "dogru_mu",
                      seriler=yontemler)
        ax.set_xticks(range(len(sira)), [EKSEN_ETIKETLERI.get(s, s) for s in sira])
        ax.set_title(model, fontsize=10)
        ax.set_ylim(0, 105)
        _eksen_sade(ax)
    eksenler[0][0].set_ylabel("Doğruluk (%)")
    eksenler[0][-1].legend(title="Yöntem", frameon=False, fontsize=8, loc="upper left",
                           bbox_to_anchor=(1.01, 1))
    fig.suptitle(baslik)
    fig.tight_layout()
    return fig


def kalibrasyon_grafigi(df: pd.DataFrame, kutu: int = 5) -> Figure | None:
    """
    Güvenilirlik diyagramı: her kutuda ortalama güven skoru (x) ve gerçek doğruluk (y).
    Mükemmel kalibrasyonda noktalar köşegen üzerindedir; köşegenin altı aşırı özgüven demektir.
    """
    veri = df.dropna(subset=["guven_skoru"])
    if veri.empty:
        return None
    fig, ax = plt.subplots(figsize=(6.4, 5.4))
    ax.plot([0, 1], [0, 1], linestyle="--", color="black", linewidth=0.8, label="mükemmel kalibrasyon")
    for i, ((model, yontem), g) in enumerate(veri.groupby(["model", "yontem"])):
        s = g["guven_skoru"].astype(float)
        k = (s * kutu).clip(upper=kutu - 1e-9).astype(int)
        noktalar = g.assign(s=s, k=k).groupby("k").agg(guven=("s", "mean"), dogruluk=("dogru_mu", "mean"),
                                                         n=("s", "size"))
        ax.plot(noktalar["guven"], noktalar["dogruluk"], marker=ISARETLER[i % len(ISARETLER)],
                markersize=8, markerfacecolor=GRI_TONLAR[(i + 1) % len(GRI_TONLAR)],
                markeredgecolor="black", color="black", linewidth=0.8,
                linestyle=["-", ":", "-."][i % 3],
                label=f"{model} / {yontem} (ECE {ece(g['guven_skoru'], g['dogru_mu'], kutu):.2f})")
        for _, r in noktalar.iterrows():
            ax.annotate(f"n={int(r['n'])}", (r["guven"], r["dogruluk"]), fontsize=6,
                        xytext=(4, -9), textcoords="offset points")
    ax.set_xlim(-0.03, 1.03)
    ax.set_ylim(-0.03, 1.08)
    ax.set_xlabel("Ortalama güven skoru")
    ax.set_ylabel("Gerçek doğruluk oranı")
    ax.set_title("Kalibrasyon (güvenilirlik) diyagramı")
    ax.legend(frameon=False, fontsize=7, loc="upper left")
    _eksen_sade(ax)
    ax.grid(axis="x", color="#dddddd", linewidth=0.6)
    fig.tight_layout()
    return fig


def sure_dagilimi_grafigi(df: pd.DataFrame) -> Figure | None:
    """Soru başına süre dağılımı (kutu grafiği), her model için ayrı panel."""
    veri = df.assign(sure_sn=pd.to_numeric(df["sure_sn"], errors="coerce")).dropna(subset=["sure_sn"])
    if veri.empty:
        return None
    modeller = sorted(veri["model"].unique())
    yontemler = _mevcut_yontemler(veri)
    fig, eksenler = plt.subplots(1, len(modeller), figsize=(4.2 * len(modeller) + 0.8, 4.6),
                                 sharey=True, squeeze=False)
    for ax, model in zip(eksenler[0], modeller):
        m = veri[veri["model"] == model]
        kutular = [m[m["yontem"] == y]["sure_sn"].to_numpy() for y in yontemler]
        ax.boxplot(kutular, widths=0.6, patch_artist=True,
                   boxprops={"facecolor": "#e0e0e0", "edgecolor": "black", "linewidth": 0.7},
                   medianprops={"color": "black", "linewidth": 1.4},
                   whiskerprops={"color": "black", "linewidth": 0.7},
                   capprops={"color": "black", "linewidth": 0.7},
                   flierprops={"marker": "o", "markersize": 3, "markerfacecolor": "white",
                               "markeredgecolor": "black"})
        ax.set_xticks(range(1, len(yontemler) + 1), yontemler, rotation=30, ha="right")
        ax.set_title(model, fontsize=10)
        _eksen_sade(ax)
    eksenler[0][0].set_ylabel("Süre (sn / soru)")
    fig.suptitle("Soru başına çözüm süresinin dağılımı")
    fig.tight_layout()
    return fig


def token_grafigi(ozet: pd.DataFrame) -> Figure:
    """Yöntem × model ortalama üretilen token (model çağrılarının toplamı)."""
    fig, ax = plt.subplots(figsize=(9, 4.8))
    _gruplu_cubuk(ax, ozet, "yontem", _mevcut_yontemler(ozet), "model", "ort_token",
                  seriler=sorted(ozet["model"].unique()))
    ax.set_ylabel("Ortalama token / soru")
    ax.set_title("Yönteme göre ortalama üretilen token")
    ax.legend(title="Model", frameon=False, ncols=3, loc="upper left")
    _eksen_sade(ax)
    fig.tight_layout()
    return fig


def grafikler(df: pd.DataFrame, tablolar: dict[str, pd.DataFrame]) -> dict[str, Figure]:
    """Tüm grafikleri {dosya_adı: Figure} olarak üretir; verisi olmayanlar atlanır."""
    adaylar = {
        "dogruluk_cubuk": dogruluk_grafigi(tablolar["ozet"]),
        "kirilim_tur": kirilim_grafigi(df, "tur", ["sozel", "fonksiyon", "denklem"],
                                       "Soru türüne göre doğruluk"),
        "kirilim_yazim": kirilim_grafigi(df, "yazim", ["standart", "gayriresmi"],
                                         "Yazım biçimine göre doğruluk"),
        "guven_dogruluk": guven_grafigi(tablolar["guven_gruplari"]),
        "kalibrasyon": kalibrasyon_grafigi(df),
        "sure_dogruluk": sure_dogruluk_grafigi(tablolar["ozet"]),
        "sure_dagilimi": sure_dagilimi_grafigi(df),
        "token": token_grafigi(tablolar["ozet"]),
    }
    return {ad: fig for ad, fig in adaylar.items() if fig is not None}


# ---------- Ana akış ----------

def tablolari_hesapla(df: pd.DataFrame) -> dict[str, pd.DataFrame]:
    return {
        "ozet": ozet_tablosu(df),
        "kirilim_tur": kirilim(df, "tur"),
        "kirilim_yazim": kirilim(df, "yazim"),
        "guven_gruplari": guven_gruplari(df),
        "ece": ece_tablosu(df),
    }


def analiz_et(sonuclar: Path, cikti: Path | None = None) -> dict[str, pd.DataFrame]:
    sonuclar = Path(sonuclar)
    cikti = Path(cikti) if cikti else sonuclar / "analiz"
    cikti.mkdir(parents=True, exist_ok=True)
    df = yukle(sonuclar)
    tablolar = tablolari_hesapla(df)
    for ad, tablo in tablolar.items():
        tablo.to_csv(cikti / f"{ad}.csv", index=False, encoding="utf-8-sig")  # Excel Türkçe karakter
    hatalar(df).to_csv(sonuclar / "hatalar.csv", index=False, encoding="utf-8-sig")
    for ad, fig in grafikler(df, tablolar).items():
        fig.savefig(cikti / f"{ad}.png", dpi=150)
        plt.close(fig)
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
