import json

import pandas as pd
import pytest

from cozucu import model_client
from cozucu.ayarlar import GSM8K_TR_V02, PILOT_SET
from cozucu.veri import ham_cevap, jsonl_oku, ornekleri_yukle, sutun_bul


def test_sutun_bul_adaylardan():
    df = pd.DataFrame({"Problem": ["a"], "Answer": ["1"]})
    assert sutun_bul(df, "soru") == "Problem"
    assert sutun_bul(df, "cevap") == "Answer"
    assert sutun_bul(pd.DataFrame({"z": [1]}), "soru") is None


@pytest.mark.parametrize("metin, beklenen", [
    ("işlem...\n#### 72", 72), ("#### 1,000", 1000), (5, 5), ("12", 12), (None, None),
])
def test_ham_cevap(metin, beklenen):
    assert ham_cevap(metin) == beklenen


def test_jsonl_oku_bozuk_satiri_atlar(tmp_path):
    yol = tmp_path / "a.jsonl"
    yol.write_text('{"a": 1}\n{"a": 2\n\n{"a": 3}\n', encoding="utf-8")
    assert jsonl_oku(yol) == [{"a": 1}, {"a": 3}]


def test_ham_jsonl_pilot_formatina_cevrilir(tmp_path):
    klasor = tmp_path / "ornek_set"
    klasor.mkdir()
    (klasor / "test.jsonl").write_text(
        json.dumps({"question": "2+2?", "answer": "#### 4"}) + "\n", encoding="utf-8")
    ornek = ornekleri_yukle(klasor)[0]
    assert ornek["soru"] == "2+2?" and ornek["dogru_cevap"] == 4 and ornek["kaynak"] == "ornek_set"


@pytest.mark.skipif(not PILOT_SET.exists(), reason="pilot_test.jsonl yok")
def test_pilot_seti_oldugu_gibi_yuklenir():
    ornekler = ornekleri_yukle(PILOT_SET)
    assert len(ornekler) == 100 and ornekler[0]["id"] == "gsm_0001"


@pytest.mark.skipif(not GSM8K_TR_V02.exists(), reason="gsm8k_tr_v02 indirilmemiş")
def test_gsm8k_klasoru_yuklenir():
    ornekler = ornekleri_yukle(GSM8K_TR_V02.parent.parent)
    assert len(ornekler) == 1317 and ornekler[0]["dogru_cevap"] == 18


def test_model_listesi_gomme_modellerini_cikarir(sahte_ollama):
    assert model_client.modelleri_listele() == ["gemma4:e4b", "qwen3.5:4b"]


def test_model_listesi_ollama_kapaliyken_bos(sahte_ollama):
    sahte_ollama.kapali = True
    assert model_client.modelleri_listele() == []


def test_uret_hatalari_sozlukte_doner(sahte_ollama):
    sahte_ollama.zaman_asimi = True
    sonuc = model_client.uret("qwen3.5:4b", "soru")
    assert sonuc["metin"] == "" and "Zaman aşımı" in sonuc["hata"]
    sahte_ollama.zaman_asimi, sahte_ollama.kapali = False, True
    assert "bağlanılamadı" in model_client.uret("qwen3.5:4b", "soru")["hata"]


def test_uret_govdesi(sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "\\boxed{5}")
    sonuc = model_client.uret("qwen3.5:4b", "2+3?", sicaklik=0.7, tohum=7)
    govde = sahte_ollama.cagrilar[0]
    assert sonuc["metin"] == "\\boxed{5}" and sonuc["hata"] is None and sonuc["token"] == 1
    assert govde["options"] == {"temperature": 0.7, "seed": 7, "num_predict": 4096}
    assert govde["think"] is False and govde["stream"] is False
