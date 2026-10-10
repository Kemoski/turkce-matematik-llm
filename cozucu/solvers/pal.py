"""
PAL (Gao vd. 2023): model hesabı kendisi yapmaz, soruyu çözen Python kodu yazar;
kod sandbox'ta çalışır ve sonuç `cevap` değişkeninden okunur. 1 model çağrısı.
"""
from cozucu.model_client import uret
from cozucu.solvers.promptlar import PAL, doldur
from cozucu.verifiers.kod_calistir import calistir, kod_ayikla


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    yanit = uret(model, doldur(PAL, soru))
    kod = kod_ayikla(yanit["metin"]) if not yanit["hata"] else None
    calisma = calistir(kod) if not yanit["hata"] else {"cevap": None, "hata": None, "cikti": ""}
    return {
        "tahmin": calisma["cevap"],
        "ham_cikti": yanit["metin"],
        "sure_sn": yanit["sure_sn"],
        "token": yanit["token"],
        "hata": yanit["hata"],
        "kod": kod,
        "kod_hatasi": calisma["hata"],
        "kod_ciktisi": calisma["cikti"],
    }
