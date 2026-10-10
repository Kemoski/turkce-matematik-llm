"""
Çözüm yöntemleri. Her biri aynı arayüzü uygular:

    coz(model: str, soru: str, ornek: dict | None = None) -> dict
      en az: tahmin, ham_cikti, sure_sn, token, hata
      yönteme göre: kod, kod_hatasi, cot_cevap, pal_cevap, oy_dagilimi,
                    uzlasma, yerine_koyma, guven, guven_skoru

Arayüz ve deney betiği yöntemi YONTEMLER sözlüğünden seçer.
"""
from cozucu.solvers import cot, cot_sc, pal, pal_dogrulama, zero_shot

YONTEMLER = {
    "zero_shot": zero_shot.coz,
    "cot": cot.coz,
    "cot_sc": cot_sc.coz,
    "pal": pal.coz,
    "pal_dogrulama": pal_dogrulama.coz,
}
