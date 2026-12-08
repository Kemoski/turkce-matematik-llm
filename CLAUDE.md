# CLAUDE.md — LLM ile Türkçe Matematik Sorusu Çözme ve Cevap Doğrulama Sistemi

> Bu dosya, Claude Code'un projeyi baştan sona anlaması için hazırlanmıştır.
> **Çalışma kuralı:** Kod yazmaya başlamadan önce bu dosyayı oku, Bölüm 14'teki talimata göre bir **uygulama planı** çıkar, planı kullanıcıya onaylat, sonra kilometre taşlarını (milestone) sırayla uygula. Her kilometre taşının sonunda testleri çalıştır ve kullanıcıya kısa bir özet ver.

---

## 1. Proje Özeti

Selçuk Üniversitesi Bilgisayar Mühendisliği öğrenci projesi. Amaç; **yerel (lokal) çalışan açık kaynaklı büyük dil modelleri (LLM)** ile **Türkçe basit matematik sorularını** çözen ve **üretilen cevabın doğruluğunu kontrol eden** bir sistem geliştirmek.

Sistem iki şey yapar:
1. **Çözüm:** Soruyu bir LLM'e farklı yöntemlerle (zero-shot, düşünce zinciri, öz-tutarlılık, programla çözme) çözdürür.
2. **Doğrulama:** Cevabın doğruluğunu modelden bağımsız kontrollerle (kod çalıştırma, iki yöntemin uzlaşması, yerine koyma testi) denetler ve bir **güven skoru** üretir. Güven düşükse "emin değilim" der.

Projenin bilimsel katkısı: **Hangi model + hangi yöntem kombinasyonu Türkçe matematik sorularında en doğru sonucu verir ve doğrulama katmanı doğruluğu ne kadar artırır?** sorusunu sayısal olarak cevaplamak.

**Sıfırdan model eğitilmeyecek.** Hazır modeller karşılaştırılacak ve literatürdeki yöntemler bu modellerin üzerine katman olarak eklenecek.

---

## 2. Mevcut Durum ve Takvim

- Literatür taraması raporu tamamlandı (yöntemler aşağıda özetlendi).
- Veri setlerini indiren betik hazır: `indir.py` (proje kökünde; veriler `veri_setleri/` altına iner).
- Basit bir pilot arayüz hazır: `pilot_app/` (tek model, CoT benzeri tek prompt, cevap karşılaştırma, toplu test). **Bu kod temel alınacak ve genişletilecek; sıfırdan yazılmayacak.**
- **Güncel not (Ekim 2026):** `pilot_app/` klasörü hiçbir yerde bulunamadı; `cozucu/cevap.py`, `model_client.py`, `veri.py` ve arayüz bu belgedeki kurallara göre sıfırdan yazıldı (M0). Uygulanan planın ötesindeki değişiklikler (v2 zorluk seti, prompt v2, tuzak sorular, Excel çıktısı) README'de anlatılır.
- **Ana set (Ekim 2026):** Asıl deney seti 4 konu (sözel, denklem, fonksiyon, sayılar) × 3 zorluk (Kolay/Orta/Zor), hücre başına 100–150 soru. Zorluk ekipçe elle etiketlenir (Veri Seti Etiketleme Kılavuzu); Excel'ler `etiketleme/` klasöründe durur ve depoya girmez. Set `python -m data.ana_set_olustur` ile `data/ana_set.jsonl` olarak kurulur, etiketleyiciler arası uyum `python -m data.etiket_uyumu` ile ölçülür. Ayrıntılar README §5c.
- **Hocanın istediği: 1 hafta içinde çalışan bir pilot.** Kapsam Bölüm 4'te tanımlı. Pilot dışındaki işler Bölüm 13'te.

---

## 3. Donanım ve Ortam Kısıtları (ÖNEMLİ)

| Bileşen | Değer |
|---|---|
| GPU | NVIDIA RTX 4060 Laptop — **8 GB VRAM** (asıl kısıt) |
| CPU | AMD Ryzen 5 7640HS |
| RAM | 16 GB |
| İşletim sistemi | Windows (kod Windows'ta çalışmalı; yollar için `pathlib` kullan) |
| Model sunucusu | **Ollama** (`http://localhost:11434`), modeller Q4 sıkıştırılmış |

Sonuçları:
- Yalnızca **4–9B** parametreli modeller kullanılacak.
- vLLM gibi Linux gerektiren araçlar kullanılmayacak.
- Bir CoT cevabı yaklaşık 5–10 saniye sürer; deneyler alt kümelerle (100 soru) yapılmalı.
- Tüm model çağrıları **sıralı** yapılır (tek GPU, paralel istek yok).

---

## 4. Pilot Kapsamı (1 hafta)

| Pilota GİREN ✅ | Pilota GİRMEYEN ⏭️ |
|---|---|
| Klavyeyle yazılmış Türkçe sorular | Fotoğraftan soru okuma (sadece opsiyonel bonus demo) |
| 3 model | LoRA / fine-tune |
| 5 yöntem (Bölüm 7) | PRM, eğitilmiş doğrulayıcı, Tree of Thoughts, çoklu ajan |
| 100 soruluk pilot test seti | Büyük veri setlerinin tamamı |
| Streamlit arayüzü (yöntem seçimi + doğrulama gösterimi) | Kullanıcı hesapları, veritabanı, dağıtım (deploy) |
| Değerlendirme betiği + sonuç tablosu + grafikler | |

### Pilot modelleri (Ollama)

| Model | Ollama etiketi (kurulumda doğrula) | Not |
|---|---|---|
| Qwen3.5-4B | `qwen3.5:4b` | Ana model; hızlı, Türkçesi iyi, çok modlu |
| Qwen3.5-9B | `qwen3.5:9b` | Daha güçlü, daha yavaş |
| Gemma 4 E4B | `ollama list` ile doğrula (ör. `gemma4:e4b`) | 140+ dil, Türkçesi güçlü |

Model listesi **kodda sabit yazılmamalı**; Ollama'nın `/api/tags` uç noktasından dinamik alınmalı. Deney betiği model adını parametre olarak almalı.

Pilot sonrası denenecek ek modeller: `MiMo-7B-RL` (Xiaomi, matematiğe özel), `deepseek-r1:7b` (düşünen model, çok yavaş), `qwen3:8b`, `phi4-mini`.

---

## 5. Veri Setleri

Veri setleri `veri_setleri/<klasör>/` altına orijinal formatlarında (parquet/json/jsonl) iner.

### Pilotta kullanılacaklar

| Klasör | Hugging Face kimliği | Kullanım |
|---|---|---|
| `gsm8k_tr_v02` | `malhajar/gsm8k_tr-v0.2` | **Ana pilot seti.** İnsan doğrulamalı Türkçe GSM8K. Cevap formatı GSM8K: `... #### 72` |
| (üretilecek) | — | Fonksiyon ve denklem soruları; Bölüm 6.2'deki üretici ile |

### Pilot sonrası kullanılabilecekler (referans)

| Klasör | Kimlik | Not |
|---|---|---|
| `gsm8k_tr_bezir`, `gsm8k_tr_malhajar` | `bezir/gsm8k-tr`, `malhajar/gsm8k-tr` | Makine çevirisi, kontrolsüz |
| `turkish_math_186k` | `ituperceptron/turkish-math-186k` | Fine-tune için |
| `turkish_math_vqa` | `ituperceptron/turkish-math-vqa` | MEB 12. sınıf, fotoğraflı (faz 2) |
| `ezmath_turkish` | `TurkOpenDataOrg/EzMath-Turkish` | Basit Türkçe sorular |
| `turkishmmlu` | `AYueksel/TurkishMMLU` | 5 şıklı lise soruları (Matematik alt kümesi) |
| `gsm8k_en`, `svamp`, `gsm_plus`, `gsm_hard` | `openai/gsm8k` vb. | İngilizce karşılaştırma |
| `hendrycks_math` | `EleutherAI/hendrycks_math` | Lise/yarışma; `algebra`, `intermediate_algebra`, `precalculus` |
| `deepmind_mathematics` | GCS arşivi | `polynomials__evaluate.txt` → f(x) tipi sorular |
| `mathvista` | `AI4Math/MathVista` | Görsel matematik, FunctionQA (faz 2) |

Veri dosyalarının sütun adları sete göre değişir. `pilot_app/veri.py` sütun adlarını aday listesinden otomatik bulur; bu yaklaşım korunmalı.

---

## 6. Pilot Test Seti (100 soru)

Tüm deneyler **aynı sabit 100 soru** üzerinde yapılır. Dosya: `data/pilot_test.jsonl`.

### 6.1 Ortak format (JSONL, her satır bir soru)

```json
{"id": "gsm_0001", "kaynak": "gsm8k_tr_v02", "tur": "sozel", "soru": "...", "dogru_cevap": 72, "yazim": "standart", "dogrulama": null}
{"id": "fonk_0003", "kaynak": "uretilen", "tur": "fonksiyon", "soru": "fx = x^2 + 3X + 5 ise f(4) kaçtır?", "dogru_cevap": 33, "yazim": "gayriresmi", "dogrulama": {"tip": "deger", "ifade": "x**2 + 3*x + 5", "x": 4}}
{"id": "denk_0007", "kaynak": "uretilen", "tur": "denklem", "soru": "f(x) = 2x + 3 ve f(a) = 11 ise a kaçtır?", "dogru_cevap": 4, "yazim": "standart", "dogrulama": {"tip": "kok", "ifade": "2*x + 3", "hedef": 11}}
```

Alanlar:
- `tur`: `sozel` | `fonksiyon` | `denklem`
- `yazim`: `standart` | `gayriresmi`. Gayriresmî örnekler: `fx` yerine `f(x)`, büyük `X`, `^` ile üs, boşluksuz yazım.
- `dogrulama`: Yerine koyma testi için gerekli bilgi. Sözel sorularda `null`.

### 6.2 Dağılım ve üretim

| Tür | Adet | Kaynak |
|---|---|---|
| Sözel problem | 50 | `gsm8k_tr_v02` test bölümünden **sabit tohumla (seed=42)** rastgele seçilir |
| Fonksiyon değeri (f(a) = ?) | 30 | `data/uret_sorular.py` ile üretilir; yarısı gayriresmî yazımlı |
| Denklem (f(a) = b ise a = ?) | 20 | Aynı üretici; tek ve tam sayı kökü olacak şekilde |

Üretici kuralları:
- Fonksiyonlar: doğrusal ve 2. derece polinomlar, küçük tam sayı katsayılar (−9…9).
- **Doğru cevaplar SymPy ile hesaplanır**; elle yazılmaz.
- Denklem sorularında **tek gerçek kök** olacak şekilde seçim yap (2. derecede çift kök varsa soruyu "pozitif kökü" diye sor veya doğrusal kullan).
- Türkçe şablonlar çeşitli olmalı ("... ise f(4) kaçtır?", "f(4) değeri nedir?", "x = 4 için f(x) = ?").
- Çıktı deterministik olmalı (seed sabit).

---

## 7. Yöntemler (Literatür Taraması Raporuna Dayanır)

Her yöntem `solvers/` altında ayrı bir modüldür ve **aynı arayüzü** uygular (Bölüm 9.2).

| Kod adı | Yöntem | Kaynak | Model çağrısı |
|---|---|---|---|
| `zero_shot` | Doğrudan cevap, akıl yürütme istenmez | Baseline | 1 |
| `cot` | Düşünce zinciri: "Adım adım çöz" | Wei vd. 2022; Kojima vd. 2022 | 1 |
| `cot_sc` | Öz-tutarlılık: CoT'yi `m=3` kez sıcaklık 0.7 ile çöz, çoğunluk oyu | Wang vd. 2023 | m |
| `pal` | Programla çözme: model Python kodu yazar, kod sandbox'ta çalışır | Gao vd. 2023 (PAL); Gou vd. 2024 (ToRA) | 1 |
| `pal_dogrulama` | PAL + CoT birlikte; uzlaşma kontrolü + yerine koyma testi + güven skoru | Weng vd. 2023; Dhuliawala vd. 2023; Kadavath vd. 2022 | 2 |

**Bilinçli olarak kapsam dışı:** Tree of Thoughts (çok pahalı), PRM/eğitilmiş doğrulayıcı (eğitim gerektirir), çoklu ajan tartışması (maliyetli). Raporda gerekçeleri yazılı.

### 7.1 Prompt şablonları (`solvers/promptlar.py` içinde tek yerde tutulmalı)

**zero_shot**
```
Aşağıdaki matematik sorusunun yalnızca sayısal cevabını ver. Açıklama yazma.
Cevabı \boxed{} içine yaz. Örnek: \boxed{42}
Soru: {soru}
```

**cot** (ve `cot_sc`)
```
Sen bir matematik öğretmenisin. Soruyu Türkçe olarak adım adım çöz.
Her adımda yaptığın işlemi kısaca yaz.
En sonda nihai sayısal cevabı yalnızca \boxed{} içine yaz. Örnek: \boxed{42}
Soru: {soru}
```

**pal**
```
Aşağıdaki matematik sorusunu çözen bir Python programı yaz.
Kurallar:
- Yalnızca math, fractions ve sympy kütüphanelerini kullanabilirsin.
- Sonucu `cevap` adlı bir değişkene ata.
- Kodu tek bir ```python ... ``` bloğu içinde ver, başka açıklama yazma.
Soru: {soru}
```
PAL prompt'una 2 adet örnek (few-shot) eklenmeli: biri sözel problem, biri fonksiyon sorusu.

### 7.2 Doğrulama katmanı (`verifiers/`)

1. **Kod çalıştırma (`kod_calistir.py`):** PAL kodunu güvenli şekilde çalıştırır (Bölüm 10).
2. **Uzlaşma (`uzlasma.py`):** `u = 1` eğer CoT cevabı ile PAL cevabı eşitse (sayısal toleransla), aksi halde `0`.
3. **Yerine koyma (`yerine_koyma.py`):** Sorunun `dogrulama` alanı varsa ve tip `kok` ise bulunan değer fonksiyona konur; `|f(â) − hedef| < 1e-6` ise geçer. Tip `deger` ise ifade SymPy ile hesaplanıp cevapla karşılaştırılır.
   - **Önemli:** Arayüzde serbest yazılan sorularda `dogrulama` alanı yoktur. Pilotta yerine koyma testi yalnızca test setindeki üretilmiş sorularda çalışır. Serbest sorularda bu adım atlanır ve güven skoru yalnızca uzlaşma ile oy oranından hesaplanır.
4. **Güven skoru (`guven.py`):** Kural tabanlı ve basit:
   - `yuksek`: CoT ve PAL uzlaşıyor ve (varsa) yerine koyma geçiyor.
   - `orta`: Uzlaşma var ama yerine koyma yapılamadı, ya da PAL hata verdi ve CoT cevabı var.
   - `dusuk` → arayüzde "Emin değilim" uyarısı: CoT ile PAL farklı veya yerine koyma başarısız.
   - Ayrıca analiz için sayısal skor `0–1`: `skor = 0.6*u + 0.4*yerine_koyma_gecti` (yerine koyma yoksa `skor = u`). ECE hesabında bu sayısal skor kullanılır.
5. **Final cevap seçimi (`pal_dogrulama`):** Uzlaşma varsa ortak cevap; yoksa yerine koyma testini geçen cevap; o da yoksa PAL cevabı (PAL hata verdiyse CoT cevabı). Güven `dusuk` işaretlenir.

---

## 8. Değerlendirme Protokolü

### 8.1 Deney matrisi (pilot)
3 model × 5 yöntem × 100 soru. Tahmini süre bir gece (cot_sc en pahalısı).

### 8.2 Adil karşılaştırma kuralları
- Sıcaklık **0** (yalnızca `cot_sc` örneklemesi 0.7).
- Tüm modellerde **aynı prompt** ve aynı test seti.
- Aynı sıkıştırma (Ollama varsayılanı Q4).
- Her çalıştırmanın ayarları kayda geçer.
- Deney **kaldığı yerden devam edebilmeli** (aynı `id` + model + yöntem zaten kayıtlıysa atla). Laptop kapanırsa veri kaybolmamalı.

### 8.3 Cevap ayıklama ve karşılaştırma
Mevcut `pilot_app/cevap.py` kullanılır ve **testleri korunur**:
- Öncelik sırası: `\boxed{}` > `Cevap: ...` > metindeki son sayı.
- `<think>...</think>` blokları silinir.
- Türkçe ve İngilizce sayı biçimleri: `3,5` = `3.5`; `1.000` = `1000`; `1,000` = `1000`; `7/2` = `3.5`; `%40`, `$`, `₺` temizlenir.
- Eşitlik: göreli tolerans `1e-4`.
- Notlandırma ekleri (`eval/calistir.py: notlandir`, eski kayıtlara `eval.analiz.yukle` uygular): "2,625" iki türlü okunabiliyorsa doğru okuma alınır; cevabı yüzde olan 7 sözel soruda (`YUZDE_CEVAPLI`) 0.7 = %70 kabul edilir. Genel ×100 kuralı yok (tesadüfi eşleşmeler var).

### 8.4 Kayıt formatı (`results/<tarih>_<model>_<yontem>.jsonl`)
```json
{"id": "...", "model": "qwen3.5:4b", "yontem": "pal_dogrulama", "tur": "fonksiyon", "yazim": "gayriresmi",
 "soru": "...", "dogru_cevap": 33, "tahmin": 33, "dogru_mu": true,
 "ham_cikti": "...", "kod": "...", "kod_hatasi": null,
 "cot_cevap": 33, "pal_cevap": 33, "uzlasma": true, "yerine_koyma": true,
 "guven": "yuksek", "guven_skoru": 1.0, "sure_sn": 8.4, "token": 312, "zaman": "2026-10-07T21:14:03"}
```

### 8.5 Raporlanacak metrikler (`eval/analiz.py`)
- Doğruluk (%) — model × yöntem tablosu; ayrıca `tur` ve `yazim` kırılımları.
- Ortalama süre (sn) ve ortalama token.
- PAL kod hata oranı.
- Güven seviyesine göre doğruluk: `yuksek` / `orta` / `dusuk` gruplarında doğruluk oranı. Doğrulamanın işe yaradığının kanıtı budur.
- ECE (beklenen kalibrasyon hatası), `guven_skoru` ile, 5 kutu.
- %95 güven aralığı (Wilson veya bootstrap), çünkü n = 100.
- Grafikler (matplotlib, PNG, renk zorunlu değil): yöntem × model doğruluk çubuk grafiği, süre–doğruluk saçılım grafiği.
- Hata analizi için: her model-yöntem için yanlış cevaplanan sorulardan `results/hatalar.csv`.

---

## 9. Mimari ve Klasör Yapısı

```
proje/
├── CLAUDE.md
├── requirements.txt
├── indir.py                     # MEVCUT — dokunma (veri indirici, kökte)
├── veri_setleri/                # indirilen veriler (git'e girmez)
├── data/
│   ├── uret_sorular.py          # fonksiyon/denklem soruları üretici (SymPy)
│   ├── pilot_seti_olustur.py    # 50 gsm + 50 üretilen → pilot_test.jsonl
│   └── pilot_test.jsonl
├── cozucu/                      # çekirdek paket
│   ├── __init__.py
│   ├── model_client.py          # pilot_app'ten taşınır; temperature ve n parametreleri
│   ├── cevap.py                 # pilot_app'ten taşınır (testleriyle)
│   ├── veri.py                  # pilot_app'ten taşınır + JSONL test seti okuyucu
│   ├── solvers/
│   │   ├── __init__.py          # YONTEMLER = {"cot": cot.coz, ...}
│   │   ├── promptlar.py
│   │   ├── zero_shot.py
│   │   ├── cot.py
│   │   ├── cot_sc.py
│   │   ├── pal.py
│   │   └── pal_dogrulama.py
│   └── verifiers/
│       ├── kod_calistir.py
│       ├── uzlasma.py
│       ├── yerine_koyma.py
│       └── guven.py
├── eval/
│   ├── calistir.py              # deney betiği (CLI)
│   └── analiz.py                # tablolar, grafikler, ECE
├── app/
│   └── streamlit_app.py         # pilot_app/app.py'nin genişletilmiş hâli
├── results/
└── tests/
    ├── test_cevap.py            # mevcut testler
    ├── test_kod_calistir.py
    ├── test_yerine_koyma.py
    ├── test_guven.py
    ├── test_uret_sorular.py
    └── test_solvers_mock.py     # sahte Ollama ile uçtan uca
```

### 9.1 Mevcut koddan taşıma
- `pilot_app/cevap.py`, `model_client.py`, `veri.py` → `cozucu/` altına taşınır, davranışları korunur.
- `pilot_app/test_cevap.py` → `tests/` altına; tümü geçmeye devam etmeli.
- `pilot_app/app.py` → `app/streamlit_app.py` olarak genişletilir.
- Taşıma bittiğinde `pilot_app/` silinebilir (kullanıcıya sor).
- Not: `pilot_app/` mevcut olmadığı için taşıma yerine bu kurallara göre yeniden yazım yapıldı.

### 9.2 Ortak çözücü arayüzü
Her yöntem modülü şu fonksiyonu sağlar:

```python
def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    """
    ornek: test setindeki satır (dogrulama alanı için). Serbest soruda None.
    Dönüş en az şu anahtarları içerir:
      tahmin (float|None), ham_cikti (str), sure_sn (float), token (int)
    Yönteme göre ek anahtarlar: kod, kod_hatasi, cot_cevap, pal_cevap,
      oy_dagilimi, uzlasma, yerine_koyma, guven, guven_skoru
    """
```

`cozucu/solvers/__init__.py` içinde `YONTEMLER = {"zero_shot": ..., "cot": ..., "cot_sc": ..., "pal": ..., "pal_dogrulama": ...}` sözlüğü olur. Arayüz ve deney betiği yöntemi bu sözlükten seçer.

### 9.3 Deney betiği CLI
```bash
python -m eval.calistir --model qwen3.5:4b --yontem cot --veri data/pilot_test.jsonl
python -m eval.calistir --model qwen3.5:4b --yontem hepsi --n 20      # hızlı deneme
python -m eval.calistir --model hepsi --yontem hepsi                  # tam matris (gece)
python -m eval.analiz --sonuclar results/                              # tablo + grafik
```
- `--n`: ilk N soru (hızlı test için).
- `hepsi`: Ollama'daki modeller / tüm yöntemler.
- İlerleme çubuğu (`tqdm`) ve her soru sonrası JSONL'e anında yazma.

---

## 10. Güvenlik: Kod Çalıştırma Sandbox'ı

Model tarafından üretilen kod güvenilmezdir. `verifiers/kod_calistir.py`:
- Kodu ```python bloğundan ayıklar.
- **AST kontrolü:** Yalnızca `math`, `fractions`, `sympy` import edilebilir. `os`, `sys`, `subprocess`, `shutil`, `socket`, `open`, `eval`, `exec`, `__import__`, `compile`, `input` ve dunder öznitelik erişimi (`__xxx__`) reddedilir.
- Kodu **ayrı bir alt süreçte** (`subprocess` + `sys.executable`) çalıştırır; **zaman aşımı 10 sn**.
- Sonucu `cevap` değişkeninden okur (alt süreç `print(repr(cevap))` ile döndürür). SymPy nesneleri `float`'a çevrilir; birden çok kök varsa liste döner, karşılaştırmada ilk gerçek kök kullanılır.
- Dönüş: `{"cevap": float|None, "hata": str|None}`. Hata durumunda çökme yok.
- Windows uyumlu olmalı (`resource` modülü kullanma).

Testler: geçerli kod, yasaklı import, sonsuz döngü (zaman aşımı), sözdizimi hatası, `cevap` tanımsız.

---

## 11. Arayüz Gereksinimleri (Streamlit)

Mevcut `pilot_app/app.py` üzerine:
- **Kenar çubuğu:** Model seçimi (Ollama'dan dinamik), **yöntem seçimi** (`YONTEMLER` anahtarları), sıcaklık, veri seti yolu (varsayılan `data/pilot_test.jsonl`, `gsm8k_tr_v02` klasörü de seçilebilir).
- **📚 Test setinden soru:** Soru seç / rastgele / tür filtresi (sözel, fonksiyon, denklem) → Çöz. Gösterilecekler:
  - Modelin çözümü (markdown)
  - PAL yöntemlerinde **çalıştırılan kod** (`st.code`) ve çıktısı
  - CoT cevabı, PAL cevabı, uzlaşma ✅/❌, yerine koyma ✅/❌/—
  - **Güven rozeti:** yüksek 🟢 / orta 🟡 / düşük 🔴 + "Emin değilim" uyarısı
  - Doğru cevap ve ✅/❌, süre, token
- **✍️ Kendi sorum:** Serbest soru; aynı gösterim, doğru cevap kontrolü yok.
- **⚖️ Karşılaştırma modu (pilotta opsiyonel):** Aynı soru iki model veya iki yöntemle yan yana.
- **📊 Sonuçlar:** Oturum sonuçları + `results/` klasöründeki kayıtları okuyan özet tablo; CSV indirme.
- **Toplu test** arayüzde kalabilir ama asıl deneyler `eval/calistir.py` ile yapılır.

---

## 12. Kodlama Kuralları

- **Dil:** Kod içi isimler mevcut koddaki gibi **Türkçe ve ASCII** (`coz`, `dogru_mu`, `sure_sn`). Yorumlar ve kullanıcıya görünen metinler Türkçe.
- **Modüler ve sade:** Fonksiyonlar > sınıflar. Gereksiz soyutlama, fabrika deseni, aşırı yapılandırma yok. Bir modül tek iş yapar.
- **Standart kütüphane öncelikli.** Bağımlılıklar: `requests`, `pandas`, `pyarrow`, `streamlit`, `sympy`, `matplotlib`, `tqdm`, `pytest`, `huggingface_hub`. Yeni bağımlılık eklemeden önce kullanıcıya sor.
- **Sabitler tek yerde:** Ollama adresi, zaman aşımları, varsayılan model, tohum değeri (`cozucu/ayarlar.py`).
- **Tip ipuçları** fonksiyon imzalarında kullanılır; aşırıya kaçılmaz.
- **Testler:** `pytest`. Ollama gerektiren testler, Ollama API'sini taklit eden sahte bir HTTP sunucusu veya `requests` mock'u ile çalışır. Gerçek Ollama gerektiren testler `@pytest.mark.ollama` ile işaretlenir ve varsayılan olarak atlanır.
- **Hata yönetimi:** Model zaman aşımı, Ollama kapalı, PAL kod hatası çökme yerine kayda geçer ve deney devam eder.
- **Mevcut testler bozulmamalı.** `tests/test_cevap.py` her kilometre taşında geçmeli.
- Değişiklikler küçük ve izlenebilir olmalı; ilgisiz kodu "iyileştirme".

---

## 13. Pilot Sonrası Fazlar (şimdi kodlanmayacak, mimari buna izin vermeli)

1. **Fotoğraf girişi:** Qwen3.5 ve Gemma 4 çok modlu. Ollama'ya görsel gönderilip soru metne/LaTeX'e çevrilecek, kullanıcı "Soruyu böyle anladım, doğru mu?" onayı verecek, sonra aynı çözüm hattı çalışacak. Geometri sorularında şekil yapılandırılmış JSON'a (noktalar, uzunluklar, açılar) çevrilecek. Değerlendirme: `turkish_math_vqa`, MathVista FunctionQA, Geometry3K.
2. **Gayriresmî metin normalizasyonu katmanı:** Serbest sorudan `ifade` + `x`/`hedef` çıkarıp yerine koyma testini serbest sorularda da çalıştırmak.
3. **Daha fazla model ve veri:** MiMo-7B-RL, DeepSeek-R1-Distill-Qwen-7B; TurkishMMLU matematik, DeepMind polynomials.
4. **Dil deneyi:** Türkçe soruyu önce İngilizceye çevirip çözmek ile doğrudan Türkçe çözmeyi karşılaştırmak.
5. **LoRA ince ayar (opsiyonel):** `turkish-math-186k` ile Qwen3.5-4B (Unsloth, QLoRA).
6. **Sıkıştırma etkisi:** Aynı modelin Q4 ve Q8 karşılaştırması.

---

## 14. Claude Code İçin Çalışma Talimatı

1. **Önce keşfet:** Proje klasörünü listele; `cozucu/` ve `indir.py` içeriğini oku. `veri_setleri/gsm8k_tr_v02` indirilmişse dosya adını ve sütunlarını kontrol et; indirilmemişse kullanıcıya `python indir.py gsm8k_tr_v02` komutunu öner.
2. **Plan çıkar:** Aşağıdaki kilometre taşlarını temel alan; dosya bazında yapılacakları, her adımın **doğrulama kriterini** ve tahmini süresini içeren bir plan yaz. Belirsiz noktaları **soru olarak** listele. Kullanıcı onaylamadan kod yazma.
3. **Uygula:** Kilometre taşlarını sırayla uygula. Her birinin sonunda testleri çalıştır, sonucu ve kullanıcının yapması gerekenleri (ör. `ollama pull ...`) kısaca bildir.
4. **Gerçek model gerektiren adımlarda** (deney koşturma gibi) komutu hazırla ve kullanıcıdan çalıştırmasını iste; uzun süreli deneyleri kendin başlatma.

### Kilometre taşları

| # | Kilometre taşı | Bitti sayılma kriteri |
|---|---|---|
| **M0** | Proje iskeleti; `pilot_app` kodunun `cozucu/`'ya taşınması; `requirements.txt`; `ayarlar.py` | `pytest` geçer; eski arayüz yeni paketle çalışır |
| **M1** | `data/uret_sorular.py` + `data/pilot_seti_olustur.py` → `pilot_test.jsonl` (50+30+20) | Testler: üretilen tüm cevaplar SymPy ile tekrar hesaplandığında eşleşir; dosya deterministik |
| **M2** | `solvers/`: `zero_shot`, `cot`, `cot_sc` + `promptlar.py` + ortak arayüz | Sahte Ollama ile uçtan uca test geçer |
| **M3** | `verifiers/` (sandbox, uzlaşma, yerine koyma, güven) + `pal` + `pal_dogrulama` | Sandbox güvenlik testleri ve doğrulama testleri geçer |
| **M4** | `eval/calistir.py` (devam edebilen, JSONL kayıt) | `--n 5` ile sahte Ollama'da çalışır; yarıda kesilip tekrar başlatılınca kaldığı yerden devam eder |
| **M5** | `eval/analiz.py` (tablo, kırılımlar, güven grubu doğruluğu, ECE, güven aralığı, grafikler, hatalar.csv) | Örnek sonuç dosyalarıyla çalışır, PNG ve CSV üretir |
| **M6** | `app/streamlit_app.py` (yöntem seçimi, kod gösterimi, güven rozeti, sonuçlar) | `streamlit.testing` ile duman testi geçer |
| **M7** | README (kurulum, deney komutları, demo senaryosu) | Temiz bir klasörde README adımlarıyla çalışır |

### Demo senaryosu (sunumda gösterilecek)
1. Kendi sorum: `fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?` → `pal_dogrulama` → kod, uzlaşma, güven 🟢, cevap 33.
2. Aynı soruyu `zero_shot` ile çözüp yanlış çıkan bir örnek gösterilir: "Yöntem farkı."
3. Sonuçlar tablosu: "PAL + doğrulama doğruluğu X'ten Y'ye çıkardı; güveni düşük işaretlenen cevapların doğruluğu belirgin şekilde daha düşük."

---

## 15. Literatür Özeti (yöntemlerin dayanağı)

- **Düşünce zinciri (CoT):** Wei vd., NeurIPS 2022 — ara adımlarla çözüm.
- **Sıfır örnekli CoT:** Kojima vd., NeurIPS 2022 — "Adım adım düşünelim".
- **Öz-tutarlılık:** Wang vd., ICLR 2023 — çoklu yol + çoğunluk oyu; oy oranı güven göstergesi.
- **PAL:** Gao vd., ICML 2023 — model kodu yazar, yorumlayıcı hesaplar; hesap hatasını ortadan kaldırır.
- **ToRA:** Gou vd., ICLR 2024 — akıl yürütme + SymPy gibi araçlar.
- **Öz-doğrulama:** Weng vd., Findings of EMNLP 2023 — cevabı geri koyup kontrol (yerine koyma testinin temeli).
- **Doğrulama zinciri (CoVe):** Dhuliawala vd., 2023 — bağımsız doğrulama soruları.
- **Süreç denetimi:** Uesato vd. 2022; Lightman vd., ICLR 2024 — doğru cevap ≠ doğru gerekçe.
- **Öz-düzeltme eleştirisi:** Huang vd., ICLR 2024 — dış geri bildirim olmadan model kendini düzeltemez; bu yüzden doğrulama koda dayanır.
- **Kalibrasyon:** Kadavath vd., 2022 — P(True), güven skorunun anlamlılığı; ECE ile ölçülür.
