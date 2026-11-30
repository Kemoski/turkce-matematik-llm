"""
Web arayüzü için küçük HTTP sunucusu (FastAPI). Çözme mantığının tamamı cozucu/ paketindedir;
bu dosya yalnızca onu HTTP üzerinden açar ve web/ klasöründeki HTML/CSS/JS dosyalarını sunar.

    python -m api.sunucu                 → http://127.0.0.1:8000
    (veya: uvicorn api.sunucu:uygulama --port 8000)

Uç noktalar:
  GET  /api/modeller                 Ollama'daki sohbet modelleri
  GET  /api/yontemler                yöntemler ve kısa açıklamaları
  POST /api/coz                      {model, yontem, soru, sicaklik?, ornek_id?} → çözüm + adımlar
  POST /api/acikla                   {model, soru, sonuc} → sade dille açıklama (ek model çağrısı)
  GET  /api/test-sorusu              ?veri=ana|v2|pilot|tuzak&zorluk=&tur= → test setinden rastgele soru
  GET  /api/veri-bilgisi             ?veri= → setteki zorluk seviyeleri (adlarıyla) ve soru türleri
  GET  /api/sonuclar/klasorler       results/ ve kayıt içeren alt klasörleri
  GET  /api/sonuclar?klasor=         özet, zorluk özeti, güven grupları, tanımsız tespiti, soru matrisi
  GET  /api/grafik?klasor=&ad=       analiz grafiği (PNG)
  GET  /api/excel?klasor=            karşılaştırma Excel dosyası
  GET  /api/dil-karsilastirma        Türkçe (results/ana) ↔ başka dil (results/ana_<dil>) karşılaştırması
"""
import io
import math
import random
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from cozucu import ayarlar
from cozucu.aciklama import aciklama_uret, adimlara_bol
from cozucu.cevap import esit_mi
from cozucu.model_client import modelleri_listele
from cozucu.solvers import YONTEMLER
from cozucu.veri import jsonl_oku

WEB_KLASORU = ayarlar.PROJE_KOK / "web"
VERI_SETLERI = {"ana": ayarlar.ANA_SET, **{f"ana_{d}": ayarlar.ana_set_yolu(d) for d in ayarlar.DILLER if d != "tr"},
                "pilot": ayarlar.PILOT_SET,
                "v2": ayarlar.PROJE_KOK / "data" / "test_v2.jsonl",
                "tuzak": ayarlar.PROJE_KOK / "data" / "tuzak_sorular.jsonl"}
YONTEM_ACIKLAMALARI = {
    "zero_shot": ("Doğrudan cevap", "Model yalnızca sayıyı yazar, hesap göstermez. En hızlı, en az doğru."),
    "cot": ("Adım adım çözüm", "Model soruyu adım adım çözer. Deneylerde en doğru yöntem."),
    "cot_sc": ("Öz-tutarlılık", "Adım adım çözüm 3 kez yapılır, çoğunluk oyu alınır. Güvenilir güven skoru, 3 kat yavaş."),
    "pal": ("Program yazdırma", "Model Python kodu yazar, hesabı bilgisayar yapar."),
    "pal_dogrulama": ("Çözüm + doğrulama", "Adım adım çözüm ve kod birlikte; uzlaşma ve güven etiketi verir."),
}

uygulama = FastAPI(title="Türkçe Matematik Çözücü", docs_url="/api/docs")


class CozIstegi(BaseModel):
    model: str
    yontem: str
    soru: str
    sicaklik: float | None = None
    ornek_id: str | None = None
    veri: str | None = None
    dil: str | None = None  # "tr" | "en" | "ar" | "zh": prompt şablonlarının dili (dil deneyi)


class AciklaIstegi(BaseModel):
    model: str
    soru: str
    sonuc: dict


# ---------- Yardımcılar ----------

def _json_uyumlu(deger):
    """NaN/inf JSON'da geçersizdir; None'a çevrilir (pandas tablolarından gelen değerler için)."""
    if isinstance(deger, float) and (math.isnan(deger) or math.isinf(deger)):
        return None
    if isinstance(deger, dict):
        return {k: _json_uyumlu(v) for k, v in deger.items()}
    if isinstance(deger, (list, tuple)):
        return [_json_uyumlu(v) for v in deger]
    return deger


def _tablo(df: pd.DataFrame | None, sinir: int | None = None) -> list[dict]:
    if df is None or df.empty:
        return []
    df = df.head(sinir) if sinir else df
    return _json_uyumlu(df.astype(object).where(df.notna(), None).to_dict("records"))


def _sonuc_klasoru(klasor: str | None) -> Path:
    """Yalnızca results/ ve altındaki klasörler okunabilir (yol dışına çıkma engellenir)."""
    kok = ayarlar.SONUC_KLASORU.resolve()
    yol = (kok / (klasor or "")).resolve() if klasor and klasor not in (".", "results") else kok
    if yol != kok and kok not in yol.parents:
        raise HTTPException(400, "Geçersiz sonuç klasörü")
    if not yol.is_dir():
        raise HTTPException(404, "Sonuç klasörü bulunamadı")
    return yol


def _ornek_bul(veri: str | None, ornek_id: str | None) -> dict | None:
    if not ornek_id or veri not in VERI_SETLERI or not VERI_SETLERI[veri].exists():
        return None
    return next((q for q in jsonl_oku(VERI_SETLERI[veri]) if q["id"] == ornek_id), None)


# ---------- Çözme ----------

@uygulama.get("/api/modeller")
def modeller():
    return {"modeller": modelleri_listele(), "varsayilan": ayarlar.VARSAYILAN_MODEL}


@uygulama.get("/api/yontemler")
def yontemler():
    return [{"ad": ad, "baslik": YONTEM_ACIKLAMALARI.get(ad, (ad, ""))[0],
             "aciklama": YONTEM_ACIKLAMALARI.get(ad, ("", ""))[1]} for ad in YONTEMLER]


@uygulama.post("/api/coz")
def coz(istek: CozIstegi):
    if istek.yontem not in YONTEMLER:
        raise HTTPException(400, f"Bilinmeyen yöntem: {istek.yontem}")
    if not istek.soru.strip():
        raise HTTPException(400, "Soru boş")
    if istek.dil is not None and istek.dil not in ayarlar.DILLER:
        raise HTTPException(400, f"Bilinmeyen dil: {istek.dil}")
    ornek = _ornek_bul(istek.veri, istek.ornek_id)
    eski_sicaklik, eski_dil = ayarlar.SICAKLIK, ayarlar.PROMPT_DILI
    if istek.sicaklik is not None:
        ayarlar.SICAKLIK = max(0.0, min(1.0, istek.sicaklik))
    if istek.dil:
        ayarlar.PROMPT_DILI = istek.dil
    try:
        sonuc = YONTEMLER[istek.yontem](istek.model, istek.soru, ornek)
    finally:
        ayarlar.SICAKLIK, ayarlar.PROMPT_DILI = eski_sicaklik, eski_dil
    sonuc["adimlar"] = [] if sonuc.get("on_kontrol") else adimlara_bol(
        sonuc.get("cot_cikti") or (None if sonuc.get("kod") else sonuc.get("ham_cikti")))
    if ornek is not None:
        sonuc["dogru_cevap"] = ornek.get("dogru_cevap")
        sonuc["beklenen"] = ornek.get("beklenen")
        sonuc["dogru_mu"] = (bool(sonuc.get("tanimsiz")) if ornek.get("beklenen") == "tanimsiz"
                             else esit_mi(sonuc.get("tahmin"), ornek.get("dogru_cevap")))
    return _json_uyumlu(sonuc)


@uygulama.post("/api/acikla")
def acikla(istek: AciklaIstegi):
    return aciklama_uret(istek.model, istek.soru, istek.sonuc)


@uygulama.get("/api/test-sorusu")
def test_sorusu(veri: str = "v2", zorluk: int | None = None, tur: str | None = None):
    if veri not in VERI_SETLERI or not VERI_SETLERI[veri].exists():
        raise HTTPException(404, f"Veri seti yok: {veri}")
    sorular = [q for q in jsonl_oku(VERI_SETLERI[veri])
               if (zorluk is None or q.get("zorluk") == zorluk) and (not tur or q.get("tur") == tur)]
    if not sorular:
        raise HTTPException(404, "Bu filtreyle soru yok")
    q = random.choice(sorular)
    alanlar = ("id", "soru", "tur", "alt_tur", "zorluk", "zorluk_etiket", "yazim", "dogru_cevap", "beklenen")
    return {k: q.get(k) for k in alanlar} | {"veri": veri}


@uygulama.get("/api/veri-bilgisi")
def veri_bilgisi(veri: str = "v2"):
    """Arayüzdeki filtreler için: setteki zorluk seviyeleri (varsa adlarıyla) ve soru türleri."""
    if veri not in VERI_SETLERI or not VERI_SETLERI[veri].exists():
        raise HTTPException(404, f"Veri seti yok: {veri}")
    sorular = jsonl_oku(VERI_SETLERI[veri])
    seviyeler = {}
    for q in sorular:
        if q.get("zorluk") is not None:
            seviyeler.setdefault(int(q["zorluk"]), q.get("zorluk_etiket") or str(q["zorluk"]))
    return {"soru": len(sorular),
            "zorluklar": [{"deger": z, "ad": seviyeler[z]} for z in sorted(seviyeler)],
            "turler": sorted({q["tur"] for q in sorular if q.get("tur")})}


# ---------- Sonuçlar ----------

@uygulama.get("/api/sonuclar/klasorler")
def sonuc_klasorleri():
    kok = ayarlar.SONUC_KLASORU
    if not kok.exists():
        return []
    klasorler = [kok] + sorted(k for k in kok.iterdir() if k.is_dir() and any(k.glob("*.jsonl")))
    return [{"ad": "results" if k == kok else k.name, "kayit_dosyasi": len(list(k.glob("*.jsonl")))}
            for k in klasorler]


def _analiz(klasor: str | None):
    from eval import analiz
    yol = _sonuc_klasoru(klasor)
    try:
        df = analiz.yukle(yol)
    except FileNotFoundError:
        raise HTTPException(404, "Bu klasörde sonuç kaydı yok")
    return analiz, df, analiz.tablolari_hesapla(df), yol


@uygulama.get("/api/sonuclar")
def sonuclar(klasor: str | None = None):
    analiz, df, tablolar, _ = _analiz(klasor)
    normal = analiz.normal_sorular(df)
    return {
        "kayit": len(df), "soru": int(normal["id"].nunique()),
        "modeller": sorted(df["model"].unique()), "yontemler": sorted(df["yontem"].unique()),
        "ozet": _tablo(tablolar["ozet"]),
        "model_ozeti": _tablo(tablolar.get("model_ozeti")),
        "guven_gruplari": _tablo(tablolar["guven_gruplari"].astype({"guven": str})),
        "tanimsiz_tespiti": _tablo(tablolar.get("tanimsiz_tespiti")),
        "supheli_etiketler": _tablo(tablolar["supheli_etiketler"]),
        "soru_matrisi": _tablo(tablolar.get("soru_matrisi"), sinir=500),
        "grafikler": GRAFIK_ADLARI,
    }


GRAFIK_ADLARI = ["konu_zorluk", "zorluk_egrisi", "dogruluk_cubuk", "kirilim_alt_tur", "kirilim_tur", "kirilim_yazim",
                 "guven_dogruluk", "kalibrasyon", "soru_haritasi", "sure_dogruluk", "sure_dagilimi", "token"]


@uygulama.get("/api/grafik")
def grafik(ad: str = Query(...), klasor: str | None = None):
    if ad not in GRAFIK_ADLARI:
        raise HTTPException(400, "Bilinmeyen grafik")
    analiz, df, tablolar, _ = _analiz(klasor)
    fig = analiz.grafikler(analiz.normal_sorular(df), tablolar).get(ad)
    if fig is None:
        raise HTTPException(404, "Bu grafik için veri yok")
    tampon = io.BytesIO()
    fig.savefig(tampon, format="png", dpi=130, bbox_inches="tight")
    plt.close(fig)
    return Response(tampon.getvalue(), media_type="image/png")


@uygulama.get("/api/dil-karsilastirma")
def dil_karsilastirma(dil: str = "en", tr: str = "ana"):
    """Aynı soruların Türkçe ve hedef dildeki çözümleri: model × yöntem, konu ve zorluk (düşünce zinciri)."""
    from eval.analiz import yukle
    from eval.dil_karsilastir import KONU, ZORLUK, eslestir, karsilastir
    if dil not in ayarlar.DILLER or dil == "tr":
        raise HTTPException(400, f"Bilinmeyen dil: {dil}")
    hedef = _sonuc_klasoru(f"ana_{dil}")  # deney yapılmadıysa Türkçe sonuçları yüklemeden hemen 404
    try:
        df = eslestir(yukle(_sonuc_klasoru(tr)), yukle(hedef))
    except FileNotFoundError:
        raise HTTPException(404, f"Türkçe ya da {ayarlar.DIL_ADLARI[dil]} sonuç kaydı yok")
    if df.empty:
        raise HTTPException(404, "İki dilde de çözülmüş ortak soru yok")
    cot = df[df["yontem"] == "cot"]
    return {"dil": dil, "dil_adi": ayarlar.DIL_ADLARI[dil], "soru": int(df["id"].nunique()),
            "modeller": sorted(df["model"].unique()),
            "ozet": _tablo(karsilastir(df, ["model", "yontem"])),
            "konu": _tablo(karsilastir(cot.assign(tur=cot["tur"].map(KONU)), ["model", "tur"])),
            "zorluk": _tablo(karsilastir(cot.assign(zorluk=cot["zorluk"].map(ZORLUK)), ["model", "zorluk"]))}


@uygulama.get("/api/excel")
def excel(klasor: str | None = None):
    from eval.excel_rapor import kitap_olustur
    analiz, df, tablolar, yol = _analiz(klasor)
    cikti = kitap_olustur(analiz.normal_sorular(df), yol / "analiz" / "karsilastirma.xlsx", yol,
                          tablolar["supheli_etiketler"], tablolar.get("tanimsiz_tespiti"))
    return FileResponse(cikti, filename=f"karsilastirma_{yol.name}.xlsx",
                        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


# ---------- Statik dosyalar (web/) ----------

@uygulama.get("/")
def ana_sayfa():
    return FileResponse(WEB_KLASORU / "index.html")


uygulama.mount("/", StaticFiles(directory=WEB_KLASORU), name="web")


if __name__ == "__main__":
    import uvicorn
    print("Arayüz: http://127.0.0.1:8000  (durdurmak için Ctrl+C)")
    uvicorn.run(uygulama, host="127.0.0.1", port=8000)
