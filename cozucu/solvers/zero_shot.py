"""Zero-shot: akıl yürütme istenmeden doğrudan cevap (baseline). 1 model çağrısı."""
from cozucu.cevap import cevabi_ayikla
from cozucu.model_client import uret
from cozucu.solvers.promptlar import ZERO_SHOT, doldur


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    yanit = uret(model, doldur(ZERO_SHOT, soru))
    return {
        "tahmin": cevabi_ayikla(yanit["metin"]),
        "ham_cikti": yanit["metin"],
        "sure_sn": yanit["sure_sn"],
        "token": yanit["token"],
        "hata": yanit["hata"],
    }
