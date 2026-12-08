"""
Deney betiği: model × yöntem × soru matrisini çalıştırır, her soruyu JSONL'e anında yazar.

    python -m eval.calistir --model qwen3.5:4b --yontem cot
    python -m eval.calistir --model qwen3.5:4b --yontem hepsi --n 20   # hızlı deneme
    python -m eval.calistir --model hepsi --yontem hepsi               # tam matris (gece)

Kaldığı yerden devam eder: results/ altındaki tüm kayıtlarda aynı (id, model, yontem)
varsa soru atlanır. Geçici hatayla (bağlantı, zaman aşımı, 429/5xx) biten kayıtlar tamamlanmış
sayılmaz, tekrar denenir. v2 seti için ayrı klasör önerilir: --veri data/test_v2.jsonl --cikti results/v2

Ana set (4 konu × Kolay/Orta/Zor; data/ana_set_olustur.py ile kurulur):
    python -m eval.calistir --model hepsi --yontem hepsi --veri data/ana_set.jsonl --cikti results/ana --hucre 50
--hucre N her (konu, zorluk) hücresinden ilk N soruyu alır (kılavuzdaki 1. aşama: hücre başına 50 soru).
"""
import argparse
import hashlib
import json
import random
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path

from tqdm import tqdm

from cozucu import ayarlar
from cozucu.ayarlar import (COT_SC_M, COT_SC_SICAKLIK, PILOT_MODELLERI, PILOT_SET, SONUC_KLASORU,
                            TOHUM)
from cozucu.cevap import esit_mi, ondalik_okuma
from cozucu.model_client import gecici_hata, modelleri_listele
from cozucu.solvers import YONTEMLER
from cozucu.solvers.promptlar import PROMPT_SURUMU
from cozucu.veri import jsonl_oku, ornekleri_yukle

ARDISIK_GECICI_HATA_SINIRI = 3
KAYIT_ALANLARI = ["tanimsiz", "on_kontrol", "kod", "kod_hatasi", "kod_ciktisi", "ara_degerler",
                  "duzeltme", "ilk_kod_hatasi", "cot_cevap", "pal_cevap", "cot_tanimsiz", "pal_tanimsiz",
                  "cot_model", "pal_model", "uzlasma", "yerine_koyma", "guven", "guven_skoru",
                  "oy_dagilimi", "oy_orani", "ornek_cevaplar"]
DUSUNME_ETIKETI = " +dusunme"  # düşünme modundaki kayıtlar ayrı bir "model" olarak tutulur
# Sorunun tip/zorluk bilgileri (v2 setinde dolu, pilot sette çoğu boş) kayda aynen geçer
ORNEK_ALANLARI = ["tur", "alt_tur", "derece", "adim", "zorluk", "zorluk_etiket", "ozellikler", "yazim", "kaynak",
                  "beklenen", "dil"]


def guvenli_ad(ad: str) -> str:
    """Model adını Windows dosya adına uygun hâle getirir: qwen3.5:4b → qwen3.5_4b."""
    return re.sub(r"[^A-Za-z0-9._-]", "_", ad)


KOD_YOK = "Model çıktısında Python kodu bulunamadı"  # verifiers/kod_calistir.py ile aynı metin


def gecici_hata_mi(kayit: dict) -> bool:
    """
    Kayıt yeniden denenmeli mi: geçici hata, (eski kayıtlarda) hatasız görünen boş yanıt ya da ön kontrol
    kapalıyken ön kontrolün modeli çağırmadan reddettiği soru (ana sette ön kontrol kapalıdır).
    """
    if kayit.get("on_kontrol") and not ayarlar.ON_KONTROL:
        return True
    return gecici_hata(kayit.get("hata")) or bos_yanitli(kayit)


def bos_yanitli(kayit: dict) -> bool:
    """
    Boş yanıt kuralı eklenmeden önce kaydedilmiş, Ollama'nın metin döndürmediği çağrılar
    (11/2026'da phi4-mini'nin pal ve zero_shot kayıtları). pal_dogrulama'da PAL kısmı boş ve yine de
    kod aranmışsa (PAL döngüye girip hata verdiğinde kod aranmaz, kod_hatasi boş kalır).
    """
    if kayit.get("hata") or kayit.get("on_kontrol"):
        return False
    ham = kayit.get("ham_cikti") or ""
    if kayit.get("yontem") == "pal_dogrulama":
        _, ayrac, pal_kismi = ham.partition("### PAL çıktısı")
        return bool(ayrac) and not pal_kismi.strip() and kayit.get("kod_hatasi") == KOD_YOK
    return not ham.strip()


def tamamlananlar(klasor: Path) -> set[tuple[str, str, str]]:
    """Daha önce kaydedilmiş (id, model, yontem) üçlüleri. Bozuk son satırlar atlanır."""
    sonuc = set()
    for dosya in Path(klasor).glob("*.jsonl"):
        for k in jsonl_oku(dosya):
            if not gecici_hata_mi(k):
                sonuc.add((str(k.get("id")), k.get("model"), k.get("yontem")))
    return sonuc


def dogru_mu(ornek: dict, sonuc: dict) -> bool:
    """Tuzak sorularda (beklenen = "tanimsiz") doğru cevap, sorunun çözülemez olduğunu söylemektir."""
    if ornek.get("beklenen") == "tanimsiz":
        return bool(sonuc.get("tanimsiz"))
    return esit_mi(sonuc.get("tahmin"), ornek.get("dogru_cevap"))


def veri_ozeti(yol: Path) -> str | None:
    """Soru seti dosyasının kısa parmak izi: iki bilgisayarın aynı seti kullandığı buradan anlaşılır."""
    yol = Path(yol)
    if not yol.is_file():
        return None
    return hashlib.sha256(yol.read_bytes()).hexdigest()[:12]


# Cevabı yüzde olan sözel sorular (sorular tek tek okunarak seçildi). Bu sorularda "%70" yerine
# oran olarak yazılan 0.7 de doğru sayılır. Genel bir ×100 kuralı kullanılmaz: ana sette bu
# eşleşmelerin çoğu tesadüftür (örneğin gsm8k_413'te cevap 25 mum, 0.25 yanlıştır).
YUZDE_CEVAPLI = frozenset({"gsm8k_458", "gsm8k_473", "gsm8k_806", "gsm8k_1012", "gsm8k_1094",
                           "gsm8k_1152", "gsm8k_1239"})


def yuzde_okuma(soru_id, tahmin, dogru_cevap):
    """Yüzde cevaplı soruda oran olarak yazılmış tahmin (0.7) yüzdeye (70) çevrilince doğruysa yüzde değerini döndürür."""
    if soru_id not in YUZDE_CEVAPLI or tahmin is None:
        return None
    try:
        yuzde = float(tahmin) * 100
    except (TypeError, ValueError):
        return None
    return yuzde if esit_mi(yuzde, dogru_cevap) else None


def notlandir(tahmin, dogru_cevap, ham_cikti: str | None, soru_id: str | None = None) -> tuple[object, bool]:
    """
    "2,625" gibi iki türlü okunabilen yazımda (binlik 2625 / ondalık 2,625) okumalardan biri doğru
    cevapsa o okuma alınır. Yüzde cevaplı sorularda (YUZDE_CEVAPLI) 0.7 = %70 kabul edilir.
    (tahmin, düzeltme yapıldı mı) döndürür.
    """
    if esit_mi(tahmin, dogru_cevap):
        return tahmin, False
    alternatif = ondalik_okuma(ham_cikti, tahmin)
    if alternatif is not None and esit_mi(alternatif, dogru_cevap):
        return alternatif, True
    yuzde = yuzde_okuma(soru_id, tahmin, dogru_cevap)
    if yuzde is not None:
        return yuzde, True
    return tahmin, False


def kayit_olustur(ornek: dict, model: str, yontem: str, sonuc: dict, veri: str | None = None) -> dict:
    tahmin, ayrac = notlandir(sonuc.get("tahmin"), ornek.get("dogru_cevap"), sonuc.get("ham_cikti"), ornek.get("id"))
    if ayrac:
        sonuc = {**sonuc, "tahmin": tahmin}
    kayit = {
        "id": ornek["id"], "model": model, "yontem": yontem,
        **{alan: ornek.get(alan) for alan in ORNEK_ALANLARI},
        "soru": ornek["soru"], "dogru_cevap": ornek.get("dogru_cevap"),
        "tahmin": tahmin,
        "dogru_mu": dogru_mu(ornek, sonuc),
        "ham_cikti": sonuc.get("ham_cikti", ""),
        "hata": sonuc.get("hata"),
        "ayrac_duzeltme": ayrac,
    }
    kayit.update({alan: sonuc.get(alan) for alan in KAYIT_ALANLARI})
    kayit.update({
        "sure_sn": sonuc.get("sure_sn"),
        "token": sonuc.get("token"),
        "girdi_token": sonuc.get("girdi_token"),
        "zaman": datetime.now().isoformat(timespec="seconds"),
        "ayarlar": {"sicaklik": ayarlar.SICAKLIK, "cot_sc_m": COT_SC_M, "cot_sc_sicaklik": COT_SC_SICAKLIK,
                    "dusunme": ayarlar.DUSUNME, "on_kontrol": ayarlar.ON_KONTROL,
                    "pal_duzeltme": ayarlar.PAL_DUZELTME, "cot_taban_guven": ayarlar.COT_TABAN_GUVEN,
                    "prompt_surumu": PROMPT_SURUMU, "prompt_dili": ayarlar.PROMPT_DILI, "veri_ozeti": veri},
    })
    return kayit


def satir_yaz(dosya, kayit: dict) -> None:
    """Satırı yazar ve diske zorlar: laptop kapanırsa en fazla son soru kaybolur."""
    dosya.write(json.dumps(kayit, ensure_ascii=False) + "\n")
    dosya.flush()
    os.fsync(dosya.fileno())


def yarim_satiri_kapat(yol: Path) -> None:
    """Kesintide yarım kalmış son satır '\\n' ile bitmiyorsa yeni kayıt ona yapışmasın diye kapatır."""
    if yol.exists() and yol.stat().st_size:
        with open(yol, "rb") as f:
            f.seek(-1, os.SEEK_END)
            son = f.read(1)
        if son != b"\n":
            with open(yol, "ab") as f:
                f.write(b"\n")


def modelleri_coz(secim: str) -> list[str]:
    """'hepsi' = kurulu pilot modelleri, 'tum' = Ollama'daki tüm sohbet modelleri, yoksa verilen ad(lar)."""
    kurulu = modelleri_listele()
    if secim in ("hepsi", "tum"):
        if not kurulu:
            sys.exit("Ollama'ya ulaşılamadı veya kurulu model yok. 'ollama serve' çalışıyor mu?")
        return kurulu if secim == "tum" else [m for m in PILOT_MODELLERI if m in kurulu]
    return [m.strip() for m in secim.split(",") if m.strip()]


def yontemleri_coz(secim: str) -> list[str]:
    if secim == "hepsi":
        return list(YONTEMLER)
    secilen = [y.strip() for y in secim.split(",") if y.strip()]
    bilinmeyen = [y for y in secilen if y not in YONTEMLER]
    if bilinmeyen:
        sys.exit(f"Bilinmeyen yöntem: {bilinmeyen}. Seçenekler: {', '.join(YONTEMLER)} veya hepsi")
    return secilen


def calistir(modeller: list[str], yontemler: list[str], ornekler: list[dict], cikti: Path,
             etiket_eki: str = "", son_zaman: float | None = None, veri: str | None = None) -> int:
    """
    Matrisi çalıştırır; yazılan yeni kayıt sayısını döndürür. etiket_eki kayıtlardaki model
    adına eklenir (ör. düşünme modu); çağrı gerçek model adıyla yapılır. son_zaman
    (time.monotonic() değeri) verilirse bu ana gelindiğinde yeni soruya başlanmaz; kalan sorular
    aynı komut tekrar çalıştırılınca devam eder.
    """
    cikti = Path(cikti)
    cikti.mkdir(parents=True, exist_ok=True)
    yapilan = tamamlananlar(cikti)
    tarih = datetime.now().strftime("%Y-%m-%d")
    yazilan = 0
    for model in modeller:
        etiket = model + etiket_eki
        for yontem in yontemler:
            kalan = [o for o in ornekler if (str(o["id"]), etiket, yontem) not in yapilan]
            if not kalan:
                print(f"[atla] {etiket} / {yontem}: tümü zaten kayıtlı")
                continue
            yol = cikti / f"{tarih}_{guvenli_ad(etiket)}_{yontem}.jsonl"
            yarim_satiri_kapat(yol)
            ardisik_hata = 0
            with open(yol, "a", encoding="utf-8", newline="\n") as dosya:
                for ornek in tqdm(kalan, desc=f"{etiket} / {yontem}", unit="soru"):
                    if son_zaman is not None and time.monotonic() >= son_zaman:
                        print("\nSüre sınırına ulaşıldı; deney durduruldu. Aynı komutla kaldığı yerden devam eder.")
                        return yazilan
                    try:
                        sonuc = YONTEMLER[yontem](model, ornek["soru"], ornek)
                    except Exception as e:  # beklenmeyen hata da deneyi durdurmaz
                        sonuc = {"tahmin": None, "hata": f"{type(e).__name__}: {e}"}
                    kayit = kayit_olustur(ornek, etiket, yontem, sonuc, veri)
                    satir_yaz(dosya, kayit)
                    yazilan += 1
                    ardisik_hata = ardisik_hata + 1 if gecici_hata_mi(kayit) else 0
                    if ardisik_hata >= ARDISIK_GECICI_HATA_SINIRI:
                        print(f"\nArt arda {ardisik_hata} geçici hata (bağlantı, zaman aşımı veya istek limiti); "
                              f"deney durduruldu. Son hata: {kayit['hata']}\n"
                              "Sorunu giderip aynı komutu tekrar çalıştırın, kaldığı yerden devam eder.")
                        return yazilan
    return yazilan


def hucre_basina(ornekler: list[dict], n: int) -> list[dict]:
    """Her (tür, zorluk) hücresinden sıradaki ilk n soru; sıra korunur."""
    sayac: dict[tuple, int] = {}
    secilen = []
    for o in ornekler:
        anahtar = (o.get("tur"), o.get("zorluk"))
        if sayac.get(anahtar, 0) < n:
            sayac[anahtar] = sayac.get(anahtar, 0) + 1
            secilen.append(o)
    return secilen


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Model × yöntem deneylerini çalıştırır.")
    ap.add_argument("--model", required=True, help="model adı, virgüllü liste, 'hepsi' veya 'tum'")
    ap.add_argument("--yontem", default="hepsi", help=f"{', '.join(YONTEMLER)} veya hepsi")
    ap.add_argument("--veri", type=Path, default=PILOT_SET, help="JSONL test seti veya veri klasörü")
    ap.add_argument("--n", type=int, default=None, help="yalnızca ilk N soru (hızlı deneme)")
    ap.add_argument("--karistir", action="store_true",
                    help="soruları sabit tohumla karıştır (--n ile her zorluktan soru içeren deneme için)")
    ap.add_argument("--hucre", type=int, default=None,
                    help="her (tür, zorluk) hücresinden en fazla N soru (ana sette dengeli alt küme)")
    ap.add_argument("--cikti", type=Path, default=SONUC_KLASORU, help="sonuç klasörü")
    ap.add_argument("--dakika", type=float, default=None,
                    help="en fazla bu kadar dakika çalış, sonra dur (kaldığı yerden devam edilebilir)")
    ap.add_argument("--dusunme", action="store_true",
                    help="modelin düşünme (thinking) modunu aç; kayıtlarda model adı ' +dusunme' ekiyle tutulur")
    ap.add_argument("--on-kontrol-kapali", action="store_true",
                    help="kural tabanlı ön kontrolü kapat (modelin kendi başarısını ölçmek için)")
    args = ap.parse_args(argv)
    ayarlar.DUSUNME = args.dusunme
    ayarlar.ON_KONTROL = not args.on_kontrol_kapali

    ornekler = ornekleri_yukle(args.veri)
    if args.karistir:
        random.Random(TOHUM).shuffle(ornekler)
    if args.hucre:
        ornekler = hucre_basina(ornekler, args.hucre)
    if args.n:
        ornekler = ornekler[:args.n]
    modeller, yontemler = modelleri_coz(args.model), yontemleri_coz(args.yontem)
    if not modeller:
        sys.exit("Çalıştırılacak model yok (pilot modelleri kurulu değil mi? 'ollama list').")
    print(f"{len(modeller)} model × {len(yontemler)} yöntem × {len(ornekler)} soru")
    son_zaman = time.monotonic() + args.dakika * 60 if args.dakika else None
    yazilan = calistir(modeller, yontemler, ornekler, args.cikti,
                       etiket_eki=DUSUNME_ETIKETI if args.dusunme else "", son_zaman=son_zaman,
                       veri=veri_ozeti(args.veri))
    print(f"{yazilan} yeni kayıt yazıldı → {args.cikti}")
    return yazilan


if __name__ == "__main__":
    main()
