"""Projedeki tüm sabitler tek yerde."""
from pathlib import Path

# --- Yollar ---
PROJE_KOK = Path(__file__).resolve().parent.parent
VERI_KOK = PROJE_KOK / "veri_setleri"
GSM8K_TR_V02 = VERI_KOK / "gsm8k_tr_v02" / "data" / "test-00000-of-00001.parquet"
PILOT_SET = PROJE_KOK / "data" / "pilot_test.jsonl"
SONUC_KLASORU = PROJE_KOK / "results"

# --- Ollama ---
OLLAMA_URL = "http://localhost:11434"
ISTEK_ZAMAN_ASIMI = 300  # sn, tek model çağrısı
VARSAYILAN_MODEL = "qwen3.5:4b"
PILOT_MODELLERI = ["qwen3.5:4b", "qwen3.5:9b", "gemma4:e4b"]
DUSUNME = False  # Qwen3.5 "thinking" modu; açılırsa süre ciddi artar

# --- Yöntemler ---
SICAKLIK = 0.0
COT_SC_M = 3
COT_SC_SICAKLIK = 0.7
KOD_ZAMAN_ASIMI = 10  # sn, PAL kodu

# --- Karşılaştırma ve tekrarlanabilirlik ---
GORELI_TOLERANS = 1e-4
TOHUM = 42
