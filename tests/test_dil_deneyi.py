"""Dil deneyi: İngilizce prompt şablonları, İngilizce set, --dil en parçaları ve iki dilin karşılaştırılması."""
import json

import pandas as pd
import pytest

from cozucu import ayarlar
from cozucu.solvers import promptlar
from cozucu.solvers.promptlar import COT, PAL, PAL_DUZELTME, ZERO_SHOT, doldur
from cozucu.verifiers.kod_calistir import calistir as kod_calistir
from cozucu.veri import jsonl_oku
from eval import dil_karsilastir, partlar


def test_turkce_sablonlar_degismedi():
    ayarlar.PROMPT_DILI = "tr"
    m = doldur(COT, "2+3 kaçtır?")
    assert "Soruyu Türkçe olarak adım adım çöz" in m and m.endswith("Soru: 2+3 kaçtır?")
    assert "Örnek 1" in doldur(PAL, "s")


@pytest.mark.parametrize("sablon, beklenen", [
    (ZERO_SHOT, "Give only the numerical answer"), (COT, "Solve the question step by step"),
    (PAL, "Write a Python program"), (PAL_DUZELTME, "raised an error"),
])
def test_ingilizce_sablonlar(sablon, beklenen):
    ayarlar.PROMPT_DILI = "en"
    m = doldur(sablon, "What is 2+3?", kod="x", hata="y")
    assert beklenen in m and m.rstrip().endswith(("What is 2+3?", "y"))
    assert not any(t in m for t in ("Türkçe", "Soru:", "Örnek", "sayı uydurma"))
    if sablon is PAL:
        assert "Example 3" in m and "cevap = positive[0]" in m


def test_ingilizce_tanimsiz_cevaplari_taninir():
    from cozucu.cevap import cevabi_ayikla, tanimsiz_mi
    assert tanimsiz_mi("No such function. \\boxed{UNDEFINED}") and cevabi_ayikla("\\boxed{UNDEFINED}") is None
    assert kod_calistir('cevap = "UNDEFINED"')["tanimsiz"]


def test_ingilizce_set_ayni_sorular(tmp_path):
    from data import ana_set_olustur as aso
    from tests.test_ana_set import excel_yaz, satir
    excel_yaz(tmp_path / "etiketleme_denklem.xlsx",
              [satir(f"d{i}", tr=f"soru {i}", en=f"question {i}", zorluk=["Kolay", "Orta", "Zor"][i % 3]) for i in range(9)])
    tr = aso.ana_set(tmp_path)[0]
    en = aso.ana_set(tmp_path, dil="en")[0]
    assert [k["id"] for k in tr] == [k["id"] for k in en]
    assert all(k["dil"] == "en" and k["soru"].startswith("question") for k in en)
    assert [k["dogru_cevap"] for k in tr] == [k["dogru_cevap"] for k in en]


def ingilizce_set(yol):
    satirlar = [{"id": f"{t}{z}_{i}", "tur": t, "zorluk": z, "zorluk_etiket": {1: "Kolay", 3: "Zor"}[z],
                 "soru": f"question {t} {z} {i}", "dil": "en", "dogru_cevap": 5, "yazim": "standart"}
                for t in ("sozel", "denklem") for z in (1, 3) for i in range(3)]
    yol.write_text("\n".join(json.dumps(s) for s in satirlar), encoding="utf-8")
    return yol


def test_partlar_ingilizce_calisir(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python program" in p else "\\boxed{5}")
    veri, cikti = ingilizce_set(tmp_path / "en.jsonl"), tmp_path / "en_sonuc"
    # öz-tutarlılık yok: 12 soru × 4 yöntem, ikinci aşamada yeni soru yok
    assert partlar.main(["hepsi", "--dil", "en", "--model", "qwen3.5:4b", "--veri", str(veri), "--cikti", str(cikti)]) == 48
    istemler = [c["messages"][-1]["content"] for c in sahte_ollama.cagrilar]
    assert istemler and all("Question:" in m and "Soru:" not in m for m in istemler)
    kayit = [k for d in cikti.glob("*.jsonl") for k in jsonl_oku(d)]
    assert {k["yontem"] for k in kayit} == {"zero_shot", "cot", "pal", "pal_dogrulama"}
    assert all(k["ayarlar"]["prompt_dili"] == "en" and k["dil"] == "en" for k in kayit)


def test_partlar_dil_uyusmazligini_reddeder(tmp_path):
    from tests.test_partlar import kucuk_set
    veri = kucuk_set(tmp_path / "tr.jsonl")  # dil alanı yok → Türkçe sayılır
    with pytest.raises(SystemExit):
        partlar.main(["hepsi", "--dil", "en", "--veri", str(veri), "--cikti", str(tmp_path / "x")])


def test_dil_karsilastir(tmp_path):
    def yaz(klasor, dogrular):
        klasor.mkdir()
        satirlar = [{"id": f"s{i}", "model": "m", "yontem": "cot", "tur": "sozel", "zorluk": 1 + i % 3,
                     "dogru_mu": d, "tahmin": 1, "dogru_cevap": 1, "ham_cikti": "x"} for i, d in enumerate(dogrular)]
        (klasor / "k.jsonl").write_text("\n".join(json.dumps(s) for s in satirlar), encoding="utf-8")
    yaz(tmp_path / "tr", [True, False, False, True, False, False])
    yaz(tmp_path / "en", [True, True, True, True, True, False])
    t = dil_karsilastir.dil_karsilastir(tmp_path / "tr", tmp_path / "en", tmp_path / "c")
    o = t["dil_ozet"].iloc[0]
    assert o["n"] == 6 and o["turkce"] == pytest.approx(33.3) and o["ingilizce"] == pytest.approx(83.3)
    assert o["yalniz_en_dogru"] == 3 and o["yalniz_tr_dogru"] == 0
    assert (tmp_path / "c" / "dil_cubuk.png").exists() and set(t["dil_zorluk"]["zorluk"]) == {"Kolay", "Orta", "Zor"}
