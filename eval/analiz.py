"""
Deney sonuçlarının analizi (CLAUDE.md §8.5).

    python -m eval.analiz --sonuclar results/

Üretilenler (varsayılan results/analiz/):
  ozet.csv            model × yöntem: n, doğruluk, %95 Wilson aralığı, süre, token, PAL kod hata oranı
  kirilim_tur.csv     doğruluk, soru türüne göre (sözel / denklem / fonksiyon / sayılar)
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
Sonuçlarda zorluk alanı varsa (v2 seti) ek olarak:
  kirilim_zorluk.csv, kirilim_alt_tur.csv
  model_ozeti.csv     model × yöntem × zorluk: soru sayısı, doğru, doğruluk, toplam/ortalama süre
  mcnemar.csv         model çiftleri arası anlamlılık testi (yöntem ve zorluk bazında)
  soru_matrisi.csv    her soru × her model/yöntem: doğru (1/0), cevap, süre (Excel'de açılır)
  zorluk_egrisi.png, kirilim_alt_tur.png, soru_haritasi.png
Birden fazla soru türü ve zorluk varsa (ana set: 4 konu × Kolay/Orta/Zor):
  konu_zorluk.csv     model × yöntem × konu × zorluk: n, doğruluk, %95 Wilson aralığı
  konu_zorluk.png     satırlar yöntem, sütunlar konu; x = zorluk, her model bir çizgi
karsilastirma.xlsx    Excel: özet, zorluğa göre karşılaştırma, soru bazında ✓/✗ matrisi (eval/excel_rapor.py)
Sonuçlarda tuzak (çözülemez) sorular varsa doğruluk tablolarına katılmaz; ayrıca:
  tanimsiz_tespiti.csv  tuzak yakalama oranı (türe göre) ve normal sorularda yanlış alarm oranı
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
from cozucu.cevap import esit_mi
from cozucu.veri import jsonl_oku

YONTEM_SIRASI = ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]
GUVEN_SIRASI = ["yuksek", "orta", "dusuk"]
PAL_YONTEMLERI = ["pal", "pal_dogrulama"]
TUR_SIRASI = ["sozel", "denklem", "fonksiyon", "sayilar"]
EKSEN_ETIKETLERI = {"sozel": "Sözel", "fonksiyon": "Fonksiyon", "denklem": "Denklem", "sayilar": "Sayılar",
                    "standart": "Standart", "gayriresmi": "Gayriresmî", "deger": "Değer",
                    "ters": "Ters fonk.", "bileske": "Bileşke", "bileske_denklem": "Bileşke denk."}
# Rapor renksiz basılacağı için seriler gri ton + desen + işaretle ayrılır.
GRI_TONLAR = ["#f2f2f2", "#bdbdbd", "#7a7a7a", "#404040", "#ffffff"]
DESENLER = ["", "//", "..", "xx", "\\\\", "--"]  # GRI_TONLAR ile farklı uzunluk: 30 seriye kadar benzersiz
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
    for alan in ("guven", "guven_skoru", "kod_hatasi", "kod", "tur", "yazim", "token", "sure_sn",
                 "alt_tur", "derece", "zorluk", "zorluk_etiket", "tahmin", "dogru_cevap", "tanimsiz", "soru"):
        if alan not in df:
            df[alan] = None
    df["tanimsiz"] = df["tanimsiz"].astype(object).where(df["tanimsiz"].notna(), False).astype(bool)  # eski (v1) kayıtlarda alan yok
    df = pilot_zorlugunu_tamamla(df)
    df["dogru_mu"] = df["dogru_mu"].astype(object).where(df["dogru_mu"].notna(), False).astype(bool)
    df = ayrac_duzelt(df)
    return df.drop_duplicates(["id", "model", "yontem"], keep="last").reset_index(drop=True)


def ayrac_duzelt(df: pd.DataFrame) -> pd.DataFrame:
    """Bu kurallar eklenmeden önceki kayıtlar için: "2,625" ondalık okunduğunda ya da yüzde cevaplı
    soruda 0.7 = %70 okunduğunda doğruysa doğru say (bkz. eval.calistir.notlandir)."""
    from eval.calistir import notlandir
    if "ham_cikti" not in df:
        return df
    for i in df.index[~df["dogru_mu"] & df["tahmin"].notna() & df["dogru_cevap"].notna()]:
        tahmin, ayrac = notlandir(df.at[i, "tahmin"], df.at[i, "dogru_cevap"], df.at[i, "ham_cikti"], df.at[i, "id"])
        if ayrac:
            df.at[i, "tahmin"], df.at[i, "dogru_mu"] = tahmin, True
    return df


def pilot_zorlugunu_tamamla(df: pd.DataFrame) -> pd.DataFrame:
    """
    Pilot deney kayıtlarında zorluk alanı yoktur; v2 için tanımlanan aynı kural (data/zorluk.py)
    pilot sorulara geriye dönük uygulanır. Böylece pilot sonuçları da zorluğa göre incelenebilir.
    """
    eksik = df["zorluk"].isna() & df["id"].astype(str).str.match(r"^(gsm|fonk|denk)_\d+$")
    if not eksik.any():
        return df
    from data.zorluk import pilot_soru_bilgisi
    bilgi = pilot_soru_bilgisi()
    df = df.copy()
    for alan in ("alt_tur", "derece", "adim", "zorluk"):
        if alan not in df:
            df[alan] = None
        df[alan] = df[alan].astype(object)
        df.loc[eksik, alan] = df.loc[eksik, "id"].map(lambda i: bilgi.get(i, {}).get(alan))
    return df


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
        # Ollama'nın "token repeat limit" ile kestiği (model döngüye girdi) çağrılar: cevapsız, yanlış sayılır
        dongu = int(g["hata"].fillna("").astype(str).str.contains("token repeat").sum()) if "hata" in g else 0
        satirlar.append({
            "model": model, "yontem": yontem, "n": n, "dogru": dogru,
            "dogruluk": round(dogru / n * 100, 1),
            "ga_alt": round(alt * 100, 1), "ga_ust": round(ust * 100, 1),
            "ort_sure_sn": round(pd.to_numeric(g["sure_sn"], errors="coerce").mean(), 2),
            "ort_token": round(pd.to_numeric(g["token"], errors="coerce").mean(), 1),
            "kod_hata_orani": round(kod_hata, 1),
            "dongu": dongu, "dongu_orani": round(dongu / n * 100, 1),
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


def supheli_etiketler(df: pd.DataFrame, esik: float = 0.4) -> pd.DataFrame:
    """
    Veri kalitesi taraması: model/yöntem cevaplarının en büyük grubu (≥ esik pay) aynı değerde
    birleşip veri setindeki doğru cevapla çelişiyorsa soru şüphelidir. Otomatik bir hüküm değildir;
    listelenen sorular elle incelenmelidir (etiket hatası, çeviri hatası veya ortak model yanılgısı).
    """
    satirlar = []
    for soru_id, g in df.groupby("id"):
        cevaplar = [float(t) for t in g["tahmin"] if t is not None and pd.notna(t)]
        etiket = g["dogru_cevap"].iloc[0]
        if not cevaplar or etiket is None or pd.isna(etiket):
            continue
        gruplar: list[list] = []
        for c in cevaplar:
            for grup in gruplar:
                if esit_mi(c, grup[0]):
                    grup[1] += 1
                    break
            else:
                gruplar.append([c, 1])
        deger, oy = max(gruplar, key=lambda gr: gr[1])
        pay = oy / len(g)
        if pay >= esik and not esit_mi(deger, etiket):
            satirlar.append({"id": soru_id, "etiket": etiket, "ortak_cevap": deger, "oy": oy,
                             "toplam": len(g), "pay": round(pay, 2),
                             "etiketi_bulan": int(g["dogru_mu"].sum()), "soru": g["soru"].iloc[0]})
    return pd.DataFrame(satirlar, columns=["id", "etiket", "ortak_cevap", "oy", "toplam", "pay",
                                           "etiketi_bulan", "soru"])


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
    ax.legend(title="Model", frameon=False, ncols=3, loc="upper center", bbox_to_anchor=(0.5, -0.1))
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
    ax.legend(frameon=False, fontsize=8, ncols=3, loc="upper center", bbox_to_anchor=(0.5, -0.1))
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
    ax.legend(title="Model", frameon=False, ncols=3, loc="upper center", bbox_to_anchor=(0.5, -0.1))
    _eksen_sade(ax)
    fig.tight_layout()
    return fig


# ---------- Zorluk analizi (v2 setinde zorluk alanı varsa) ----------

def zorluk_var_mi(df: pd.DataFrame) -> bool:
    return df["zorluk"].notna().any()


def zorluk_etiketleri(df: pd.DataFrame) -> dict[int, str]:
    """Kayıtlarda zorluk_etiket varsa (ana set: 1 = Kolay, 2 = Orta, 3 = Zor) sayı → ad eşlemesi."""
    if "zorluk_etiket" not in df:
        return {}
    v = df.dropna(subset=["zorluk", "zorluk_etiket"]).drop_duplicates("zorluk")
    return {int(z): str(e) for z, e in zip(v["zorluk"], v["zorluk_etiket"])}


def zorluk_adi(z, etiketler: dict[int, str]) -> str:
    return etiketler.get(int(z), f"Zorluk {int(z)}")


def konu_zorluk(df: pd.DataFrame) -> pd.DataFrame:
    """Model × yöntem × konu × zorluk: hangi model hangi konuda ve hangi zorlukta takılıyor."""
    v = df.dropna(subset=["zorluk", "tur"])
    satirlar = []
    for (model, yontem, tur, zorluk), g in v.groupby(["model", "yontem", "tur", "zorluk"]):
        n, dogru = len(g), int(g["dogru_mu"].sum())
        alt, ust = wilson(dogru, n)
        satirlar.append({"model": model, "yontem": yontem, "tur": tur, "zorluk": int(zorluk), "n": n,
                         "dogru": dogru, "dogruluk": round(dogru / n * 100, 1),
                         "ga_alt": round(alt * 100, 1), "ga_ust": round(ust * 100, 1)})
    tablo = pd.DataFrame(satirlar)
    if tablo.empty:
        return tablo
    tablo["_t"] = tablo["tur"].map({t: i for i, t in enumerate(TUR_SIRASI)}).fillna(99)
    tablo = _sirala(tablo.sort_values(["_t", "zorluk"], kind="stable")).drop(columns="_t")
    return tablo.reset_index(drop=True)


def model_ozeti(df: pd.DataFrame) -> pd.DataFrame:
    """Model × yöntem × zorluk: kaç soru, kaçı doğru, toplam ve ortalama süre."""
    v = df.dropna(subset=["zorluk"]).assign(sure_sn=lambda d: pd.to_numeric(d["sure_sn"], errors="coerce"))
    etiketler = zorluk_etiketleri(df)
    satirlar = []
    for (model, yontem, zorluk), g in v.groupby(["model", "yontem", "zorluk"]):
        n, dogru = len(g), int(g["dogru_mu"].sum())
        alt, ust = wilson(dogru, n)
        satirlar.append({"model": model, "yontem": yontem, "zorluk": int(zorluk),
                         "zorluk_etiket": etiketler.get(int(zorluk)), "n": n, "dogru": dogru,
                         "dogruluk": round(dogru / n * 100, 1), "ga_alt": round(alt * 100, 1),
                         "ga_ust": round(ust * 100, 1), "toplam_sure_dk": round(g["sure_sn"].sum() / 60, 1),
                         "ort_sure_sn": round(g["sure_sn"].mean(), 2)})
    return _sirala(pd.DataFrame(satirlar)).reset_index(drop=True)


def soru_matrisi(df: pd.DataFrame) -> pd.DataFrame:
    """Her satır bir soru; her model/yöntem için doğru (1/0), cevap ve süre sütunları."""
    bilgi = (df.sort_values("id").drop_duplicates("id")
             .set_index("id")[["tur", "alt_tur", "derece", "zorluk", "zorluk_etiket", "yazim", "dogru_cevap", "soru"]])
    parcalar = [bilgi]
    for (model, yontem), g in _sirala(df).groupby(["model", "yontem"], sort=False):
        g = g.set_index("id")
        parcalar.append(pd.DataFrame({
            f"{model} / {yontem} doğru": g["dogru_mu"].astype(int),
            f"{model} / {yontem} cevap": g["tahmin"],
            f"{model} / {yontem} süre": pd.to_numeric(g["sure_sn"], errors="coerce"),
        }))
    matris = pd.concat(parcalar, axis=1).reset_index()
    dogru_sutunlari = [c for c in matris.columns if c.endswith(" doğru")]
    matris["çözen_sayısı"] = matris[dogru_sutunlari].sum(axis=1)
    return matris.sort_values(["zorluk", "tur", "id"], na_position="last").reset_index(drop=True)


def mcnemar_p(a_dogru: pd.Series, b_dogru: pd.Series) -> tuple[int, int, float]:
    """
    Kesin (binom) McNemar testi. Aynı sorularda iki sistemi karşılaştırır; yalnızca birinin
    doğru bildiği sorular bilgi taşır. Dönüş: (yalnız A doğru, yalnız B doğru, iki yönlü p).
    """
    b = int((a_dogru & ~b_dogru).sum())
    c = int((~a_dogru & b_dogru).sum())
    n = b + c
    if n == 0:
        return b, c, 1.0
    kuyruk = sum(math.comb(n, k) for k in range(min(b, c) + 1)) / 2 ** n
    return b, c, min(1.0, 2 * kuyruk)


def mcnemar_tablosu(df: pd.DataFrame) -> pd.DataFrame:
    """Her yöntem ve zorluk seviyesi (ve tümü) için model çiftlerinin karşılaştırması."""
    satirlar = []
    zorluklar = [None] + sorted(int(z) for z in df["zorluk"].dropna().unique())
    for yontem, gy in df.groupby("yontem"):
        modeller = sorted(gy["model"].unique())
        for i, a in enumerate(modeller):
            for bm in modeller[i + 1:]:
                for z in zorluklar:
                    g = gy if z is None else gy[gy["zorluk"] == z]
                    ta = g[g["model"] == a].set_index("id")["dogru_mu"]
                    tb = g[g["model"] == bm].set_index("id")["dogru_mu"]
                    ortak = ta.index.intersection(tb.index)
                    if ortak.empty:
                        continue
                    yalniz_a, yalniz_b, p = mcnemar_p(ta[ortak], tb[ortak])
                    satirlar.append({"yontem": yontem, "zorluk": "tümü" if z is None else z,
                                     "model_a": a, "model_b": bm, "n": len(ortak),
                                     "dogruluk_a": round(ta[ortak].mean() * 100, 1),
                                     "dogruluk_b": round(tb[ortak].mean() * 100, 1),
                                     "yalniz_a_dogru": yalniz_a, "yalniz_b_dogru": yalniz_b,
                                     "p": round(p, 4), "anlamli_0.05": p < 0.05})
    return pd.DataFrame(satirlar)


def zorluk_egrisi_grafigi(ozet_z: pd.DataFrame, etiketler: dict[int, str] | None = None) -> Figure | None:
    """Her yöntem ayrı panel: x = zorluk (1–5 ya da Kolay/Orta/Zor), y = doğruluk; her model bir çizgi."""
    etiketler = etiketler or {}
    if ozet_z.empty:
        return None
    yontemler = _mevcut_yontemler(ozet_z)
    fig, eksenler = plt.subplots(1, len(yontemler), figsize=(4.3 * len(yontemler), 4.6),
                                 sharey=True, squeeze=False)
    for ax, yontem in zip(eksenler[0], yontemler):
        for i, (model, g) in enumerate(ozet_z[ozet_z["yontem"] == yontem].groupby("model")):
            g = g.sort_values("zorluk")
            kayma = (i - 1) * 0.06  # çakışan hata çubukları ayrılsın
            d = g["dogruluk"].to_numpy(dtype=float)
            ax.errorbar(g["zorluk"].to_numpy(dtype=float) + kayma, d,
                        yerr=[d - g["ga_alt"].to_numpy(dtype=float), g["ga_ust"].to_numpy(dtype=float) - d],
                        marker=ISARETLER[i % len(ISARETLER)], markersize=7, capsize=3, linewidth=1.2,
                        linestyle=["-", "--", ":", "-."][i % 4], color="black",
                        markerfacecolor=GRI_TONLAR[(i + 1) % len(GRI_TONLAR)], markeredgecolor="black",
                        elinewidth=0.7, label=model)
        ax.set_title(yontem, fontsize=10)
        seviyeler = sorted(int(z) for z in ozet_z["zorluk"].unique())
        ax.set_xticks(seviyeler, [etiketler.get(z, str(z)) for z in seviyeler])
        ax.set_xlabel("Zorluk")
        ax.set_ylim(0, 105)
        _eksen_sade(ax)
    eksenler[0][0].set_ylabel("Doğruluk (%)")
    tutamaclar, etiketler = eksenler[0][0].get_legend_handles_labels()
    fig.suptitle("Zorluk seviyesine göre doğruluk (hata çubuğu: %95 Wilson aralığı)")
    fig.tight_layout()
    # açıklama kutusu veri noktalarıyla çakışmasın diye panellerin altında
    fig.legend(tutamaclar, etiketler, title="Model", frameon=False, ncols=max(len(etiketler), 1),
               loc="upper center", bbox_to_anchor=(0.5, 0.0))
    return fig


def konu_zorluk_grafigi(tablo: pd.DataFrame | None, etiketler: dict[int, str] | None = None) -> Figure | None:
    """
    Satırlar yöntemler, sütunlar konular; x = zorluk, y = doğruluk, her model bir çizgi.
    Ana setin temel sorusu: hangi model hangi konuda ve hangi zorlukta takılıyor?
    """
    if tablo is None or tablo.empty or tablo["tur"].nunique() < 2:
        return None
    etiketler = etiketler or {}
    turler = [t for t in TUR_SIRASI if t in set(tablo["tur"])] + sorted(set(tablo["tur"]) - set(TUR_SIRASI))
    yontemler = _mevcut_yontemler(tablo)
    seviyeler = sorted(int(z) for z in tablo["zorluk"].unique())
    fig, eksenler = plt.subplots(len(yontemler), len(turler),
                                 figsize=(3.2 * len(turler), 2.7 * len(yontemler) + 0.8),
                                 sharex=True, sharey=True, squeeze=False)
    for r, yontem in enumerate(yontemler):
        for c, tur in enumerate(turler):
            ax = eksenler[r][c]
            alt = tablo[(tablo["yontem"] == yontem) & (tablo["tur"] == tur)]
            for i, (model, g) in enumerate(alt.groupby("model")):
                g = g.sort_values("zorluk")
                ax.plot(g["zorluk"], g["dogruluk"], marker=ISARETLER[i % len(ISARETLER)], color="black",
                        linestyle=["-", "--", ":", "-."][i % 4],
                        markerfacecolor=GRI_TONLAR[(i + 1) % len(GRI_TONLAR)],
                        markeredgecolor="black", linewidth=1.1, label=model)
            ax.set_ylim(0, 105)
            ax.set_xticks(seviyeler, [etiketler.get(z, str(z)) for z in seviyeler])
            if r == 0:
                ax.set_title(EKSEN_ETIKETLERI.get(tur, tur), fontsize=10)
            if c == 0:
                ax.set_ylabel(f"{yontem}" + chr(10) + "Doğruluk (%)", fontsize=9)
            _eksen_sade(ax)
    tutamaclar, adlar = [], []
    for ax in eksenler.flat:
        for h, a in zip(*ax.get_legend_handles_labels()):
            if a not in adlar:
                tutamaclar.append(h)
                adlar.append(a)
    fig.suptitle("Konu ve zorluğa göre doğruluk")
    fig.tight_layout()
    fig.legend(tutamaclar, adlar, title="Model", frameon=False, ncols=max(len(adlar), 1),
               loc="upper center", bbox_to_anchor=(0.5, 0.0))
    return fig


def soru_haritasi_grafigi(matris: pd.DataFrame, etiketler: dict[int, str] | None = None) -> Figure | None:
    """Satırlar sorular (zorluğa göre sıralı), sütunlar model/yöntem; siyah = doğru, beyaz = yanlış."""
    sutunlar = [c for c in matris.columns if c.endswith(" doğru")]
    if not sutunlar or matris.empty:
        return None
    veri = matris[sutunlar].fillna(0).to_numpy(dtype=float)
    yukseklik = min(14, 2.5 + len(matris) * 0.035)
    fig, ax = plt.subplots(figsize=(1.2 + 0.55 * len(sutunlar), yukseklik))
    ax.imshow(veri, aspect="auto", cmap="gray_r", vmin=0, vmax=1, interpolation="nearest")
    ax.set_xticks(range(len(sutunlar)), [c[:-len(" doğru")] for c in sutunlar], rotation=60,
                  ha="right", fontsize=7)
    # Zorluk grupları arasına çizgi ve sol tarafa grup etiketi
    zorluk = matris["zorluk"].fillna(0).to_numpy()
    sinirlar = [i for i in range(1, len(zorluk)) if zorluk[i] != zorluk[i - 1]]
    for s in sinirlar:  # gri: hem siyah hem beyaz hücre üstünde görünür
        ax.axhline(s - 0.5, color="#888888", linewidth=2.5)
    for j in range(1, len(sutunlar)):
        ax.axvline(j - 0.5, color="#888888", linewidth=0.6)
    baslar = [0] + sinirlar
    bitisler = sinirlar + [len(zorluk)]
    ax.set_yticks([(b + e - 1) / 2 for b, e in zip(baslar, bitisler)],
                  [f"{zorluk_adi(zorluk[b], etiketler or {})}\n(n={e - b})" if zorluk[b] else f"—\n(n={e - b})"
                   for b, e in zip(baslar, bitisler)], fontsize=8)
    ax.set_title("Soru bazında sonuçlar (siyah = doğru, beyaz = yanlış)", fontsize=10)
    fig.tight_layout()
    return fig



def grafikler(df: pd.DataFrame, tablolar: dict[str, pd.DataFrame]) -> dict[str, Figure]:
    """Tüm grafikleri {dosya_adı: Figure} olarak üretir; verisi olmayanlar atlanır."""
    adaylar = {
        "dogruluk_cubuk": dogruluk_grafigi(tablolar["ozet"]),
        "kirilim_tur": kirilim_grafigi(df, "tur", TUR_SIRASI,
                                       "Soru türüne göre doğruluk"),
        "kirilim_yazim": kirilim_grafigi(df, "yazim", ["standart", "gayriresmi"],
                                         "Yazım biçimine göre doğruluk"),
        "guven_dogruluk": guven_grafigi(tablolar["guven_gruplari"]),
        "kalibrasyon": kalibrasyon_grafigi(df),
        "sure_dogruluk": sure_dogruluk_grafigi(tablolar["ozet"]),
        "sure_dagilimi": sure_dagilimi_grafigi(df),
        "token": token_grafigi(tablolar["ozet"]),
    }
    if "model_ozeti" in tablolar:  # zorluk bilgisi olan (v2 / ana set) sonuçlar
        etiketler = zorluk_etiketleri(df)
        adaylar["zorluk_egrisi"] = zorluk_egrisi_grafigi(tablolar["model_ozeti"], etiketler)
        adaylar["konu_zorluk"] = konu_zorluk_grafigi(tablolar.get("konu_zorluk"), etiketler)
        adaylar["kirilim_alt_tur"] = kirilim_grafigi(
            df, "alt_tur", ["sozel", "deger", "denklem", "ters", "bileske", "bileske_denklem"],
            "Soru tipine göre doğruluk")
        adaylar["soru_haritasi"] = soru_haritasi_grafigi(tablolar["soru_matrisi"], etiketler)
    return {ad: fig for ad, fig in adaylar.items() if fig is not None}


# ---------- Ana akış ----------

def normal_sorular(df: pd.DataFrame) -> pd.DataFrame:
    """Tuzak (çözülemez) sorular doğruluk tablolarına karışmaz; ayrı raporlanır."""
    return df[df["tur"] != "tuzak"]


def tanimsiz_tespiti(df: pd.DataFrame) -> pd.DataFrame:
    """
    Çözülemez soruları tanıma başarısı: tuzak sorulardan kaçı "tanımsız" diye yakalandı ve normal
    sorulardan kaçına yanlışlıkla "tanımsız" dendi (yanlış alarm). İkisi birlikte okunmalıdır:
    her soruya "tanımsız" diyen bir sistem tüm tuzakları yakalar ama işe yaramaz.
    """
    satirlar = []
    for (model, yontem), g in df.groupby(["model", "yontem"]):
        tuzak = g[g["tur"] == "tuzak"]
        normal = g[g["tur"] != "tuzak"]
        satir = {"model": model, "yontem": yontem,
                 "tuzak_n": len(tuzak), "yakalanan": int(tuzak["tanimsiz"].sum()),
                 "yakalama_orani": round(tuzak["tanimsiz"].mean() * 100, 1) if len(tuzak) else None,
                 "normal_n": len(normal), "yanlis_alarm": int(normal["tanimsiz"].sum()),
                 "yanlis_alarm_orani": round(normal["tanimsiz"].mean() * 100, 1) if len(normal) else None}
        for tur, gt in tuzak.groupby("alt_tur"):
            satir[f"yakalanan_{tur}"] = f"{int(gt['tanimsiz'].sum())}/{len(gt)}"
        satirlar.append(satir)
    return _sirala(pd.DataFrame(satirlar)).reset_index(drop=True)


def tablolari_hesapla(df: pd.DataFrame) -> dict[str, pd.DataFrame]:
    tum = df
    df = normal_sorular(df)
    tablolar = {
        "ozet": ozet_tablosu(df),
        "kirilim_tur": kirilim(df, "tur"),
        "kirilim_yazim": kirilim(df, "yazim"),
        "guven_gruplari": guven_gruplari(df),
        "ece": ece_tablosu(df),
        "supheli_etiketler": supheli_etiketler(df),
    }
    if zorluk_var_mi(df):
        tablolar.update({
            "kirilim_zorluk": kirilim(df, "zorluk"),
            "kirilim_alt_tur": kirilim(df, "alt_tur"),
            "model_ozeti": model_ozeti(df),
            "mcnemar": mcnemar_tablosu(df),
            "soru_matrisi": soru_matrisi(df),
        })
        if df["tur"].dropna().nunique() > 1:
            tablolar["konu_zorluk"] = konu_zorluk(df)
    if (tum["tur"] == "tuzak").any():
        tablolar["tanimsiz_tespiti"] = tanimsiz_tespiti(tum)
    return tablolar


def analiz_et(sonuclar: Path, cikti: Path | None = None) -> dict[str, pd.DataFrame]:
    sonuclar = Path(sonuclar)
    cikti = Path(cikti) if cikti else sonuclar / "analiz"
    cikti.mkdir(parents=True, exist_ok=True)
    df = yukle(sonuclar)
    tablolar = tablolari_hesapla(df)
    for ad, tablo in tablolar.items():
        tablo.to_csv(cikti / f"{ad}.csv", index=False, encoding="utf-8-sig")  # Excel Türkçe karakter
    hatalar(normal_sorular(df)).to_csv(sonuclar / "hatalar.csv", index=False, encoding="utf-8-sig")
    for ad, fig in grafikler(normal_sorular(df), tablolar).items():
        fig.savefig(cikti / f"{ad}.png", dpi=150, bbox_inches="tight")
        plt.close(fig)
    from eval.excel_rapor import kitap_olustur
    kitap_olustur(normal_sorular(df), cikti / "karsilastirma.xlsx", sonuclar,
                  tablolar["supheli_etiketler"], tablolar.get("tanimsiz_tespiti"))
    return tablolar


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Deney sonuçlarını analiz eder.")
    ap.add_argument("--sonuclar", type=Path, default=SONUC_KLASORU)
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: <sonuclar>/analiz")
    args = ap.parse_args(argv)
    tablolar = analiz_et(args.sonuclar, args.cikti)
    with pd.option_context("display.width", 200, "display.max_columns", 20):
        for ad in ("ozet", "kirilim_tur", "kirilim_yazim", "guven_gruplari", "ece",
                   "kirilim_zorluk", "konu_zorluk", "kirilim_alt_tur", "mcnemar", "supheli_etiketler",
                   "tanimsiz_tespiti"):
            if ad not in tablolar:
                continue
            print(f"\n=== {ad} ===")
            print(tablolar[ad].to_string(index=False) if not tablolar[ad].empty else "(veri yok)")
    print(f"\nCSV ve PNG dosyaları: {args.cikti or args.sonuclar / 'analiz'}")


if __name__ == "__main__":
    main()
