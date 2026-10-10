"""
PAL + doğrulama: aynı soru CoT ve PAL ile bağımsız çözülür, sonra modelden bağımsız
kontroller uygulanır (uzlaşma, yerine koyma) ve güven skoru üretilir. 2 model çağrısı.

Final cevap seçimi (CLAUDE.md §7.2-5):
  uzlaşma varsa ortak cevap → yoksa yerine koymayı geçen cevap → o da yoksa PAL cevabı
  (PAL hata verdiyse CoT cevabı).
"""
from cozucu.solvers import cot, pal
from cozucu.verifiers.guven import guven_hesapla
from cozucu.verifiers.uzlasma import uzlasiyor_mu
from cozucu.verifiers.yerine_koyma import kontrol


def final_sec(cot_cevap: float | None, pal_cevap: float | None, uzlasma: bool,
              dogrulama: dict | None) -> float | None:
    if uzlasma:
        return pal_cevap
    for aday in (pal_cevap, cot_cevap):
        if kontrol(aday, dogrulama) is True:
            return aday
    return pal_cevap if pal_cevap is not None else cot_cevap


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    dogrulama = (ornek or {}).get("dogrulama")
    c = cot.coz(model, soru, ornek)
    p = pal.coz(model, soru, ornek)

    uzlasma = uzlasiyor_mu(c["tahmin"], p["tahmin"])
    tahmin = final_sec(c["tahmin"], p["tahmin"], uzlasma, dogrulama)
    yerine_koyma = kontrol(tahmin, dogrulama)
    guven, guven_skoru = guven_hesapla(
        uzlasma=uzlasma,
        yerine_koyma=yerine_koyma,
        pal_hatali=p["tahmin"] is None,
        cot_cevabi_var=c["tahmin"] is not None,
        dogrulama_var=bool(dogrulama),
    )
    hatalar = [h for h in (c["hata"], p["hata"]) if h]
    return {
        "tahmin": tahmin,
        "ham_cikti": f"### CoT çözümü\n{c['ham_cikti']}\n\n### PAL çıktısı\n{p['ham_cikti']}",
        "cot_cikti": c["ham_cikti"],
        "sure_sn": round(c["sure_sn"] + p["sure_sn"], 2),
        "token": c["token"] + p["token"],
        "hata": hatalar[0] if len(hatalar) == 2 else None,
        "kod": p["kod"],
        "kod_hatasi": p["kod_hatasi"],
        "kod_ciktisi": p["kod_ciktisi"],
        "cot_cevap": c["tahmin"],
        "pal_cevap": p["tahmin"],
        "uzlasma": uzlasma,
        "yerine_koyma": yerine_koyma,
        "guven": guven,
        "guven_skoru": guven_skoru,
    }
