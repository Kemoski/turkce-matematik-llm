"""Projedeki tüm sabitler tek yerde."""
from pathlib import Path

# --- Yollar ---
PROJE_KOK = Path(__file__).resolve().parent.parent
VERI_KOK = PROJE_KOK / "veri_setleri"
GSM8K_TR_V02 = VERI_KOK / "gsm8k_tr_v02" / "data" / "test-00000-of-00001.parquet"
PILOT_SET = PROJE_KOK / "data" / "pilot_test.jsonl"
# Ana set: 4 konu × 3 zorluk, elle etiketlenmiş Excel'lerden kurulur (data/ana_set_olustur.py)
ANA_SET = PROJE_KOK / "data" / "ana_set.jsonl"
# Dil deneyi: aynı 1162 sorunun İngilizce metni (python -m data.ana_set_olustur --dil en);
# Arapça ve Çince metinler İngilizceden çevrilir (python -m data.cevir --dil ar|zh)
ANA_SET_EN = PROJE_KOK / "data" / "ana_set_en.jsonl"
DILLER = ("tr", "en", "ar", "zh")
DIL_ADLARI = {"tr": "Türkçe", "en": "İngilizce", "ar": "Arapça", "zh": "Çince"}


def ana_set_yolu(dil: str = "tr") -> Path:
    return ANA_SET if dil == "tr" else PROJE_KOK / "data" / f"ana_set_{dil}.jsonl"
ETIKET_KLASORU = PROJE_KOK / "etiketleme"  # etiketleme_*.xlsx; soru metinleri içerdiği için depoya girmez
SONUC_KLASORU = PROJE_KOK / "results"

# --- Ollama ---
# "localhost" değil: Windows önce IPv6'yı (::1) dener, Ollama yalnızca IPv4 dinlediği için her çağrı ~2,2 sn bekler
OLLAMA_URL = "http://127.0.0.1:11434"
ISTEK_ZAMAN_ASIMI = 300  # sn, tek model çağrısı
# Tek yanıtta en fazla üretilecek token. Bazı modeller (phi4-mini, MiMo) kimi sorularda aynı cümleyi
# sonsuza dek tekrarlıyor. Qwen ve Gemma yanıtları zaten 4096'lık bağlam sınırında (en çok ~3900) kalıyor;
# bu yüzden sınır onların sonuçlarını değiştirmez, yalnızca döngüye giren yanıtları keser.
MAKS_TOKEN = 4096
VARSAYILAN_MODEL = "qwen3.5:4b"
PILOT_MODELLERI = ["qwen3.5:4b", "qwen3.5:9b", "gemma4:e4b"]
DUSUNME = False  # Qwen3.5 "thinking" modu; açılırsa süre ciddi artar
PROMPT_DILI = "tr"  # "en" / "ar" / "zh": o dildeki prompt şablonları (dil deneyi; eval.partlar --dil)

# --- Yöntemler ---
SICAKLIK = 0.0
COT_SC_M = 3
COT_SC_SICAKLIK = 0.7
KOD_ZAMAN_ASIMI = 10  # sn, PAL kodu
PAL_DUZELTME = True  # PAL kodu hata verirse hata mesajıyla bir kez düzelttir (dış geri bildirim)
# PAL hata verip yalnızca CoT cevabı kaldığında güven skoru. Pilot deneyde CoT tek başına
# %88–89 doğruydu; eski formül bu durumda 0 veriyordu ve güveni olduğundan düşük gösteriyordu.
COT_TABAN_GUVEN = 0.85
# Kural tabanlı ön kontrol: soruda tanımlanmamış bir fonksiyon soruluyorsa model çağrılmadan bildirilir
ON_KONTROL = True

# --- Karşılaştırma ve tekrarlanabilirlik ---
GORELI_TOLERANS = 1e-4
TOHUM = 42
