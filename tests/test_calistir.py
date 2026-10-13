"""Deney betiği: sahte Ollama ile --n 5, kaldığı yerden devam ve hata dayanıklılığı."""
import json

import pytest

from cozucu.ayarlar import PILOT_SET
from cozucu.veri import jsonl_oku
from eval import calistir as deney

pytestmark = pytest.mark.skipif(not PILOT_SET.exists(), reason="pilot_test.jsonl yok")


def kayitlar(klasor):
    return [k for d in sorted(klasor.glob("*.jsonl")) for k in jsonl_oku(d)]


def test_n5_calisir_ve_dogru_kayit_uretir(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "\\boxed{33}")
    yazilan = deney.main(["--model", "qwen3.5:4b", "--yontem", "cot", "--n", "5",
                          "--cikti", str(tmp_path)])
    assert yazilan == 5
    dosyalar = list(tmp_path.glob("*.jsonl"))
    assert len(dosyalar) == 1 and dosyalar[0].name.endswith("_qwen3.5_4b_cot.jsonl")
    k = kayitlar(tmp_path)
    assert [r["id"] for r in k] == ["gsm_0001", "gsm_0002", "gsm_0003", "gsm_0004", "gsm_0005"]
    zorunlu = {"id", "model", "yontem", "tur", "yazim", "soru", "dogru_cevap", "tahmin", "dogru_mu",
               "ham_cikti", "kod", "kod_hatasi", "cot_cevap", "pal_cevap", "uzlasma", "yerine_koyma",
               "guven", "guven_skoru", "sure_sn", "token", "zaman", "ayarlar"}
    assert zorunlu <= k[0].keys()
    assert k[0]["tahmin"] == 33 and k[0]["ayarlar"]["prompt_surumu"] == "v1"


def test_ikinci_calistirma_bir_sey_yazmaz(sahte_ollama, tmp_path):
    args = ["--model", "qwen3.5:4b", "--yontem", "zero_shot,cot", "--n", "5", "--cikti", str(tmp_path)]
    assert deney.main(args) == 10
    cagri = len(sahte_ollama.cagrilar)
    assert deney.main(args) == 0
    assert len(sahte_ollama.cagrilar) == cagri  # hiç model çağrısı yapılmadı


def test_yarida_kesilince_kaldigi_yerden_devam(sahte_ollama, tmp_path):
    sahte_ollama.yanitla(lambda p, g: "\\boxed{1}")
    args = ["--model", "qwen3.5:4b", "--yontem", "cot", "--cikti", str(tmp_path)]
    deney.main(args + ["--n", "2"])  # 2 soru yazıldı, sonra "laptop kapandı"
    # Yarım yazılmış son satırı da taklit et
    dosya = next(tmp_path.glob("*.jsonl"))
    with open(dosya, "a", encoding="utf-8") as f:
        f.write('{"id": "gsm_0003", "model": "qwen3.5:4b", "yon')
    assert deney.main(args + ["--n", "5"]) == 3
    idler = [k["id"] for k in kayitlar(tmp_path)]
    assert sorted(idler) == ["gsm_0001", "gsm_0002", "gsm_0003", "gsm_0004", "gsm_0005"]


def test_ollama_kapaliyken_durur_ve_sonra_devam_eder(sahte_ollama, tmp_path, capsys):
    args = ["--model", "qwen3.5:4b", "--yontem", "cot", "--n", "5", "--cikti", str(tmp_path)]
    sahte_ollama.kapali = True
    assert deney.main(args) == 3  # 3 ardışık bağlantı hatasında durur
    assert "deney durduruldu" in capsys.readouterr().out
    sahte_ollama.kapali = False
    assert deney.main(args) == 5  # bağlantı hatalı kayıtlar tamamlanmış sayılmaz


def test_zaman_asimi_kayitlari_tekrar_denenir(sahte_ollama, tmp_path):
    args = ["--model", "qwen3.5:4b", "--yontem", "cot", "--n", "2", "--cikti", str(tmp_path)]
    sahte_ollama.zaman_asimi = True
    deney.main(args)
    sahte_ollama.zaman_asimi = False
    sahte_ollama.yanitla(lambda p, g: "\\boxed{1}")
    assert deney.main(args) == 2  # zaman aşımlı kayıtlar tamamlanmış sayılmadı


def test_v2_alanlari_kayda_gecer(sahte_ollama, tmp_path):
    ornek = {"id": "u2_0001", "soru": "f(x) = 2x ise f(3)?", "dogru_cevap": 6, "tur": "fonksiyon",
             "alt_tur": "deger", "derece": 1, "adim": None, "zorluk": 1, "ozellikler": [],
             "yazim": "standart", "kaynak": "uretilen_v2"}
    sahte_ollama.yanitla(lambda p, g: "\\boxed{6}")
    deney.calistir(["qwen3.5:4b"], ["cot"], [ornek], tmp_path)
    k = kayitlar(tmp_path)[0]
    assert (k["zorluk"], k["alt_tur"], k["derece"], k["dogru_mu"]) == (1, "deger", 1, True)


def test_karistir_her_seferinde_ayni_alt_kumeyi_secer(sahte_ollama, tmp_path):
    args = ["--model", "m", "--yontem", "zero_shot", "--n", "10", "--karistir"]
    deney.main(args + ["--cikti", str(tmp_path / "a")])
    deney.main(args + ["--cikti", str(tmp_path / "b")])
    ida = [k["id"] for k in kayitlar(tmp_path / "a")]
    assert ida == [k["id"] for k in kayitlar(tmp_path / "b")]
    assert len({i.split("_")[0] for i in ida}) > 1  # yalnızca ilk sözel sorular değil


def test_beklenmeyen_istisna_kayda_gecer(monkeypatch, tmp_path):
    def patlayan(model, soru, ornek=None):
        raise RuntimeError("bozuk")
    monkeypatch.setitem(deney.YONTEMLER, "cot", patlayan)
    deney.calistir(["m"], ["cot"], [{"id": "a", "soru": "s", "dogru_cevap": 1}], tmp_path)
    k = kayitlar(tmp_path)[0]
    assert k["tahmin"] is None and k["dogru_mu"] is False and "RuntimeError" in k["hata"]


def test_hepsi_kurulu_pilot_modellerini_secer(sahte_ollama):
    assert deney.modelleri_coz("hepsi") == ["qwen3.5:4b", "gemma4:e4b"]
    assert deney.modelleri_coz("tum") == ["gemma4:e4b", "qwen3.5:4b"]
    assert deney.modelleri_coz("a,b") == ["a", "b"]


def test_bilinmeyen_yontem():
    with pytest.raises(SystemExit):
        deney.yontemleri_coz("tot")


def test_kayit_turkce_karakterleri_korur(sahte_ollama, tmp_path):
    deney.main(["--model", "qwen3.5:4b", "--yontem", "cot", "--n", "1", "--cikti", str(tmp_path)])
    ham = next(tmp_path.glob("*.jsonl")).read_text(encoding="utf-8")
    assert json.loads(ham)["soru"] in ham  # ensure_ascii=False
