"""
Ana set deneyini parçalara bölerek çalıştırma.

Tam deney (3 model × 5 yöntem × tüm hücreler) tek seferde 15–20 saati bulur. Bu betik işi
numaralı parçalara böler; her parça birkaç saatlik bir oturumda bitirilebilir. Parçalar önem
sırasındadır: önce en çok bilgi veren yöntemler (cot, pal_dogrulama), sonra hızlı yöntemler,
en sonda yavaş olan cot_sc. Her aşama hücre başına soru sayısını artırır (50 → 100 → tamamı).

    python -m eval.partlar                     # parçaların listesi: biten, kalan, tahmini süre
    python -m eval.partlar sonraki             # bitmemiş ilk parçayı çalıştırır
    python -m eval.partlar 3                   # 3. parçayı çalıştırır
    python -m eval.partlar sonraki --dakika 120   # en fazla 2 saat çalış, sonra dur

Kesinti sorun değildir: aynı komut tekrar çalıştırılınca kaldığı yerden devam eder (bitmiş
sorular atlanır). Sonuçlar varsayılan olarak results/ana klasörüne yazılır.
"""
import argparse
import sys
import time
from pathlib import Path

from cozucu.ayarlar import ANA_SET, PILOT_MODELLERI, SONUC_KLASORU
from cozucu.veri import jsonl_oku
from eval.calistir import calistir, hucre_basina, tamamlananlar

VARSAYILAN_CIKTI = SONUC_KLASORU / "ana"
Q4, GEMMA, Q9 = "qwen3.5:4b", "gemma4:e4b", "qwen3.5:9b"
HUCRE_ASAMALARI = [(50, "1. aşama (hücre başına 50 soru)"), (100, "2. aşama (hücre başına 100 soru)"),
                   (None, "3. aşama (setin tamamı)")]
# Bir aşama içindeki parçalar: (modeller, yöntemler)
ASAMA_PARCALARI = [
    ([Q4], ["cot", "pal_dogrulama"]),
    ([GEMMA], ["cot", "pal_dogrulama"]),
    ([Q9], ["cot", "pal_dogrulama"]),
    ([Q4, GEMMA, Q9], ["zero_shot", "pal"]),
    ([Q4], ["cot_sc"]),
    ([GEMMA], ["cot_sc"]),
    ([Q9], ["cot_sc"]),
]
# Soru başına ortalama süre (sn), pilot deneyden; sonuç klasöründe ölçüm varsa o kullanılır
PILOT_SURESI = {
    (GEMMA, "zero_shot"): 2.6, (GEMMA, "cot"): 7.1, (GEMMA, "cot_sc"): 23.2, (GEMMA, "pal"): 4.2,
    (GEMMA, "pal_dogrulama"): 11.0,
    (Q4, "zero_shot"): 2.5, (Q4, "cot"): 10.1, (Q4, "cot_sc"): 33.2, (Q4, "pal"): 4.6, (Q4, "pal_dogrulama"): 14.6,
    (Q9, "zero_shot"): 2.7, (Q9, "cot"): 16.4, (Q9, "cot_sc"): 52.6, (Q9, "pal"): 5.8, (Q9, "pal_dogrulama"): 22.2,
}
VARSAYILAN_SURE = 15.0


def parcalar() -> list[dict]:
    """Tüm parçalar, sırayla 1'den numaralı."""
    sonuc = []
    for hucre, asama in HUCRE_ASAMALARI:
        for modeller, yontemler in ASAMA_PARCALARI:
            sonuc.append({"no": len(sonuc) + 1, "asama": asama, "hucre": hucre,
                          "modeller": modeller, "yontemler": yontemler})
    return sonuc


def sorular(veri: Path, hucre: int | None) -> list[dict]:
    ornekler = jsonl_oku(veri)
    return hucre_basina(ornekler, hucre) if hucre else ornekler


def olculen_sureler(cikti: Path) -> dict[tuple[str, str], float]:
    """Sonuç klasöründeki kayıtlardan model × yöntem başına ortalama süre (sn)."""
    toplam: dict[tuple[str, str], list[float]] = {}
    for dosya in Path(cikti).glob("*.jsonl"):
        for k in jsonl_oku(dosya):
            if isinstance(k.get("sure_sn"), (int, float)):
                toplam.setdefault((k.get("model"), k.get("yontem")), []).append(k["sure_sn"])
    return {a: sum(v) / len(v) for a, v in toplam.items() if v}


def durum(parca: dict, idler: list[str], yapilan: set, sureler: dict) -> dict:
    """
    Parçanın toplam/biten/kalan iş sayısı ve kalan için tahmini süre (sn). idler yalnızca bu
    aşamada yeni gelen sorulardır (öncekiler kendi aşamalarında sayılır); böylece süreler toplanabilir.
    """
    toplam = biten = 0
    kalan_sure = 0.0
    for m in parca["modeller"]:
        for y in parca["yontemler"]:
            b = sum((i, m, y) in yapilan for i in idler)
            toplam += len(idler)
            biten += b
            sn = sureler.get((m, y)) or PILOT_SURESI.get((m, y), VARSAYILAN_SURE)
            kalan_sure += (len(idler) - b) * sn
    return {"toplam": toplam, "biten": biten, "kalan": toplam - biten, "kalan_sn": kalan_sure,
            "soru": len(idler)}


def sure_metni(sn: float) -> str:
    if sn < 60:
        return "—" if sn == 0 else "< 1 dk"
    dk = round(sn / 60)
    return f"{dk} dk" if dk < 60 else f"{dk // 60} sa {dk % 60:02d} dk"


def asama_artislari(veri: Path) -> dict:
    """Her aşama (hücre değeri) için yalnızca o aşamada yeni eklenen soru kimlikleri."""
    onceki: set[str] = set()
    artis = {}
    for hucre, _ in HUCRE_ASAMALARI:
        idler = [str(o["id"]) for o in sorular(veri, hucre)]
        artis[hucre] = [i for i in idler if i not in onceki]
        onceki |= set(idler)
    return artis


def tablo(veri: Path, cikti: Path) -> list[tuple[dict, dict]]:
    yapilan = tamamlananlar(cikti) if Path(cikti).exists() else set()
    sureler = olculen_sureler(cikti) if Path(cikti).exists() else {}
    artis = asama_artislari(veri)
    return [(p, durum(p, artis[p["hucre"]], yapilan, sureler)) for p in parcalar()]


def tabloyu_yazdir(satirlar: list[tuple[dict, dict]]) -> None:
    asama = None
    for p, d in satirlar:
        if p["asama"] != asama:
            asama = p["asama"]
            print(f"\n{asama}")
            print(f"  (bu aşamada yeni {d['soru']} soru)")
            print(f"  {'No':>3}  {'Model':<34} {'Yöntem':<24} {'Biten':>11}  {'Kalan süre':>11}  Durum")
        modeller = ", ".join(p["modeller"]) if len(p["modeller"]) < 3 else "3 model"
        yuzde = 100 * d["biten"] / d["toplam"] if d["toplam"] else 0
        durum_metni = "✓ bitti" if d["kalan"] == 0 and d["toplam"] else ("devam ediyor" if d["biten"] else "")
        print(f"  {p['no']:>3}  {modeller:<34} {', '.join(p['yontemler']):<24} "
              f"{d['biten']:>5}/{d['toplam']:<5}  {sure_metni(d['kalan_sn']):>11}  {durum_metni}"
              + (f" (%{yuzde:.0f})" if 0 < yuzde < 100 else ""))
    kalan = sum(d["kalan_sn"] for _, d in satirlar)
    print(f"\nTüm parçalar için kalan tahmini süre: {sure_metni(kalan)} "
          "(pilot deneyin süreleriyle; deney ilerledikçe ölçülen sürelerle güncellenir)")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Ana set deneyini parçalar hâlinde çalıştırır.")
    ap.add_argument("parca", nargs="?", default=None, help="parça numarası ya da 'sonraki'; boşsa liste")
    ap.add_argument("--veri", type=Path, default=ANA_SET)
    ap.add_argument("--cikti", type=Path, default=VARSAYILAN_CIKTI)
    ap.add_argument("--dakika", type=float, default=None, help="en fazla bu kadar dakika çalış")
    args = ap.parse_args(argv)
    if not args.veri.exists():
        sys.exit(f"Veri seti yok: {args.veri}. Önce: python -m data.ana_set_olustur")

    satirlar = tablo(args.veri, args.cikti)
    if args.parca is None:
        tabloyu_yazdir(satirlar)
        print("\nÇalıştırmak için: python -m eval.partlar sonraki   (ya da parça numarası)")
        return 0
    if args.parca == "sonraki":
        bekleyen = [(p, d) for p, d in satirlar if d["kalan"] > 0]
        if not bekleyen:
            print("Tüm parçalar tamamlandı.")
            return 0
        parca, d = bekleyen[0]
    else:
        try:
            parca, d = satirlar[int(args.parca) - 1]
        except (ValueError, IndexError):
            sys.exit(f"Geçersiz parça: {args.parca} (1–{len(satirlar)} ya da 'sonraki')")
    eksik = [m for m in parca["modeller"] if m not in PILOT_MODELLERI]
    if eksik:
        print(f"Uyarı: {eksik} pilot model listesinde değil.")
    secilen = sorular(args.veri, parca["hucre"])
    print(f"Parça {parca['no']} — {parca['asama']}: {', '.join(parca['modeller'])} × "
          f"{', '.join(parca['yontemler'])} × {len(secilen)} soru; bu aşamada kalan {d['kalan']} çözüm, "
          f"tahmini {sure_metni(d['kalan_sn'])}")
    son_zaman = time.monotonic() + args.dakika * 60 if args.dakika else None
    yazilan = calistir(parca["modeller"], parca["yontemler"], secilen, args.cikti,
                       son_zaman=son_zaman)
    print(f"{yazilan} yeni kayıt → {args.cikti}")
    return yazilan


if __name__ == "__main__":
    main()
