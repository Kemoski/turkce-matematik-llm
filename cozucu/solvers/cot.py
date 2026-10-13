"""Düşünce zinciri (CoT): model soruyu adım adım çözer (Wei vd. 2022; Kojima vd. 2022). 1 model çağrısı."""
from cozucu.cevap import cevabi_ayikla, tanimsiz_mi
from cozucu.model_client import uret
from cozucu.solvers.promptlar import COT, doldur


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    yanit = uret(model, doldur(COT, soru))
    return {
        "tahmin": cevabi_ayikla(yanit["metin"]),
        "tanimsiz": tanimsiz_mi(yanit["metin"]),
        "ham_cikti": yanit["metin"],
        "sure_sn": yanit["sure_sn"],
        "token": yanit["token"],
        "girdi_token": yanit["girdi_token"],
        "hata": yanit["hata"],
    }
