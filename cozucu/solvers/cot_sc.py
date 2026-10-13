"""
Öz-tutarlılık (CoT-SC, Wang vd. 2023): CoT'yi m kez 0.7 sıcaklıkla çöz, çoğunluk oyunu al.
Oy oranı (en çok oy / m) bir güven göstergesidir.
"""
from cozucu.ayarlar import COT_SC_M, COT_SC_SICAKLIK, TOHUM
from cozucu.cevap import cevabi_ayikla, esit_mi, tanimsiz_mi
from cozucu.model_client import uret_n
from cozucu.solvers.promptlar import COT, doldur
from cozucu.verifiers.guven import oy_guveni


def cogunluk(cevaplar: list[float | None]) -> tuple[float | None, list[tuple[float, int]]]:
    """
    Toleranslı eşitlikle gruplayıp çoğunluğu döndürür. None oylar sayılmaz.
    Eşitlikte ilk görülen grup kazanır. Dönüş: (kazanan, [(değer, oy), ...])
    """
    gruplar: list[list] = []  # [temsilci, oy]
    for c in cevaplar:
        if c is None:
            continue
        for g in gruplar:
            if esit_mi(c, g[0]):
                g[1] += 1
                break
        else:
            gruplar.append([c, 1])
    if not gruplar:
        return None, []
    kazanan = max(gruplar, key=lambda g: g[1])  # max eşitlikte ilkini seçer
    return kazanan[0], [(g[0], g[1]) for g in gruplar]


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    yanitlar = uret_n(model, doldur(COT, soru), n=COT_SC_M, sicaklik=COT_SC_SICAKLIK, tohum=TOHUM)
    cevaplar = [cevabi_ayikla(y["metin"]) for y in yanitlar]
    tahmin, dagilim = cogunluk(cevaplar)
    en_cok_oy = max((oy for _, oy in dagilim), default=0)
    # "TANIMSIZ" diyen örnekler de bir oy grubudur; sayısal gruplardan çoksa sonuç tanımsızdır
    tanimsiz_oy = sum(tanimsiz_mi(y["metin"]) for y in yanitlar)
    tanimsiz = tanimsiz_oy > en_cok_oy
    if tanimsiz:
        tahmin, en_cok_oy = None, tanimsiz_oy
    oy_orani = en_cok_oy / COT_SC_M
    guven, guven_skoru = oy_guveni(oy_orani)
    oy_dagilimi = {f"{d:g}": oy for d, oy in dagilim}
    if tanimsiz_oy:
        oy_dagilimi["TANIMSIZ"] = tanimsiz_oy
    hatalar = [y["hata"] for y in yanitlar if y["hata"]]
    return {
        "tahmin": tahmin,
        "tanimsiz": tanimsiz,
        "ham_cikti": "\n\n".join(f"--- Örnek {i} (cevap: {c}) ---\n{y['metin']}"
                                 for i, (y, c) in enumerate(zip(yanitlar, cevaplar), start=1)),
        "sure_sn": round(sum(y["sure_sn"] for y in yanitlar), 2),
        "token": sum(y["token"] for y in yanitlar),
        "girdi_token": sum(y["girdi_token"] for y in yanitlar),
        "hata": hatalar[0] if len(hatalar) == len(yanitlar) else None,
        "ornek_cevaplar": cevaplar,
        "oy_dagilimi": oy_dagilimi,
        "oy_orani": round(oy_orani, 3),
        "guven": guven,
        "guven_skoru": guven_skoru,
    }
