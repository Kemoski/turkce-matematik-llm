import pytest

from cozucu.verifiers.guven import guven_hesapla, oy_guveni


@pytest.mark.parametrize("uzlasma, yk, pal_hatali, cot_var, dogrulama_var, etiket, skor", [
    # yüksek: uzlaşma + yerine koyma geçti
    (True, True, False, True, True, "yuksek", 1.0),
    # yüksek: serbest soru, uzlaşma var (yerine koyma beklenmiyor)
    (True, None, False, True, False, "yuksek", 1.0),
    # orta: uzlaşma var ama test setinde beklenen yerine koyma yapılamadı
    (True, None, False, True, True, "orta", 1.0),
    # orta: PAL hata verdi, CoT cevabı var → skor CoT taban güveni (0,85), u = 0 değil
    (False, None, True, True, False, "orta", 0.85),
    (False, True, True, True, True, "orta", 0.91),
    # düşük: CoT ve PAL farklı
    (False, None, False, True, False, "dusuk", 0.0),
    # düşük: yerine koyma başarısız (uzlaşsalar bile)
    (True, False, False, True, True, "dusuk", 0.6),
    (False, False, True, True, True, "dusuk", 0.51),
    # düşük: hiçbir cevap yok
    (False, None, True, False, False, "dusuk", 0.0),
    # uzlaşma yok ama seçilen cevap yerine koymayı geçti
    (False, True, False, True, True, "dusuk", 0.4),
])
def test_guven_hesapla(uzlasma, yk, pal_hatali, cot_var, dogrulama_var, etiket, skor):
    assert guven_hesapla(uzlasma, yk, pal_hatali, cot_var, dogrulama_var) == (etiket, skor)


@pytest.mark.parametrize("oran, etiket", [(1.0, "yuksek"), (2 / 3, "orta"), (1 / 3, "dusuk"), (0, "dusuk")])
def test_oy_guveni(oran, etiket):
    assert oy_guveni(oran)[0] == etiket
