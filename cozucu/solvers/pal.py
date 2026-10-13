"""
PAL (Gao vd. 2023): model hesabı kendisi yapmaz, soruyu çözen Python kodu yazar;
kod sandbox'ta çalışır ve sonuç `cevap` değişkeninden okunur.

Kod hata verirse (ayarlar.PAL_DUZELTME açıksa) hata mesajı modele geri verilip kod bir kez
düzelttirilir. Bu, yorumlayıcıdan gelen dış geri bildirime dayalı bir düzeltmedir; modelin
kendi cevabını "gözden geçirmesi" değildir (Huang vd. 2024'ün eleştirdiği öz-düzeltme).
1 model çağrısı, hata varsa 2.
"""
from cozucu import ayarlar
from cozucu.model_client import uret
from cozucu.solvers.promptlar import PAL, PAL_DUZELTME, doldur
from cozucu.verifiers.kod_calistir import calistir, kod_ayikla


def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    yanit = uret(model, doldur(PAL, soru))
    if yanit["hata"]:
        return {"tahmin": None, "tanimsiz": False, "ham_cikti": "", "sure_sn": yanit["sure_sn"],
                "token": 0, "girdi_token": 0, "hata": yanit["hata"], "kod": None, "kod_hatasi": None,
                "kod_ciktisi": "", "ara_degerler": [], "duzeltme": False, "ilk_kod_hatasi": None}

    kod = kod_ayikla(yanit["metin"])
    calisma = calistir(kod)
    ham, sure, token, girdi = yanit["metin"], yanit["sure_sn"], yanit["token"], yanit["girdi_token"]
    ilk_hata, duzeltme = calisma["hata"], False

    if calisma["hata"] and kod and ayarlar.PAL_DUZELTME:
        duzeltme = True
        ikinci = uret(model, doldur(PAL_DUZELTME, soru, kod=kod, hata=calisma["hata"]))
        sure, token, girdi = sure + ikinci["sure_sn"], token + ikinci["token"], girdi + ikinci["girdi_token"]
        if not ikinci["hata"]:
            yeni_kod = kod_ayikla(ikinci["metin"])
            if yeni_kod:
                kod, calisma = yeni_kod, calistir(yeni_kod)
                ham += "\n\n--- Düzeltme (ilk kod hata verdi: " + ilk_hata + ") ---\n" + ikinci["metin"]

    return {
        "tahmin": calisma["cevap"],
        "tanimsiz": calisma["tanimsiz"],
        "ham_cikti": ham,
        "sure_sn": round(sure, 2),
        "token": token,
        "girdi_token": girdi,
        "hata": None,
        "kod": kod,
        "kod_hatasi": calisma["hata"],
        "kod_ciktisi": calisma["cikti"],
        "ara_degerler": calisma["ara_degerler"],
        "duzeltme": duzeltme,
        "ilk_kod_hatasi": ilk_hata,
    }
