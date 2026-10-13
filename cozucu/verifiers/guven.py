"""
Kural tabanlı güven skoru (CLAUDE.md §7.2-4).

Etiket:
  yuksek: CoT ve PAL uzlaşıyor ve (varsa) yerine koyma geçiyor.
  orta:   uzlaşma var ama yerine koyma yapılamadı, ya da PAL hata verdi ve CoT cevabı var.
  dusuk:  CoT ile PAL farklı veya yerine koyma başarısız → arayüzde "Emin değilim".

Sayısal skor (ECE için): 0.6*u + 0.4*yerine_koyma_gecti; yerine koyma yoksa skor = u.
İstisna: PAL hata verdiyse uzlaşma ölçülemez; u = 0 saymak yerine CoT'nin taban güveni
(ayarlar.COT_TABAN_GUVEN) kullanılır. Pilot deneyde bu "orta" grubun cevapları %95–100 doğruydu
ama eski formül 0 veriyordu; kalibrasyon hatası (ECE) bu yüzden şişiyordu.
"""
from cozucu import ayarlar

YUKSEK, ORTA, DUSUK = "yuksek", "orta", "dusuk"


def guven_hesapla(uzlasma: bool, yerine_koyma: bool | None, pal_hatali: bool,
                  cot_cevabi_var: bool, dogrulama_var: bool) -> tuple[str, float]:
    """
    yerine_koyma: True/False = test yapıldı ve geçti/kaldı; None = yapılmadı veya yapılamadı.
    dogrulama_var: soruda `dogrulama` alanı var mı (serbest sorularda yok).
    """
    pal_yok_cot_var = pal_hatali and cot_cevabi_var and not uzlasma
    u = ayarlar.COT_TABAN_GUVEN if pal_yok_cot_var else (1.0 if uzlasma else 0.0)
    skor = u if yerine_koyma is None else 0.6 * u + 0.4 * float(yerine_koyma)

    if yerine_koyma is False:
        etiket = DUSUK
    elif uzlasma:
        # Serbest soruda yerine koyma hiç beklenmez; test setinde beklenip yapılamadıysa orta.
        etiket = YUKSEK if (yerine_koyma or not dogrulama_var) else ORTA
    elif pal_yok_cot_var:
        etiket = ORTA
    else:
        etiket = DUSUK
    return etiket, round(skor, 3)


def oy_guveni(oy_orani: float) -> tuple[str, float]:
    """CoT-SC için oy oranından güven: oybirliği yüksek, çoğunluk orta, dağınık oy düşük."""
    if oy_orani >= 0.999:
        return YUKSEK, round(oy_orani, 3)
    if oy_orani > 0.5:
        return ORTA, round(oy_orani, 3)
    return DUSUK, round(oy_orani, 3)
