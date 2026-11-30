"""
Ana set deneyini parçalara bölerek çalıştırma.

Bu betik deneyi numaralı parçalara böler; her parça birkaç saatlik bir oturumda bitirilebilir.
Aşamalar: 1) hücre başına 50 soru, 2) hücre başına 100 soru (zero_shot, cot, pal, pal_dogrulama),
3) cot_sc yalnızca hücre başına 50 soruda (en pahalı yöntem; pilotta cot'u geçemedi).
pal_dogrulama için model yeniden çalışmaz: cot ve pal'ın yanıtları önbellekten (<cikti>/onbellek)
alınır, kayıttaki süre de o yanıtların gerçek süresidir.

    python -m eval.partlar                     # parçaların listesi: biten, kalan, tahmini süre
    python -m eval.partlar hepsi               # bitmemiş tüm parçaları sırayla çalıştırır (gece için)
    python -m eval.partlar sonraki             # bitmemiş ilk parçayı çalıştırır
    python -m eval.partlar 3                   # 3. parçayı çalıştırır
    python -m eval.partlar sonraki --dakika 120   # en fazla 2 saat çalış, sonra dur

İki bilgisayarda bölüşmek için her parça tek modelden oluşur; herkes kendi modellerini seçer:

    python -m eval.partlar sonraki --model qwen3.5:4b,gemma4:e4b    # 1. bilgisayar
    python -m eval.partlar sonraki --model qwen3.5:9b               # 2. bilgisayar

Sonuçlar birleştirilirken iki bilgisayarın results/ana/*.jsonl dosyaları tek klasöre kopyalanır
(dosya adlarında model adı olduğu için çakışmaz). Her kayıtta soru setinin parmak izi
(veri_ozeti) saklanır; farklı setlerle yapılmış kayıtlar varsa liste uyarı verir.

Kesinti sorun değildir: aynı komut tekrar çalıştırılınca kaldığı yerden devam eder (bitmiş
sorular atlanır). Sonuçlar varsayılan olarak results/ana klasörüne yazılır.
"""
import argparse
import sys
import time
from pathlib import Path

from cozucu import ayarlar, model_client
from cozucu.ayarlar import ANA_SET, DILLER, SONUC_KLASORU, ana_set_yolu
from cozucu.veri import jsonl_oku
from eval.calistir import calistir, hucre_basina, tamamlananlar, veri_ozeti

VARSAYILAN_CIKTI = SONUC_KLASORU / "ana"
Q4, GEMMA, Q9 = "qwen3.5:4b", "gemma4:e4b", "qwen3.5:9b"
MODELLER = [Q4, GEMMA, Q9]
# pal_dogrulama, cot ve pal'dan sonra gelmeli: yanıtları onların önbelleğinden alır
ANA_YONTEMLER = ["cot", "pal", "pal_dogrulama", "zero_shot"]
# (hücre başına soru, aşama adı, yöntemler). Her parça tek model: iki kişi bölüşebilir.
ASAMALAR = [
    (50, "1. aşama (hücre başına 50 soru)", ANA_YONTEMLER),
    (100, "2. aşama (hücre başına 100 soru)", ANA_YONTEMLER),
    (50, "3. aşama (cot_sc, hücre başına 50 soru)", ["cot_sc"]),
]
# Soru başına ortalama süre (sn): pilot ölçümleri, localhost gecikmesi (çağrı başına 2,17 sn) çıkarılmış.
# Sonuç klasöründe ölçüm varsa o kullanılır.
PILOT_SURESI = {
    (GEMMA, "zero_shot"): 0.4, (GEMMA, "cot"): 4.9, (GEMMA, "cot_sc"): 16.7, (GEMMA, "pal"): 2.0,
    (Q4, "zero_shot"): 0.3, (Q4, "cot"): 7.9, (Q4, "cot_sc"): 26.7, (Q4, "pal"): 2.4,
    (Q9, "zero_shot"): 0.5, (Q9, "cot"): 14.2, (Q9, "cot_sc"): 46.1, (Q9, "pal"): 3.6,
}
VARSAYILAN_SURE = 15.0
ONBELLEKTEN = {"pal_dogrulama"}  # model çalışmaz; kalan süreye eklenmez
# Dil deneyi (--dil en/ar/zh): aynı sorular başka dilde; öz-tutarlılık (3 çağrı, en pahalı) çalıştırılmaz


def asamalar() -> list[tuple]:
    if ayarlar.PROMPT_DILI != "tr":
        return [a for a in ASAMALAR if "cot_sc" not in a[2]]
    return ASAMALAR


def parcalar(modeller: list[str] | None = None) -> list[dict]:
    """Tüm parçalar, sırayla 1'den numaralı. Listede olmayan modeller sona eklenir (--model ile)."""
    sonuc = []
    tum_modeller = MODELLER + [m for m in (modeller or []) if m not in MODELLER]
    for hucre, asama, yontemler in asamalar():
        for model in tum_modeller:
            sonuc.append({"no": len(sonuc) + 1, "asama": asama, "hucre": hucre,
                          "modeller": [model], "yontemler": yontemler})
    return sonuc


def sorular(veri: Path, hucre: int | None) -> list[dict]:
    ornekler = jsonl_oku(veri)
    return hucre_basina(ornekler, hucre) if hucre else ornekler


def olculen_sureler(cikti: Path) -> dict[tuple[str, str], float]:
    """Sonuç klasöründeki kayıtlardan model × yöntem başına ortalama süre (sn)."""
    toplam: dict[tuple[str, str], list[float]] = {}
    for dosya in Path(cikti).glob("*.jsonl"):
        for k in jsonl_oku(dosya):
            if isinstance(k.get("sure_sn"), (int, float)) and not k.get("hata"):  # takılan çağrılar ortalamayı bozmasın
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
            sn = 0.0 if y in ONBELLEKTEN else sureler.get((m, y)) or PILOT_SURESI.get((m, y), VARSAYILAN_SURE)
            kalan_sure += (len(idler) - b) * sn
    return {"toplam": toplam, "biten": biten, "kalan": toplam - biten, "kalan_sn": kalan_sure,
            "soru": len(idler)}


def sure_metni(sn: float) -> str:
    if sn < 60:
        return "—" if sn == 0 else "< 1 dk"
    dk = round(sn / 60)
    return f"{dk} dk" if dk < 60 else f"{dk // 60} sa {dk % 60:02d} dk"


def asama_artislari(veri: Path) -> dict:
    """Her aşama için, aynı yöntemlerin önceki aşamalarında olmayan soru kimlikleri."""
    onceki: dict[tuple, set[str]] = {}
    artis = {}
    for hucre, asama, yontemler in asamalar():
        gorulen = onceki.setdefault(tuple(yontemler), set())
        idler = [str(o["id"]) for o in sorular(veri, hucre)]
        artis[asama] = [i for i in idler if i not in gorulen]
        gorulen |= set(idler)
    return artis


def tablo(veri: Path, cikti: Path, modeller: list[str] | None = None) -> list[tuple[dict, dict]]:
    yapilan = tamamlananlar(cikti) if Path(cikti).exists() else set()
    sureler = olculen_sureler(cikti) if Path(cikti).exists() else {}
    artis = asama_artislari(veri)
    return [(p, durum(p, artis[p["asama"]], yapilan, sureler)) for p in parcalar(modeller)]


def set_surumleri(cikti: Path) -> dict[str, int]:
    """Sonuç klasöründeki kayıtların hangi soru seti parmak iziyle yapıldığı (iz → kayıt sayısı)."""
    say: dict[str, int] = {}
    for dosya in Path(cikti).glob("*.jsonl"):
        for k in jsonl_oku(dosya):
            iz = (k.get("ayarlar") or {}).get("veri_ozeti")
            if iz:
                say[iz] = say.get(iz, 0) + 1
    return say


def model_suz(satirlar: list[tuple[dict, dict]], modeller: list[str] | None) -> list[tuple[dict, dict]]:
    return satirlar if not modeller else [(p, d) for p, d in satirlar if set(p["modeller"]) <= set(modeller)]


def tabloyu_yazdir(satirlar: list[tuple[dict, dict]]) -> None:
    asama = None
    for p, d in satirlar:
        if p["asama"] != asama:
            asama = p["asama"]
            print(f"\n{asama}")
            print(f"  (bu aşamada yeni {d['soru']} soru)")
            print(f"  {'No':>3}  {'Model':<34} {'Yöntem':<24} {'Biten':>11}  {'Kalan süre':>11}  Durum")
        modeller = ", ".join(p["modeller"])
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
    ap.add_argument("--veri", type=Path, default=None, help="varsayılan: data/ana_set.jsonl (diğer diller: data/ana_set_<dil>.jsonl)")
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: results/ana (diğer diller: results/ana_<dil>)")
    ap.add_argument("--dil", choices=list(DILLER), default="tr",
                    help="en/ar/zh: o dildeki set ve prompt şablonlarıyla dil deneyi (öz-tutarlılık hariç)")
    ap.add_argument("--dakika", type=float, default=None, help="en fazla bu kadar dakika çalış")
    ap.add_argument("--model", default=None,
                    help="yalnızca bu modellerin parçaları (virgüllü); iki bilgisayarda bölüşmek için")
    args = ap.parse_args(argv)
    ayarlar.PROMPT_DILI = args.dil
    args.veri = args.veri or ana_set_yolu(args.dil)
    args.cikti = args.cikti or (VARSAYILAN_CIKTI if args.dil == "tr" else SONUC_KLASORU / f"ana_{args.dil}")
    if not args.veri.exists():
        komut = {"tr": "python -m data.ana_set_olustur", "en": "python -m data.ana_set_olustur --dil en"}
        sys.exit(f"Veri seti yok: {args.veri}. Önce: " + komut.get(args.dil, f"python -m data.cevir --dil {args.dil}"))
    # Setin dili ile prompt dili aynı olmalı (İngilizce talimatla Türkçe soru çözülmesin)
    ilk = next(iter(jsonl_oku(args.veri)), {})
    if (ilk.get("dil") or "tr") != args.dil:
        sys.exit(f"{args.veri.name} setinin dili '{ilk.get('dil') or 'tr'}', ama --dil {args.dil} verildi.")
    # Ana setin soruları elle etiketlendi, hepsi geçerli: kural tabanlı ön kontrol (tanımsız fonksiyon
    # yakalayıcı) burada kapalı. Açıkken 3 geçerli soruyu (d(q), f^{-1}, f^a gösterimleri) reddetmişti.
    ayarlar.ON_KONTROL = False

    modeller = [m.strip() for m in args.model.split(",")] if args.model else None
    satirlar = model_suz(tablo(args.veri, args.cikti, modeller), modeller)
    iz = veri_ozeti(args.veri)
    surumler = set_surumleri(args.cikti) if args.cikti.exists() else {}
    farkli = {k: v for k, v in surumler.items() if k != iz}
    if farkli:
        print(f"UYARI: {args.cikti} içinde şu anki setten ({iz}) farklı bir setle yapılmış kayıtlar var: "
              f"{farkli}. Bilgisayarlar aynı ana_set.jsonl dosyasını kullanmalı.")
    if args.parca is None:
        print(f"Soru seti: {args.veri.name} (parmak izi {iz})" + (f" · süzgeç: {', '.join(modeller)}" if modeller else ""))
        tabloyu_yazdir(satirlar)
        print("\nÇalıştırmak için: python -m eval.partlar hepsi   (ya da 'sonraki' / parça numarası)")
        return 0
    son_zaman = time.monotonic() + args.dakika * 60 if args.dakika else None
    if args.parca == "hepsi":
        return hepsini_calistir(args, modeller, iz, son_zaman)
    if args.parca == "sonraki":
        bekleyen = [(p, d) for p, d in satirlar if d["kalan"] > 0]
        if not bekleyen:
            print("Tüm parçalar tamamlandı.")
            return 0
        parca, d = bekleyen[0]
    else:
        try:
            parca, d = next((p, d) for p, d in satirlar if p["no"] == int(args.parca))
        except (ValueError, StopIteration):
            sys.exit(f"Geçersiz parça: {args.parca} (1–{len(satirlar)}, 'sonraki' ya da 'hepsi')")
    return parca_calistir(parca, d, args, iz, son_zaman)


def parca_calistir(parca: dict, d: dict, args, iz: str | None, son_zaman: float | None) -> int:
    secilen = sorular(args.veri, parca["hucre"])
    print(f"Parça {parca['no']} — {parca['asama']}: {', '.join(parca['modeller'])} × "
          f"{', '.join(parca['yontemler'])} × {len(secilen)} soru; bu aşamada kalan {d['kalan']} çözüm, "
          f"tahmini {sure_metni(d['kalan_sn'])}")
    model_client.onbellek_ac(args.cikti / "onbellek")
    try:
        yazilan = calistir(parca["modeller"], parca["yontemler"], secilen, args.cikti,
                           son_zaman=son_zaman, veri=iz)
    finally:
        model_client.onbellek_kapat()
    print(f"{yazilan} yeni kayıt → {args.cikti}")
    return yazilan


def hepsini_calistir(args, modeller: list[str] | None, iz: str | None, son_zaman: float | None) -> int:
    """
    Bitmemiş parçaları sırayla çalıştırır. Bir parça ilerlemeden durursa (aynı sorularda art arda
    geçici hata) sonsuz döngüye girmemek için tümüyle durur ve nedenini yazar.
    """
    toplam = 0
    kurulu = set(model_client.modelleri_listele())
    eksik = [m for m in (modeller or []) if kurulu and m not in kurulu]
    if eksik:
        # Kurulu olmayan modelle çalışmak her soruya kalıcı "model bulunamadı" kaydı yazardı
        print(f"UYARI: Ollama'da kurulu olmayan model(ler) atlanıyor: {', '.join(eksik)} "
              f"(kurmak için: ollama pull <ad>)")
        modeller = [m for m in modeller if m not in eksik]
        if not modeller:
            return 0
    while True:
        bekleyen = [(p, d) for p, d in model_suz(tablo(args.veri, args.cikti, modeller), modeller)
                    if d["kalan"] > 0]
        if not bekleyen:
            print("Tüm parçalar tamamlandı.")
            return toplam
        parca, d = bekleyen[0]
        toplam += parca_calistir(parca, d, args, iz, son_zaman)
        if son_zaman is not None and time.monotonic() >= son_zaman:
            print("Süre sınırına ulaşıldı; aynı komutla kaldığı yerden devam eder.")
            return toplam
        sonra = {p["no"]: s for p, s in tablo(args.veri, args.cikti, modeller)}[parca["no"]]
        if sonra["kalan"] >= d["kalan"]:
            print(f"Parça {parca['no']} ilerlemedi (aynı sorularda tekrar eden geçici hata). Durduruldu; "
                  "Ollama'nın açık olduğunu kontrol edip aynı komutla yeniden başlatın.")
            return toplam


if __name__ == "__main__":
    main()
