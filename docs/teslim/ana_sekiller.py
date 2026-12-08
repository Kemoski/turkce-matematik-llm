"""
Raporun ana deney (1162 soru, 6 model, 5 yöntem) grafikleri ve soru bazında sonuç tablosu.

    python docs/teslim/ana_sekiller.py [excel_yolu]

Grafikler docs/teslim/sekiller/ana_*.png olarak yazılır. Renkler sabit sırayla atanmıştır
(renk körlüğü denetiminden geçmiş varsayılan palet); renk modele/yönteme bağlıdır, sıraya değil.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

KOK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KOK))
from eval.analiz import wilson, yukle  # noqa: E402

CIKTI = Path(__file__).resolve().parent / "sekiller"
SONUC = KOK / "results" / "ana"

MODELLER = {  # düşünce zinciri doğruluğuna göre sıralı
    "gemma4:e4b": "Gemma 4 E4B",
    "qwen3.5:9b": "Qwen3.5 9B",
    "qwen3.5:4b": "Qwen3.5 4B",
    "qwen2.5-coder:7b": "Qwen2.5-Coder 7B",
    "phi4-mini:latest": "Phi-4-mini",
    "phi3.5:3.8b-mini-instruct-q4_K_M": "Phi-3.5-mini",
}
MODEL_RENK = dict(zip(MODELLER, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300"]))
YONTEMLER = {"zero_shot": "Doğrudan cevap", "cot": "Düşünce zinciri", "cot_sc": "Öz-tutarlılık",
             "pal": "Programla çözme", "pal_dogrulama": "PAL + doğrulama"}
YONTEM_RENK = dict(zip(YONTEMLER, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4"]))
KONULAR = {"sozel": "Sözel", "denklem": "Denklem", "fonksiyon": "Fonksiyon", "sayilar": "Sayılar"}
ZORLUK = {1: "Kolay", 2: "Orta", 3: "Zor"}
YUZEY, MUREKKEP, IKINCIL, IZGARA = "#fcfcfb", "#0b0b0b", "#52514e", "#e6e5e0"

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 9, "axes.edgecolor": IZGARA, "axes.labelcolor": IKINCIL,
    "xtick.color": IKINCIL, "ytick.color": IKINCIL, "axes.facecolor": YUZEY, "figure.facecolor": YUZEY,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "axes.grid.axis": "y",
    "grid.color": IZGARA, "grid.linewidth": 0.6, "axes.axisbelow": True, "legend.frameon": False,
})


def kaydet(fig, ad):
    CIKTI.mkdir(exist_ok=True)
    fig.savefig(CIKTI / ad, dpi=200, bbox_inches="tight")
    plt.close(fig)
    print("yazıldı:", CIKTI / ad)


def oran(df, model, yontem, maske=None):
    g = df[(df.model == model) & (df.yontem == yontem)]
    if maske is not None:
        g = g[maske(g)]
    return (g["dogru_mu"].mean() * 100 if len(g) else float("nan")), len(g)


def sekil_dogruluk(df):
    fig, ax = plt.subplots(figsize=(7.4, 3.6))
    gen = 0.16
    x = np.arange(len(MODELLER))
    for j, (y, ad) in enumerate(YONTEMLER.items()):
        deg, alt, ust = [], [], []
        for m in MODELLER:
            g = df[(df.model == m) & (df.yontem == y)]
            d, n = int(g.dogru_mu.sum()), len(g)
            a, u = wilson(d, n)
            p = d / n * 100
            deg.append(p); alt.append(p - a * 100); ust.append(u * 100 - p)
        ax.bar(x + (j - 2) * gen, deg, gen * 0.88, color=YONTEM_RENK[y], label=ad,
               yerr=[alt, ust], error_kw={"elinewidth": 0.6, "capsize": 1.5, "ecolor": IKINCIL})
    ax.set_xticks(x, list(MODELLER.values()), fontsize=8)
    ax.set_ylabel("Doğruluk (%)")
    ax.set_ylim(0, 100)
    ax.legend(ncol=5, loc="upper center", bbox_to_anchor=(0.5, 1.13), fontsize=7.5, handlelength=1.2)
    kaydet(fig, "ana_dogruluk.png")


def sekil_zorluk(df):
    fig, ax = plt.subplots(figsize=(6.6, 3.6))
    for m, ad in MODELLER.items():
        y = [oran(df, m, "cot", lambda g, z=z: g.zorluk == z)[0] for z in ZORLUK]
        ax.plot(list(ZORLUK.values()), y, color=MODEL_RENK[m], lw=2, marker="o", ms=5)
        ax.annotate(f"{ad} ({y[-1]:.0f})", (2, y[-1]), xytext=(8, 0), textcoords="offset points",
                    va="center", fontsize=7.5, color=MUREKKEP)
    ax.set_ylabel("Düşünce zinciri doğruluğu (%)")
    ax.set_ylim(0, 100)
    ax.set_xlim(-0.2, 3.0)
    kaydet(fig, "ana_zorluk.png")


def sekil_konu(df):
    tablo = np.array([[oran(df, m, "cot", lambda g, k=k: g.tur == k)[0] for k in KONULAR] for m in MODELLER])
    fig, ax = plt.subplots(figsize=(5.6, 3.4))
    cmap = matplotlib.colors.LinearSegmentedColormap.from_list("mavi", ["#eef4fc", "#86b6ef", "#2a78d6", "#0d366b"])
    ax.imshow(tablo, cmap=cmap, vmin=0, vmax=100, aspect="auto")
    ax.grid(False)
    for i in range(tablo.shape[0]):
        for j in range(tablo.shape[1]):
            ax.text(j, i, f"{tablo[i, j]:.0f}", ha="center", va="center", fontsize=9,
                    color="white" if tablo[i, j] >= 55 else MUREKKEP)
    ax.set_xticks(range(len(KONULAR)), list(KONULAR.values()))
    ax.set_yticks(range(len(MODELLER)), list(MODELLER.values()))
    ax.tick_params(length=0)
    for s in ax.spines.values():
        s.set_visible(False)
    kaydet(fig, "ana_konu.png")


def sekil_guven(df):
    seviyeler = {"yuksek": ("Yüksek güven", "#0d366b"), "orta": ("Orta güven", "#2a78d6"), "dusuk": ("Düşük güven", "#9ec5f4")}
    fig, ax = plt.subplots(figsize=(7.4, 3.6))
    gen = 0.26
    x = np.arange(len(MODELLER))
    for j, (sev, (ad, renk)) in enumerate(seviyeler.items()):
        vals, ns = [], []
        for m in MODELLER:
            p, n = oran(df, m, "pal_dogrulama", lambda g, s=sev: g.guven == s)
            vals.append(p if n else 0); ns.append(n)
        cubuk = ax.bar(x + (j - 1) * gen, vals, gen * 0.9, color=renk, label=ad)
        for c, n in zip(cubuk, ns):
            ax.text(c.get_x() + c.get_width() / 2, c.get_height() + 1.5, f"{n}", ha="center", fontsize=6.5, color=IKINCIL)
    ax.set_xticks(x, list(MODELLER.values()), fontsize=8)
    ax.set_ylabel("Doğruluk (%)")
    ax.set_ylim(0, 108)
    ax.legend(ncol=3, loc="upper center", bbox_to_anchor=(0.5, 1.12), fontsize=8)
    kaydet(fig, "ana_guven.png")


def sekil_pal_fark(df):
    fark = [oran(df, m, "pal")[0] - oran(df, m, "cot")[0] for m in MODELLER]
    fig, ax = plt.subplots(figsize=(6.6, 3.0))
    renk = ["#2a78d6" if f >= 0 else "#eb6834" for f in fark]
    cubuk = ax.bar(list(MODELLER.values()), fark, 0.55, color=renk)
    for c, f in zip(cubuk, fark):
        ax.text(c.get_x() + c.get_width() / 2, f + (0.6 if f >= 0 else -0.6), f"{f:+.1f}", ha="center",
                va="bottom" if f >= 0 else "top", fontsize=8, color=MUREKKEP)
    ax.axhline(0, color=IKINCIL, lw=0.8)
    ax.tick_params(axis="x", labelsize=8)
    ax.set_ylabel("PAL − düşünce zinciri (puan)")
    ax.set_ylim(min(fark) - 4, max(fark) + 4)
    kaydet(fig, "ana_pal_fark.png")


def sekil_kac_model(df):
    c = df[df.yontem == "cot"].groupby("id")["dogru_mu"].sum().astype(int)
    say = c.value_counts().reindex(range(len(MODELLER) + 1), fill_value=0)
    fig, ax = plt.subplots(figsize=(6.0, 3.0))
    cubuk = ax.bar(say.index, say.values, 0.65, color="#2a78d6")
    for cb, v in zip(cubuk, say.values):
        ax.text(cb.get_x() + cb.get_width() / 2, v + 6, str(v), ha="center", fontsize=8, color=MUREKKEP)
    ax.set_xticks(say.index)
    ax.set_xlabel("Soruyu doğru çözen model sayısı (düşünce zinciri, 6 model)")
    ax.set_ylabel("Soru sayısı")
    ax.set_ylim(0, say.max() * 1.15)
    kaydet(fig, "ana_kac_model.png")
    return say


DILLER = {"tr": ("Türkçe", "#2a78d6"), "en": ("İngilizce", "#eb6834"), "ar": ("Arapça", "#1baf7a"), "zh": ("Çince", "#4a3aa7")}


def dil_verisi():
    """Dil → düşünce zinciri kayıtları (results/ana, ana_en, ana_ar, ana_zh; deneyi olmayan dil atlanır)."""
    v = {}
    for dil in DILLER:
        yol = KOK / "results" / ("ana" if dil == "tr" else f"ana_{dil}")
        if yol.exists():
            d = yukle(yol)
            v[dil] = d[(d.yontem == "cot") & d.model.isin(MODELLER)]
    return v


def sekil_dil(v):
    """Her model için dört dilde düşünce zinciri doğruluğu; deneyi yapılmamış dil boş bırakılır."""
    fig, ax = plt.subplots(figsize=(7.8, 3.6))
    gen = 0.21
    orta = (len(DILLER) - 1) / 2
    x = np.arange(len(MODELLER))
    for j, (dil, (ad, renk)) in enumerate(DILLER.items()):
        if dil not in v:
            continue
        for i, m in enumerate(MODELLER):
            g = v[dil][v[dil].model == m]
            if not len(g):
                ax.text(x[i] + (j - orta) * gen, 2, "—", ha="center", fontsize=8, color=IKINCIL)
                continue
            p = g.dogru_mu.mean() * 100
            a, u = wilson(int(g.dogru_mu.sum()), len(g))
            ax.bar(x[i] + (j - orta) * gen, p, gen * 0.9, color=renk, label=ad if i == 0 else None,
                   yerr=[[p - a * 100], [u * 100 - p]], error_kw={"elinewidth": 0.6, "capsize": 1.5, "ecolor": IKINCIL})
            ax.text(x[i] + (j - orta) * gen, p + 2.5, f"{p:.0f}", ha="center", fontsize=6, color=MUREKKEP)
    ax.set_xticks(x, list(MODELLER.values()), fontsize=8)
    ax.set_ylabel("Düşünce zinciri doğruluğu (%)")
    ax.set_ylim(0, 108)
    ax.legend(ncol=4, loc="upper center", bbox_to_anchor=(0.5, 1.12), fontsize=8)
    kaydet(fig, "ana_dil.png")


def sekil_dil_konu(v):
    """Konuya göre doğruluk farkı (hedef dil − Türkçe, puan), aynı sorular; diller yan yana, model adları yalnızca ilk panelde."""
    paneller = [d for d in ("en", "ar", "zh") if d in v]
    fig, eksenler = plt.subplots(1, len(paneller), figsize=(2.7 * len(paneller) + 1.0, 3.1), squeeze=False, sharey=True)
    cmap = matplotlib.colors.LinearSegmentedColormap.from_list("fark", ["#c0392b", "#f6d5cf", "#fcfcfb", "#cfe1f7", "#0d366b"])
    for ax, dil in zip(eksenler[0], paneller):
        modeller = list(MODELLER)
        tablo = np.full((len(modeller), len(KONULAR)), np.nan)
        for i, m in enumerate(modeller):
            for j, k in enumerate(KONULAR):
                tr = v["tr"][(v["tr"].model == m) & (v["tr"].tur == k)].set_index("id").dogru_mu
                hd = v[dil][(v[dil].model == m) & (v[dil].tur == k)].set_index("id").dogru_mu
                ortak = tr.index.intersection(hd.index)
                tablo[i, j] = (hd[ortak].mean() - tr[ortak].mean()) * 100
        ax.imshow(tablo, cmap=cmap, vmin=-60, vmax=60, aspect="auto")
        ax.grid(False)
        for i in range(tablo.shape[0]):
            for j in range(tablo.shape[1]):
                ax.text(j, i, f"{tablo[i, j]:+.0f}", ha="center", va="center", fontsize=8.5,
                        color="white" if abs(tablo[i, j]) >= 38 else MUREKKEP)
        ax.set_xticks(range(len(KONULAR)), list(KONULAR.values()), fontsize=7.5)
        ax.set_yticks(range(len(modeller)), [MODELLER[m] for m in modeller], fontsize=8)
        ax.set_title(f"{DILLER[dil][0]} − Türkçe", fontsize=9, color=MUREKKEP)
        ax.tick_params(length=0)
        for s in ax.spines.values():
            s.set_visible(False)
    fig.tight_layout()
    kaydet(fig, "ana_dil_konu.png")


def soru_tablosu(df, yol: Path):
    """Her soru için her modelin (ve yöntemin) doğru/yanlış sonucu: okunaklı Excel."""
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    set_sirasi = [__import__("json").loads(s) for s in open(KOK / "data" / "ana_set.jsonl", encoding="utf-8")]
    sorular = pd.DataFrame([{"No": i + 1, "Soru ID": s["id"], "Konu": KONULAR[s["tur"]], "Zorluk": ZORLUK[s["zorluk"]],
                             "Doğru cevap": s["dogru_cevap"], "Soru": s["soru"]} for i, s in enumerate(set_sirasi)])
    sonuc = df.set_index(["id", "model", "yontem"])["dogru_mu"]
    yesil, kirmizi = PatternFill("solid", fgColor="C6EFCE"), PatternFill("solid", fgColor="FFC7CE")

    def sayfa(yazici, ad, sutunlar, aciklama):
        t = sorular.copy()
        for baslik, (m, y) in sutunlar.items():
            t[baslik] = [("✓" if sonuc[(i, m, y)] else "✗") if (i, m, y) in sonuc.index else "—" for i in t["Soru ID"]]
        isaret = list(sutunlar)
        t["Doğru sayısı"] = t[isaret].apply(lambda r: (r == "✓").sum(), axis=1)
        t.to_excel(yazici, sheet_name=ad, index=False, startrow=1)
        ws = yazici.sheets[ad]
        ws.cell(1, 1, aciklama).font = Font(italic=True)
        ilk = len(sorular.columns) + 1
        for r in range(3, len(t) + 3):
            for c in range(ilk, ilk + len(isaret)):
                h = ws.cell(r, c)
                h.alignment = Alignment(horizontal="center")
                h.fill = yesil if h.value == "✓" else kirmizi if h.value == "✗" else PatternFill()
        for c, gen in zip(range(1, ilk), [6, 30, 10, 8, 11, 60]):
            ws.column_dimensions[get_column_letter(c)].width = gen
        for c in range(ilk, ilk + len(isaret) + 1):
            ws.column_dimensions[get_column_letter(c)].width = 14
            ws.cell(2, c).alignment = Alignment(wrap_text=True, horizontal="center")
        ws.row_dimensions[2].height = 30
        ws.freeze_panes = ws.cell(3, ilk)
        ws.auto_filter.ref = f"A2:{get_column_letter(ilk + len(isaret))}{len(t) + 2}"

    with pd.ExcelWriter(yol, engine="openpyxl") as yazici:
        sayfa(yazici, "Düşünce zinciri", {ad: (m, "cot") for m, ad in MODELLER.items()},
              "Her sorunun 6 model tarafından düşünce zinciri (cot) yöntemiyle çözülüp çözülemediği. ✓ doğru, ✗ yanlış.")
        for y, yad in YONTEMLER.items():
            if y == "cot":
                continue
            sayfa(yazici, yad[:31], {ad: (m, y) for m, ad in MODELLER.items()},
                  f"{yad} ({y}) yöntemi. ✓ doğru, ✗ yanlış, — bu yöntem o soruda çalıştırılmadı "
                  "(öz-tutarlılık her konu-zorluk hücresinden 50 soruda çalıştırıldı).")
        tum = {f"{ad}\n{y}": (m, y) for m, ad in MODELLER.items() for y in YONTEMLER}
        sayfa(yazici, "Tüm model ve yöntemler", tum, "6 model × 5 yöntem, ✓ doğru, ✗ yanlış, — çalıştırılmadı.")
    print("yazıldı:", yol)


def main():
    df = yukle(SONUC)
    df = df[df.model.isin(MODELLER)]
    sekil_dogruluk(df)
    sekil_zorluk(df)
    sekil_konu(df)
    sekil_guven(df)
    sekil_pal_fark(df)
    print("kaç model çözdü:", sekil_kac_model(df).to_dict())
    v = dil_verisi()
    sekil_dil(v)
    sekil_dil_konu(v)
    if len(sys.argv) > 1:
        soru_tablosu(df, Path(sys.argv[1]))


if __name__ == "__main__":
    main()
