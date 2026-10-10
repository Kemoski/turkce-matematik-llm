"""Analiz betiği: sentetik sonuç dosyalarıyla tablo, istatistik ve dosya üretimi."""
import json
import random

import pandas as pd
import pytest

from eval import analiz


def sentetik_sonuclar(klasor):
    """2 model × 3 yöntem × 20 soru; pal_dogrulama'da yüksek güven daha çok doğru."""
    rng = random.Random(0)
    for model in ("qwen3.5:4b", "gemma4:e4b"):
        for yontem, oran in (("zero_shot", 0.4), ("cot", 0.7), ("pal_dogrulama", 0.8)):
            dosya = klasor / f"2026-10-10_{model.replace(':', '_')}_{yontem}.jsonl"
            with open(dosya, "w", encoding="utf-8") as f:
                for i in range(20):
                    dogru = rng.random() < oran
                    kayit = {"id": f"s{i}", "model": model, "yontem": yontem,
                             "tur": ["sozel", "fonksiyon", "denklem"][i % 3],
                             "yazim": ["standart", "gayriresmi"][i % 2], "soru": f"soru {i}",
                             "dogru_cevap": 1, "tahmin": 1 if dogru else 2, "dogru_mu": dogru,
                             "ham_cikti": "...", "sure_sn": 2.0 + i % 3, "token": 100}
                    if yontem == "pal_dogrulama":
                        kayit.update(guven="yuksek" if dogru else "dusuk",
                                     guven_skoru=1.0 if dogru else 0.0,
                                     kod_hatasi=None if i % 5 else "ZeroDivisionError", kod="cevap=1")
                    f.write(json.dumps(kayit, ensure_ascii=False) + "\n")


@pytest.mark.parametrize("dogru, n, alt, ust", [
    (50, 100, 0.4038, 0.5962), (100, 100, 0.9630, 1.0), (0, 100, 0.0, 0.0370), (8, 10, 0.4902, 0.9433),
])
def test_wilson_bilinen_degerler(dogru, n, alt, ust):
    a, u = analiz.wilson(dogru, n)
    assert a == pytest.approx(alt, abs=1e-3) and u == pytest.approx(ust, abs=1e-3)


def test_ece_bilinen_degerler():
    # Mükemmel kalibrasyon: skor 1 → hep doğru, skor 0 → hep yanlış
    assert analiz.ece(pd.Series([1.0, 1.0, 0.0, 0.0]), pd.Series([1, 1, 0, 0])) == 0.0
    # Aşırı özgüven: hep 1.0 diyor, yarısı doğru → ECE 0.5
    assert analiz.ece(pd.Series([1.0] * 4), pd.Series([1, 0, 1, 0])) == pytest.approx(0.5)
    # İki kutu: [0.6]→1/2 doğru (|0.6-0.5|=0.1), [0.2]→0/2 doğru (0.2); ağırlık 0.5 → 0.15
    assert analiz.ece(pd.Series([0.6, 0.6, 0.2, 0.2]), pd.Series([1, 0, 0, 0])) == pytest.approx(0.15)


def test_analiz_dosyalari_uretir(tmp_path):
    sentetik_sonuclar(tmp_path)
    tablolar = analiz.analiz_et(tmp_path)
    cikti = tmp_path / "analiz"
    for ad in ("ozet", "kirilim_tur", "kirilim_yazim", "guven_gruplari", "ece"):
        assert (cikti / f"{ad}.csv").exists()
    for png in ("dogruluk_cubuk", "kirilim_tur", "kirilim_yazim", "guven_dogruluk", "kalibrasyon",
                "sure_dogruluk", "sure_dagilimi", "token"):
        assert (cikti / f"{png}.png").stat().st_size > 5000, png
    assert (tmp_path / "hatalar.csv").exists()

    ozet = tablolar["ozet"]
    assert len(ozet) == 6 and set(ozet["n"]) == {20}
    assert list(ozet[ozet["model"] == "gemma4:e4b"]["yontem"]) == ["zero_shot", "cot", "pal_dogrulama"]
    assert (ozet["ga_alt"] <= ozet["dogruluk"]).all() and (ozet["dogruluk"] <= ozet["ga_ust"]).all()
    pal = ozet[ozet["yontem"] == "pal_dogrulama"]
    assert (pal["kod_hata_orani"] == 20.0).all() and ozet[ozet["yontem"] == "cot"]["kod_hata_orani"].isna().all()

    assert set(tablolar["kirilim_tur"].columns) >= {"sozel", "fonksiyon", "denklem"}
    gg = tablolar["guven_gruplari"]
    assert set(gg[gg["guven"] == "yuksek"]["dogruluk"]) == {100.0}
    assert (tablolar["ece"]["ece"] == 0.0).all()

    yanlis = pd.read_csv(tmp_path / "hatalar.csv")
    assert len(yanlis) == (ozet["n"] - ozet["dogru"]).sum()


def test_mukerrer_kayitta_sonuncusu_gecerli(tmp_path):
    satir = {"id": "a", "model": "m", "yontem": "cot", "dogru_mu": False, "sure_sn": 1, "token": 1}
    with open(tmp_path / "x.jsonl", "w", encoding="utf-8") as f:
        f.write(json.dumps(satir) + "\n" + json.dumps({**satir, "dogru_mu": True}) + "\n")
    df = analiz.yukle(tmp_path)
    assert len(df) == 1 and bool(df["dogru_mu"].iloc[0]) is True


def test_guven_bilgisi_olmayan_sonuclarda_ilgili_grafikler_atlanir(tmp_path):
    satir = {"id": "a", "model": "m", "yontem": "cot", "tur": "sozel", "yazim": "standart",
             "dogru_mu": True, "sure_sn": 1.0, "token": 10}
    (tmp_path / "x.jsonl").write_text(json.dumps(satir) + "\n", encoding="utf-8")
    df = analiz.yukle(tmp_path)
    figurler = analiz.grafikler(df, analiz.tablolari_hesapla(df))
    assert "guven_dogruluk" not in figurler and "kalibrasyon" not in figurler
    assert {"dogruluk_cubuk", "kirilim_tur", "sure_dagilimi", "token"} <= figurler.keys()


def test_bos_klasor_hata_verir(tmp_path):
    with pytest.raises(FileNotFoundError):
        analiz.yukle(tmp_path)
