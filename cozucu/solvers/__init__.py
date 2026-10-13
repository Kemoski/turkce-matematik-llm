"""
Çözüm yöntemleri. Her biri aynı arayüzü uygular:

    coz(model: str, soru: str, ornek: dict | None = None) -> dict
      en az: tahmin, tanimsiz, ham_cikti, sure_sn, token, girdi_token, hata
      yönteme göre: kod, kod_hatasi, ara_degerler, cot_cevap, pal_cevap, oy_dagilimi,
                    uzlasma, yerine_koyma, guven, guven_skoru

Arayüz ve deney betiği yöntemi YONTEMLER sözlüğünden seçer. ayarlar.ON_KONTROL açıksa her
yöntemden önce kural tabanlı ön kontrol çalışır (cozucu/on_kontrol.py); soru bariz biçimde
çözülemezse model çağrılmaz.
"""
from functools import wraps

from cozucu import ayarlar
from cozucu.on_kontrol import kontrol_et, on_kontrol_sonucu
from cozucu.solvers import cot, cot_sc, pal, pal_dogrulama, zero_shot


def on_kontrollu(coz):
    @wraps(coz)
    def sarili(model: str, soru: str, ornek: dict | None = None) -> dict:
        if ayarlar.ON_KONTROL:
            mesaj = kontrol_et(soru)
            if mesaj:
                return on_kontrol_sonucu(mesaj)
        return coz(model, soru, ornek)
    return sarili


YONTEMLER = {
    "zero_shot": on_kontrollu(zero_shot.coz),
    "cot": on_kontrollu(cot.coz),
    "cot_sc": on_kontrollu(cot_sc.coz),
    "pal": on_kontrollu(pal.coz),
    "pal_dogrulama": on_kontrollu(pal_dogrulama.coz),
}
