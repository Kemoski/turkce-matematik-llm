"""
PAL + doğrulama: aynı soru CoT ve PAL ile bağımsız çözülür, sonra modelden bağımsız
kontroller uygulanır (uzlaşma, yerine koyma) ve güven skoru üretilir. 2 model çağrısı
(PAL kodu hata verip düzeltilirse 3).

Final cevap seçimi:
  uzlaşma varsa ortak cevap → yoksa yerine koymayı geçen cevap → o da yoksa CoT cevabı
  (CoT cevap vermediyse PAL cevabı).
  Not: CLAUDE.md §7.2-5'teki ilk kural anlaşmazlıkta PAL'ı seçiyordu. Pilot deneyde anlaşmazlık
  durumlarında CoT çok daha sık haklı çıktı (qwen3.5:4b sözel sorularda 14'e 1), bu yüzden
  öncelik CoT'ye verildi.

Çözülemeyen sorular: iki yöntem de TANIMSIZ derse bu da bir uzlaşmadır (yüksek güven).
Yalnızca biri derse anlaşmazlıktır; CoT önceliği burada da geçerlidir.

Çapraz doğrulama: model "modelA|modelB" biçiminde verilirse CoT modelA'da, PAL modelB'de
çalışır. Aynı modelin iki yolu aynı yanlışa düşebildiği için farklı model ikinci görüş sağlar.
İki model de yerelse 8 GB VRAM'de her soruda model değiştirme maliyeti vardır.
"""
from cozucu.model_client import gecici_hata
from cozucu.solvers import cot, pal
from cozucu.verifiers.guven import guven_hesapla
from cozucu.verifiers.uzlasma import uzlasiyor_mu
from cozucu.verifiers.yerine_koyma import kontrol


def final_sec(cot_cevap: float | None, pal_cevap: float | None, uzlasma: bool,
              dogrulama: dict | None) -> float | None:
    if uzlasma:
        return cot_cevap
    for aday in (cot_cevap, pal_cevap):
        if kontrol(aday, dogrulama) is True:
            return aday
    return cot_cevap if cot_cevap is not None else pal_cevap


def modelleri_ayir(model: str) -> tuple[str, str]:
    """'a|b' → (CoT modeli, PAL modeli); tek ad → aynı model ikisi için."""
    if "|" in model:
        cot_model, pal_model = (m.strip() for m in model.split("|", 1))
        return cot_model, pal_model
    return model, model


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    dogrulama = (ornek or {}).get("dogrulama")
    cot_model, pal_model = modelleri_ayir(model)
    c = cot.coz(cot_model, soru, ornek)
    p = pal.coz(pal_model, soru, ornek)

    cot_t, pal_t = bool(c.get("tanimsiz")), bool(p.get("tanimsiz"))
    tanimsiz = cot_t or (pal_t and c["tahmin"] is None)
    if cot_t or pal_t:
        uzlasma = cot_t and pal_t
        tahmin = None if tanimsiz else final_sec(c["tahmin"], p["tahmin"], False, dogrulama)
    else:
        uzlasma = uzlasiyor_mu(c["tahmin"], p["tahmin"])
        tahmin = final_sec(c["tahmin"], p["tahmin"], uzlasma, dogrulama)

    yerine_koyma = kontrol(tahmin, dogrulama)
    guven, guven_skoru = guven_hesapla(
        uzlasma=uzlasma,
        yerine_koyma=yerine_koyma,
        pal_hatali=p["tahmin"] is None and not pal_t,
        cot_cevabi_var=c["tahmin"] is not None or cot_t,
        dogrulama_var=bool(dogrulama),
    )
    hatalar = [h for h in (c["hata"], p["hata"]) if h]
    # Bir kısım geçici hatayla (bağlantı, zaman aşımı, boş yanıt) düştüyse sonuç eksiktir: yeniden denensin
    gecici = [h for h in hatalar if gecici_hata(h)]
    sonuc = {
        "tahmin": tahmin,
        "tanimsiz": tanimsiz,
        "ham_cikti": f"### CoT çözümü\n{c['ham_cikti']}\n\n### PAL çıktısı\n{p['ham_cikti']}",
        "cot_cikti": c["ham_cikti"],
        "sure_sn": round(c["sure_sn"] + p["sure_sn"], 2),
        "token": c["token"] + p["token"],
        "girdi_token": c.get("girdi_token", 0) + p.get("girdi_token", 0),
        "hata": gecici[0] if gecici else (hatalar[0] if len(hatalar) == 2 else None),
        "kod": p["kod"],
        "kod_hatasi": p["kod_hatasi"],
        "kod_ciktisi": p["kod_ciktisi"],
        "ara_degerler": p.get("ara_degerler", []),
        "duzeltme": p.get("duzeltme", False),
        "cot_cevap": c["tahmin"],
        "pal_cevap": p["tahmin"],
        "cot_tanimsiz": cot_t,
        "pal_tanimsiz": pal_t,
        "uzlasma": uzlasma,
        "yerine_koyma": yerine_koyma,
        "guven": guven,
        "guven_skoru": guven_skoru,
    }
    if cot_model != pal_model:
        sonuc.update(cot_model=cot_model, pal_model=pal_model)
    return sonuc
