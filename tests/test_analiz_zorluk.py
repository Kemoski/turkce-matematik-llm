"""Zorluk analizi: model özeti, soru matrisi, McNemar ve zorluk grafikleri (sentetik v2 sonuçları)."""
import json

import pandas as pd
import pytest

from eval import analiz

MODELLER = ("gemma4:e4b", "qwen3.5:4b", "bulut-model:cloud")


def v2_sonuclari(klasor):
    """3 model × 2 yöntem × 50 soru (her zorlukta 10); zorluk arttıkça doğruluk düşer."""
    for m_i, model in enumerate(MODELLER):
        for yontem in ("zero_shot", "cot"):
            with open(klasor / f"x_{m_i}_{yontem}.jsonl", "w", encoding="utf-8") as f:
                for i in range(50):
                    zorluk = i // 10 + 1
                    # bulut modeli her şeyi bilir; diğerleri zorluk ≥ 4 - m_i'de yanılır
                    dogru = m_i == 2 or zorluk < 4 - (yontem == "zero_shot") + m_i
                    f.write(json.dumps({
                        "id": f"q{i:02d}", "model": model, "yontem": yontem, "zorluk": zorluk,
                        "tur": "sozel" if i % 2 else "fonksiyon", "alt_tur": "sozel" if i % 2 else "deger",
                        "derece": None if i % 2 else 1, "yazim": "standart", "soru": f"soru {i}",
                        "dogru_cevap": 1, "tahmin": 1 if dogru else 2, "dogru_mu": dogru,
                        "sure_sn": 2.0 + zorluk, "token": 50}) + "\n")


@pytest.fixture
def df(tmp_path):
    v2_sonuclari(tmp_path)
    return analiz.yukle(tmp_path)


@pytest.mark.parametrize("a, b, beklenen", [
    ([1, 1, 1, 1, 0], [1, 1, 1, 1, 0], (0, 0, 1.0)),       # fark yok
    ([1] * 10, [0] * 10, (10, 0, 2 / 2 ** 10)),             # 10-0: p = 2 × 0,5^10
    ([1, 1, 1, 0, 0], [0, 0, 1, 1, 0], (2, 1, 1.0)),       # 2-1: anlamsız
])
def test_mcnemar_bilinen_degerler(a, b, beklenen):
    sonuc = analiz.mcnemar_p(pd.Series(a).astype(bool), pd.Series(b).astype(bool))
    assert sonuc[:2] == beklenen[:2] and sonuc[2] == pytest.approx(beklenen[2])


def test_model_ozeti(df):
    oz = analiz.model_ozeti(df)
    assert len(oz) == 3 * 2 * 5 and set(oz["n"]) == {10}
    bulut = oz[(oz["model"] == "bulut-model:cloud") & (oz["yontem"] == "cot")]
    assert list(bulut["dogruluk"]) == [100.0] * 5
    gemma = oz[(oz["model"] == "gemma4:e4b") & (oz["yontem"] == "cot")].sort_values("zorluk")
    assert list(gemma["dogruluk"]) == [100.0, 100.0, 100.0, 0.0, 0.0]
    assert gemma["toplam_sure_dk"].iloc[0] == pytest.approx(10 * 3.0 / 60, abs=0.05)


def test_soru_matrisi(df):
    m = analiz.soru_matrisi(df)
    assert len(m) == 50 and list(m["zorluk"]) == sorted(m["zorluk"])
    assert "gemma4:e4b / cot doğru" in m.columns and "qwen3.5:4b / zero_shot süre" in m.columns
    assert m["çözen_sayısı"].max() == 6 and m["çözen_sayısı"].min() == 2


def test_mcnemar_tablosu(df):
    t = analiz.mcnemar_tablosu(df)
    satir = t[(t["yontem"] == "cot") & (t["zorluk"] == "tümü") & (t["model_a"] == "bulut-model:cloud")
              & (t["model_b"] == "gemma4:e4b")].iloc[0]
    assert (satir["yalniz_a_dogru"], satir["yalniz_b_dogru"]) == (20, 0) and satir["anlamli_0.05"]
    assert set(t["zorluk"]) == {"tümü", 1, 2, 3, 4, 5}


def test_v2_analizi_dosyalari_uretir(tmp_path):
    v2_sonuclari(tmp_path)
    tablolar = analiz.analiz_et(tmp_path)
    cikti = tmp_path / "analiz"
    for ad in ("kirilim_zorluk", "kirilim_alt_tur", "model_ozeti", "mcnemar", "soru_matrisi"):
        assert ad in tablolar and (cikti / f"{ad}.csv").exists()
    for png in ("zorluk_egrisi", "kirilim_alt_tur", "soru_haritasi"):
        assert (cikti / f"{png}.png").stat().st_size > 5000, png


def test_supheli_etiketler():
    satirlar = []
    for i, tahmin in enumerate([9, 9, 9, 7, None]):  # 3/5 model 9'da birleşiyor, etiket 7
        satirlar.append({"id": "a", "model": f"m{i}", "yontem": "cot", "soru": "s", "dogru_cevap": 7,
                         "tahmin": tahmin, "dogru_mu": tahmin == 7})
    for i, tahmin in enumerate([5, 5, 6, 5, 5]):  # çoğunluk etiketle aynı → şüpheli değil
        satirlar.append({"id": "b", "model": f"m{i}", "yontem": "cot", "soru": "s", "dogru_cevap": 5,
                         "tahmin": tahmin, "dogru_mu": tahmin == 5})
    t = analiz.supheli_etiketler(pd.DataFrame(satirlar))
    assert list(t["id"]) == ["a"]
    assert (t.iloc[0]["ortak_cevap"], t.iloc[0]["oy"], t.iloc[0]["pay"], t.iloc[0]["etiketi_bulan"]) == (9, 3, 0.6, 1)


def test_tuzaklar_dogruluga_karismaz_ve_ayri_raporlanir(tmp_path):
    satirlar = []
    for i in range(4):  # 4 tuzak: 3'ü yakalandı
        satirlar.append({"id": f"t{i}", "model": "m", "yontem": "cot", "tur": "tuzak",
                         "alt_tur": "eksik_bilgi" if i < 2 else "celiski", "dogru_mu": i < 3,
                         "tanimsiz": i < 3, "sure_sn": 1, "token": 1})
    for i in range(10):  # 10 normal: 8 doğru, 1 yanlış alarm
        satirlar.append({"id": f"n{i}", "model": "m", "yontem": "cot", "tur": "sozel", "dogru_mu": i < 8,
                         "tanimsiz": i == 9, "sure_sn": 1, "token": 1})
    (tmp_path / "x.jsonl").write_text("\n".join(json.dumps(s) for s in satirlar) + "\n", encoding="utf-8")
    tablolar = analiz.analiz_et(tmp_path)
    assert tablolar["ozet"].iloc[0]["n"] == 10 and tablolar["ozet"].iloc[0]["dogruluk"] == 80.0
    t = tablolar["tanimsiz_tespiti"].iloc[0]
    assert (t["tuzak_n"], t["yakalanan"], t["yakalama_orani"]) == (4, 3, 75.0)
    assert (t["normal_n"], t["yanlis_alarm"], t["yanlis_alarm_orani"]) == (10, 1, 10.0)
    assert (t["yakalanan_eksik_bilgi"], t["yakalanan_celiski"]) == ("2/2", "1/2")


def test_pilot_sonuclarinda_zorluk_ciktilari_yok(tmp_path):
    (tmp_path / "x.jsonl").write_text(json.dumps(
        {"id": "a", "model": "m", "yontem": "cot", "dogru_mu": True, "sure_sn": 1, "token": 1}) + "\n",
        encoding="utf-8")
    tablolar = analiz.analiz_et(tmp_path)
    assert "model_ozeti" not in tablolar and not (tmp_path / "analiz" / "zorluk_egrisi.png").exists()
