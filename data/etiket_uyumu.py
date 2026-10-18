"""
İki etiketleyicinin zorluk etiketleri arasındaki uyum (Veri Seti Etiketleme Kılavuzu, ortak 100 soru).

    python -m data.etiket_uyumu etiketleme/ali/etiketleme_sozel.xlsx etiketleme/ikbal/etiketleme_sozel.xlsx

İki dosyada da `soru_id` ve `bizim_zorluk` sütunu olmalı; yalnızca ikisinde de etiketlenmiş ortak
sorular karşılaştırılır. Raporlananlar:
  - yüzde uyum
  - Cohen'in kappası (şans düzeltmeli uyum; 0.61–0.80 "iyi", 0.81 üstü "çok iyi" kabul edilir)
  - doğrusal ağırlıklı kappa (Kolay–Zor anlaşmazlığı, Kolay–Orta anlaşmazlığından daha ağır sayılır)
  - karışıklık tablosu ve anlaşmazlık listesi (--cikti ile CSV)
"""
import argparse
from pathlib import Path

import pandas as pd

SEVIYELER = ["Kolay", "Orta", "Zor"]


def etiketleri_oku(yol: Path) -> pd.Series:
    df = pd.read_excel(yol, sheet_name=0, dtype=object)
    if not {"soru_id", "bizim_zorluk"} <= set(df.columns):
        raise ValueError(f"{yol}: soru_id ve bizim_zorluk sütunları gerekli")
    z = df["bizim_zorluk"].astype(str).str.strip().str.capitalize()
    return pd.Series(z.where(z.isin(SEVIYELER)).values, index=df["soru_id"].astype(str)).dropna()


def kappa(a: pd.Series, b: pd.Series, agirlikli: bool = False) -> float:
    """Cohen'in kappası. agirlikli=True ise doğrusal ağırlıklı (sıralı kategoriler için)."""
    k = len(SEVIYELER)
    sira = {s: i for i, s in enumerate(SEVIYELER)}
    tablo = pd.crosstab(a.map(sira), b.map(sira)).reindex(index=range(k), columns=range(k), fill_value=0)
    n = tablo.to_numpy().sum()
    if n == 0:
        return float("nan")
    gozlenen = tablo.to_numpy() / n
    beklenen = gozlenen.sum(axis=1)[:, None] * gozlenen.sum(axis=0)[None, :]
    if agirlikli:
        w = [[abs(i - j) / (k - 1) for j in range(k)] for i in range(k)]  # uyumsuzluk ağırlığı
    else:
        w = [[0 if i == j else 1 for j in range(k)] for i in range(k)]
    po = sum(w[i][j] * gozlenen[i, j] for i in range(k) for j in range(k))
    pe = sum(w[i][j] * beklenen[i, j] for i in range(k) for j in range(k))
    return float("nan") if pe == 0 else 1 - po / pe


def uyum(a: pd.Series, b: pd.Series) -> dict:
    ortak = a.index.intersection(b.index)
    a, b = a[ortak], b[ortak]
    return {
        "ortak_soru": len(ortak),
        "yuzde_uyum": round(100 * float((a == b).mean()), 1) if len(ortak) else float("nan"),
        "kappa": round(kappa(a, b), 3),
        "agirlikli_kappa": round(kappa(a, b, agirlikli=True), 3),
        "karisiklik": pd.crosstab(a.rename("A"), b.rename("B")).reindex(index=SEVIYELER, columns=SEVIYELER, fill_value=0),
        "anlasmazlik": pd.DataFrame({"soru_id": ortak, "A": a.values, "B": b.values}).query("A != B"),
    }


def yorum(k: float) -> str:
    if k != k:
        return "hesaplanamadı"
    for esik, ad in [(0.81, "çok iyi"), (0.61, "iyi"), (0.41, "orta"), (0.21, "zayıf")]:
        if k >= esik:
            return ad
    return "çok zayıf"


def main():
    p = argparse.ArgumentParser(description="İki etiketleyicinin zorluk uyumu (Cohen kappa)")
    p.add_argument("a", type=Path, help="birinci etiketleyicinin Excel dosyası")
    p.add_argument("b", type=Path, help="ikinci etiketleyicinin Excel dosyası")
    p.add_argument("--cikti", type=Path, help="anlaşmazlık listesi CSV")
    args = p.parse_args()
    s = uyum(etiketleri_oku(args.a), etiketleri_oku(args.b))
    print(f"Ortak soru: {s['ortak_soru']}")
    print(f"Yüzde uyum: %{s['yuzde_uyum']}")
    print(f"Cohen kappa: {s['kappa']} ({yorum(s['kappa'])})")
    print(f"Ağırlıklı kappa: {s['agirlikli_kappa']} ({yorum(s['agirlikli_kappa'])})")
    print("\nKarışıklık tablosu (satır A, sütun B):")
    print(s["karisiklik"].to_string())
    if args.cikti:
        s["anlasmazlik"].to_csv(args.cikti, index=False, encoding="utf-8-sig")
        print(f"\n{len(s['anlasmazlik'])} anlaşmazlık → {args.cikti}")


if __name__ == "__main__":
    main()
