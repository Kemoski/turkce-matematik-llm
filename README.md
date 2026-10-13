# Türkçe Matematik Sorusu Çözme ve Cevap Doğrulama (Pilot)

Yerel (Ollama) açık kaynaklı LLM'lerle Türkçe matematik sorularını beş yöntemle çözen ve
cevabı modelden bağımsız kontrollerle (kod çalıştırma, uzlaşma, yerine koyma) doğrulayıp
**güven skoru** üreten sistem. Selçuk Üniversitesi Bilgisayar Mühendisliği öğrenci projesi.

| Yöntem | Açıklama | Model çağrısı |
|---|---|---|
| `zero_shot` | Doğrudan cevap (baseline) | 1 |
| `cot` | Düşünce zinciri: adım adım çözüm | 1 |
| `cot_sc` | Öz-tutarlılık: 3 CoT örneği (sıcaklık 0.7) + çoğunluk oyu | 3 |
| `pal` | Model Python kodu yazar, kod sandbox'ta çalışır | 1 |
| `pal_dogrulama` | CoT + PAL + uzlaşma + yerine koyma + güven skoru | 2 |

## 1. Kurulum (Windows)

Gereksinimler: Python 3.11+, [Ollama](https://ollama.com/download), 8 GB VRAM'li bir GPU önerilir.

```powershell
git clone <depo-adresi> llm_soru
cd llm_soru
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Modelleri indirin (her biri birkaç GB):

```powershell
ollama pull qwen3.5:4b
ollama pull qwen3.5:9b
ollama pull gemma4:e4b
ollama list
```

Sözel sorular için veri setini indirin (`veri_setleri/gsm8k_tr_v02/` altına iner):

```powershell
python indir.py gsm8k_tr_v02
```

## 2. Testler

```powershell
pytest                 # gerçek model gerektirmez (sahte Ollama ile)
pytest -m ollama       # gerçek Ollama ile duman testi (Ollama açık olmalı)
```

## 3. Pilot test seti

`data/pilot_test.jsonl` depoda hazırdır (50 sözel + 30 fonksiyon + 20 denklem). Yeniden üretmek için:

```powershell
python -m data.pilot_seti_olustur
```

Çıktı deterministiktir (seed = 42); aynı komut her zaman aynı dosyayı üretir.

## 4. Deneyler

```powershell
# hızlı deneme: tek model, tüm yöntemler, ilk 20 soru
python -m eval.calistir --model qwen3.5:4b --yontem hepsi --n 20

# tek yöntem, tüm set
python -m eval.calistir --model qwen3.5:4b --yontem cot

# tam matris: 3 model × 5 yöntem × 100 soru (bir gece sürer)
python -m eval.calistir --model hepsi --yontem hepsi
```

- `--model`: model adı, virgüllü liste, `hepsi` (kurulu pilot modelleri) veya `tum` (Ollama'daki tüm modeller).
- `--yontem`: yöntem adı, virgüllü liste veya `hepsi`.
- `--veri`: varsayılan `data/pilot_test.jsonl`; bir veri klasörü de verilebilir.
- `--n`: yalnızca ilk N soru.

Sonuçlar `results/<tarih>_<model>_<yontem>.jsonl` dosyalarına **her sorudan sonra** yazılır.
Deney yarıda kesilirse (laptop kapandı, Ctrl+C) aynı komutu tekrar çalıştırın: kayıtlı sorular atlanır.
Ollama kapanırsa betik 3 ardışık bağlantı hatasından sonra durur; Ollama'yı açıp komutu tekrarlayın.

## 5. Analiz

```powershell
python -m eval.analiz --sonuclar results/
```

`results/analiz/` altında: `ozet.csv` (doğruluk, %95 Wilson aralığı, süre, token, PAL kod hata oranı),
`kirilim_tur.csv`, `kirilim_yazim.csv`, `guven_gruplari.csv`, `ece.csv` ve 8 grafik:

| Grafik | Gösterdiği |
|---|---|
| `dogruluk_cubuk.png` | Yöntem × model doğruluk, %95 Wilson hata çubuklarıyla |
| `kirilim_tur.png` | Soru türüne (sözel / fonksiyon / denklem) göre doğruluk |
| `kirilim_yazim.png` | Standart / gayriresmî yazıma göre doğruluk |
| `guven_dogruluk.png` | Güven etiketine göre doğruluk (doğrulamanın kanıtı) |
| `kalibrasyon.png` | Güvenilirlik diyagramı: güven skoru ↔ gerçek doğruluk, ECE |
| `sure_dogruluk.png` | Ortalama süre – doğruluk dengesi |
| `sure_dagilimi.png` | Soru başına süre dağılımı (kutu grafiği) |
| `token.png` | Yönteme göre ortalama token |

Grafikler renksiz basılabilmesi için gri ton ve desenle çizilir. Aynı grafikler arayüzün
**📊 Sonuçlar** sekmesinde de seçilerek görüntülenebilir. Yanlış cevaplar: `results/hatalar.csv`.

## 5b. Zorluk deneyi (v2 seti, 300 soru)

`data/test_v2.jsonl`: 150 sözel + 150 üretilmiş soru; **5 zorluk seviyesinin her birinde 30 + 30**.
Üretilmiş sorularda her seviyenin yarısı gayriresmî yazımlıdır (yazım zorluktan bağımsız tutulur).

| Zorluk | Sözel (gsm8k_tr) | Üretilmiş |
|---|---|---|
| 1 | ≤ 2 çözüm adımı | f(a), 1. derece |
| 2 | 3 adım | f(a) 2. derece; f(a) = b, 1. derece |
| 3 | 4 adım | f(a) 3. derece; f(a) = b 2. derece (pozitif kök); f⁻¹(b) |
| 4 | 5–6 adım | f(a) = b 3. derece; (f∘g)(a); kesirli girdiyle f(a) 3. derece |
| 5 | ≥ 7 adım | f(g(a)) = b (pozitif kök) |

Zorluk, model sonuçlarına bakılmadan `data/zorluk.py` kurallarıyla hesaplanır. Her soruda
`tur`, `alt_tur`, `derece`, `adim`, `ozellikler`, `zorluk`, `yazim` alanları vardır.

```powershell
python -m data.test_v2_olustur        # seti yeniden üretir (deterministik)

# hızlı deneme: her seviyeden karışık 20 soru
python -m eval.calistir --model gemma4:e4b --yontem cot --veri data/test_v2.jsonl --cikti results/v2_deneme --n 20 --karistir

# tam deney (yerel 3 model × 3 yöntem × 300 soru, yaklaşık bir gece)
python -m eval.calistir --model gemma4:e4b,qwen3.5:4b,qwen3.5:9b --yontem zero_shot,cot,pal_dogrulama --veri data/test_v2.jsonl --cikti results/v2

python -m eval.analiz --sonuclar results/v2
```

v2 analizinde ek çıktılar: `model_ozeti.csv` (her model zorluk seviyesine göre kaç soruyu kaç
dakikada çözdü), `soru_matrisi.csv` (her soru × her model/yöntem doğru/yanlış, cevap, süre),
`mcnemar.csv` (model farkları anlamlı mı), `supheli_etiketler.csv` (etiketi şüpheli sorular),
`zorluk_egrisi.png`, `kirilim_alt_tur.png`, `soru_haritasi.png`.

**Bulut modelleri (Ollama):** `ollama signin` ile ollama.com hesabına giriş yapıldıktan sonra bulut
modelleri yerel modellerle aynı API'den çalışır. Kullanılabilir modeller ve kullanım limitleri
ollama.com'da listelenir. Model adını `--model` listesine eklemek yeterlidir. İstek limiti (429),
zaman aşımı gibi geçici hatalar kayda geçer ama tamamlanmış sayılmaz; aynı komut tekrar
çalıştırılınca bu sorular yeniden denenir.

## 6. Arayüz

```powershell
streamlit run app/streamlit_app.py
```

Kenar çubuğundan model, yöntem, sıcaklık ve veri seti seçilir. Sekmeler: test setinden soru,
kendi sorum, karşılaştırma, sonuçlar, toplu test.

## 7. Demo senaryosu

1. **Kendi sorum** sekmesine `fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?` yazın, yöntem `pal_dogrulama`
   → çalıştırılan kod, CoT = PAL = 33, uzlaşma ✅, güven 🟢.
2. Aynı soruyu `zero_shot` ile çözün → model hesap yapmadan tahmin eder ve yanılabilir (qwen3.5:4b ile 26 verdi).
   **Karşılaştırma** sekmesi ikisini yan yana gösterir.
3. **Sonuçlar** sekmesi veya `python -m eval.analiz` → yöntemlere göre doğruluk ve güven gruplarına göre doğruluk.

## 8. Klasör yapısı

```
cozucu/            çekirdek paket
  ayarlar.py       tüm sabitler (Ollama adresi, modeller, sıcaklık, zaman aşımları, tohum)
  model_client.py  Ollama istemcisi (/api/tags, /api/chat)
  cevap.py         cevap ayıklama (\boxed{} > "Cevap:" > son sayı) ve toleranslı karşılaştırma
  veri.py          veri seti okuma (sütun adı otomatik bulma, JSONL)
  solvers/         5 yöntem, ortak arayüz coz(model, soru, ornek) -> dict
  verifiers/       kod sandbox'ı, uzlaşma, yerine koyma, güven skoru
data/              soru üretici + pilot test seti
eval/              deney betiği + analiz
app/               Streamlit arayüzü
tests/             pytest (sahte Ollama ile)
indir.py           veri seti indirici
```

## 9. Sınırlamalar

- Yerine koyma testi yalnızca test setindeki üretilmiş fonksiyon/denklem sorularında çalışır;
  serbest sorularda güven yalnızca CoT–PAL uzlaşmasına dayanır.
- CoT ve PAL aynı modelden geldiği için aynı yanlışta uzlaşabilirler (özellikle soru yanlış anlaşıldığında).
- PAL sandbox'ı AST denetimi + ayrı süreç + zaman aşımıdır; işletim sistemi düzeyinde bir yalıtım değildir.
- n = 100 küçük bir örneklemdir; sonuçlar %95 güven aralıklarıyla birlikte yorumlanmalıdır.
