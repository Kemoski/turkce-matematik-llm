"""
Matematik veri setlerini tek bir klasöre indirir.

Kullanım:
    python indir.py                 # hepsini indir
    python indir.py --liste         # indirilebilecek setleri göster
    python indir.py gsm8k_en svamp  # sadece seçilenleri indir

Her şey ./veri_setleri/<isim>/ altına iner.
"""
import os
import sys
import tarfile
import zipfile
import subprocess
import urllib.request
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")  # Windows uyarısını sustur
from huggingface_hub import snapshot_download

HEDEF = Path("veri_setleri")

# (klasör adı, Hugging Face kimliği, açıklama)
HF_SETLERI = [
    # --- Türkçe ---
    ("gsm8k_tr_bezir",      "bezir/gsm8k-tr",                   "GSM8K Türkçe çeviri (8,7K)"),
    ("gsm8k_tr_malhajar",   "malhajar/gsm8k-tr",                "GSM8K Türkçe (main + socratic)"),
    ("gsm8k_tr_v02",        "malhajar/gsm8k_tr-v0.2",           "GSM8K Türkçe, insan doğrulamalı test"),
    ("turkish_math_186k",   "ituperceptron/turkish-math-186k",  "Türkçe matematik (186K)"),
    ("turkish_math_data",   "DevHunterAI/turkish-math-data",    "Türkçe sentetik matematik (~350 MB)"),
    ("turkish_math_vqa",    "ituperceptron/turkish-math-vqa",   "MEB 12. sınıf, fotoğraflı sorular"),
    ("ezmath_turkish",      "TurkOpenDataOrg/EzMath-Turkish",   "Basit Türkçe matematik (6,3K)"),
    ("turkishmmlu",         "AYueksel/TurkishMMLU",             "TurkishMMLU (Matematik dahil 9 ders)"),
    # --- İngilizce, ilkokul düzeyi ---
    ("gsm8k_en",            "openai/gsm8k",                     "GSM8K orijinal (main + socratic)"),
    ("svamp",               "ChilleD/SVAMP",                    "SVAMP (1K)"),
    ("gsm_plus",            "qintongli/GSM-Plus",               "GSM8K'nin 8 varyasyonu"),
    ("gsm_hard",            "reasoning-machines/gsm-hard",      "GSM8K, büyük sayılarla zorlaştırılmış"),
    # --- Cebir / ileri düzey ---
    ("aqua_rat",            "deepmind/aqua_rat",                "AQuA-RAT cebir (raw + tokenized)"),
    ("hendrycks_math",      "EleutherAI/hendrycks_math",        "MATH, 7 konunun tamamı"),
    # --- Görsel ---
    ("mathvista",           "AI4Math/MathVista",                "MathVista (~1,75 GB, görseller dahil)"),
]

# Hugging Face dışındaki kaynaklar
DEEPMIND_URL = "https://storage.googleapis.com/mathematics-dataset/mathematics_dataset-v1.0.tar.gz"
ASDIV_URL = ("https://github.com/chaochun/nlu-asdiv-dataset/archive/"
             "55790e5270bb91ccfa5053194b25732534696b50.zip")
GLLAVA_REPO = "https://github.com/pipilurj/G-LLaVA"

DIGER_SETLER = {
    "asdiv":     "ASDiv, GitHub'dan zip (2,3K)",
    "deepmind":  "DeepMind Mathematics, tar.gz (büyük, birkaç GB)",
    "g_llava":   "G-LLaVA deposu (Geo170K veri bağlantıları README'de)",
}


def hf_indir(klasor, repo_id):
    hedef = HEDEF / klasor
    snapshot_download(repo_id=repo_id, repo_type="dataset", local_dir=hedef)


def dosya_indir(url, hedef_dosya):
    hedef_dosya.parent.mkdir(parents=True, exist_ok=True)
    if hedef_dosya.exists():
        print(f"   zaten var: {hedef_dosya}")
        return
    print(f"   indiriliyor: {url}")
    gecici = hedef_dosya.with_name(hedef_dosya.name + ".part")
    urllib.request.urlretrieve(url, gecici)
    gecici.rename(hedef_dosya)  # yarıda kesilirse .part kalır, bir sonraki çalıştırmada baştan iner


def asdiv_indir():
    zip_yolu = HEDEF / "asdiv" / "asdiv.zip"
    dosya_indir(ASDIV_URL, zip_yolu)
    with zipfile.ZipFile(zip_yolu) as z:
        z.extractall(zip_yolu.parent)


def deepmind_indir():
    tar_yolu = HEDEF / "deepmind_mathematics" / "mathematics_dataset-v1.0.tar.gz"
    dosya_indir(DEEPMIND_URL, tar_yolu)
    print("   arşiv açılıyor (biraz sürebilir)...")
    with tarfile.open(tar_yolu) as t:
        t.extractall(tar_yolu.parent)


def gllava_indir():
    hedef = HEDEF / "g_llava"
    if hedef.exists():
        print(f"   zaten var: {hedef}")
        return
    subprocess.run(["git", "clone", "--depth", "1", GLLAVA_REPO, str(hedef)], check=True)


DIGER_FONKSIYONLAR = {"asdiv": asdiv_indir, "deepmind": deepmind_indir, "g_llava": gllava_indir}


def listele():
    print("Hugging Face setleri:")
    for klasor, repo_id, aciklama in HF_SETLERI:
        print(f"  {klasor:<20} {aciklama}")
    print("Diğer kaynaklar:")
    for klasor, aciklama in DIGER_SETLER.items():
        print(f"  {klasor:<20} {aciklama}")


def main():
    args = sys.argv[1:]
    if "--liste" in args:
        listele()
        return

    tum_isimler = [k for k, _, _ in HF_SETLERI] + list(DIGER_SETLER)
    secilen = args or tum_isimler
    bilinmeyen = [s for s in secilen if s not in tum_isimler]
    if bilinmeyen:
        print(f"Bilinmeyen isim(ler): {bilinmeyen}. 'python indir.py --liste' ile bakın.")
        return

    HEDEF.mkdir(exist_ok=True)
    basarili, hatali = [], []

    for klasor, repo_id, aciklama in HF_SETLERI:
        if klasor not in secilen:
            continue
        print(f"\n>> {klasor}  ({aciklama})")
        try:
            hf_indir(klasor, repo_id)
            basarili.append(klasor)
        except Exception as e:
            print(f"   HATA: {e}")
            hatali.append((klasor, str(e)[:150]))

    for klasor, fonksiyon in DIGER_FONKSIYONLAR.items():
        if klasor not in secilen:
            continue
        print(f"\n>> {klasor}  ({DIGER_SETLER[klasor]})")
        try:
            fonksiyon()
            basarili.append(klasor)
        except Exception as e:
            print(f"   HATA: {e}")
            hatali.append((klasor, str(e)[:150]))

    print("\n" + "=" * 60)
    print(f"Başarılı ({len(basarili)}): {', '.join(basarili)}")
    if hatali:
        print(f"Hatalı ({len(hatali)}):")
        for klasor, mesaj in hatali:
            print(f"  - {klasor}: {mesaj}")
        print("\nİpucu: '401' veya 'gated' hatası alan setler için önce\n"
              "  huggingface-cli login\n"
              "komutunu çalıştırın ve setin Hugging Face sayfasında erişim şartını kabul edin.")


if __name__ == "__main__":
    main()
