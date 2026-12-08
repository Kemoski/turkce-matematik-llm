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
pip install -r requirements.lock.txt
```

`requirements.lock.txt` sürümleri sabitler: deneyi çalıştıran bilgisayarlar aynı paketleri kullanır.
Bağımlılık eklenince `requirements.txt` güncellenir ve dosya şu komutla yeniden üretilir:
`uv pip compile requirements.txt -o requirements.lock.txt --universal --python-version 3.12`.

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
Her seviyede sözel ve üretilmiş soruların yarısı gayriresmî yazımlıdır (yazım zorluktan bağımsız
tutulur). Gayriresmî sözel sorular Türkçe karaktersiz, küçük harfli ve noktalamasızdır
("timothynin georgeun sahip oldugu kalemlerin uc kati kadar kalemi var ...").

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

# tuzak (çözülemez) sorular: aynı klasöre yazılır, analizde ayrı raporlanır (40 soru, kısa)
python -m eval.calistir --model gemma4:e4b,qwen3.5:4b,qwen3.5:9b --yontem zero_shot,cot,pal_dogrulama --veri data/tuzak_sorular.jsonl --cikti results/v2

python -m eval.analiz --sonuclar results/v2
```

Ek deney seçenekleri:

| Seçenek | Ne yapar |
|---|---|
| `--dusunme` | Modelin düşünme (thinking) modunu açar; kayıtlarda model adı `+dusunme` ekiyle ayrı tutulur |
| `--on-kontrol-kapali` | Kural tabanlı ön kontrolü kapatır (modelin kendi başına hatalı soruyu tanıma başarısı için) |
| `--model "a\|b"` | `pal_dogrulama`'da çapraz doğrulama: CoT a modelinde, PAL b modelinde çalışır |
| `--karistir` | `--n` ile birlikte her zorluktan karışık bir alt küme seçer |

v2 analizinde ek çıktılar: `model_ozeti.csv` (her model zorluk seviyesine göre kaç soruyu kaç
dakikada çözdü), `soru_matrisi.csv` (her soru × her model/yöntem doğru/yanlış, cevap, süre),
`mcnemar.csv` (model farkları anlamlı mı), `supheli_etiketler.csv` (etiketi şüpheli sorular),
`tanimsiz_tespiti.csv` (tuzak yakalama ve yanlış alarm oranı), `zorluk_egrisi.png`,
`kirilim_alt_tur.png`, `soru_haritasi.png` ve **`karsilastirma.xlsx`**.

**Excel karşılaştırma dosyası** (`<sonuçlar>/analiz/karsilastirma.xlsx`, ayrıca `python -m eval.excel_rapor`):
- *Özet* ve *Zorluk* sayfaları: her model/yöntemin doğruluğu, soru sayısı ve süresi; zorluk 1–5 ayrı ayrı.
  Sayılar *Kayıtlar* sayfasından formülle (COUNTIFS/SUMIFS) hesaplanır.
- *Soru Matrisi*: her satır bir soru, her sütun bir model/yöntem, hücre ✓ veya ✗. Sorular zorluğa göre
  gruplanır; gri grup satırı o gruptaki doğruluğu gösterir ve soldaki [−]/[+] ile açılıp kapanır.
- Pilot sonuçları için de üretilir: pilot sorulara aynı zorluk kuralı geriye dönük uygulanır.

**Bulut modelleri (Ollama):** `ollama signin` ile ollama.com hesabına giriş yapıldıktan sonra bulut
modelleri yerel modellerle aynı API'den çalışır. Kullanılabilir modeller ve kullanım limitleri
ollama.com'da listelenir. Model adını `--model` listesine eklemek yeterlidir. İstek limiti (429),
zaman aşımı gibi geçici hatalar kayda geçer ama tamamlanmış sayılmaz; aynı komut tekrar
çalıştırılınca bu sorular yeniden denenir.

## 5c. Ana set: 4 konu × 3 zorluk (asıl deney)

Pilot ve v2 setlerinden sonra asıl deney seti: **sözel problem, denklem, fonksiyon ve sayılar**
konularının her birinde **Kolay / Orta / Zor** seviyeleri, her hücrede 100–150 soru (toplam 1.200–1.500).
Zorluk ekipçe **elle** etiketlenir ("Veri Seti Etiketleme Kılavuzu": kaç adım ve kaç kavram gerektiği;
kaba ölçü kolay = ortaokul, orta = lise, zor = yarışma). Model sonuçlarına bakılmaz.

**1. Etiketleme dosyaları.** `etiketleme/` klasörüne konur (soru metinleri içerdiği için depoya girmez):

```
etiketleme/etiketleme_sozel.xlsx      etiketleme_denklem.xlsx
etiketleme/etiketleme_fonksiyon.xlsx  etiketleme_sayilar.xlsx
etiketleme/ceviriler.csv              (isteğe bağlı: soru_id, soru_tr — sonradan çevrilen sorular)
```

Sütunlar: `soru_id, konu, soru_tr, soru_en, cevap, bizim_zorluk, etiketleyen, notlar`.
`notlar` sütununda "konu dışı", "kararsız" veya "cevap şüpheli" yazan sorular sete alınmaz.

**2. İki etiketleyicinin uyumu** (isteğe bağlı; yalnızca aynı sorular iki kişice etiketlendiyse: Cohen kappa, ağırlıklı kappa, karışıklık tablosu):

```powershell
python -m data.etiket_uyumu etiketleme\ali\etiketleme_sozel.xlsx etiketleme\ikbal\etiketleme_sozel.xlsx --cikti anlasmazliklar.csv
```

**3. Seti kurma** (her hücreden sabit tohumla en fazla N soru; Türkçesi olanlar önce seçilir):

```powershell
python -m data.ana_set_olustur --hucre 100
```

Çıktılar: `data/ana_set.jsonl` (deney seti; `zorluk` 1–3, `zorluk_etiket` Kolay/Orta/Zor),
`data/ana_set_secim.csv` (seçilen soruların listesi), `data/ana_set_ceviri_bekleyen.csv`
(Türkçesi henüz olmayanlar; çevrilince `ceviriler.csv`'ye eklenip komut tekrar çalıştırılır).
Komut her hücrede kaç soru olduğunu ve eksik kalan hücreleri yazdırır.
Hücre içi sıra sabit tohumla karışıktır; deney hücrenin ilk N sorusunu aldığı için bu sıra kaynak
dağılımını korur. Deney seti depoya girmez, iki bilgisayar aynı `ana_set.jsonl` dosyasını doğrudan paylaşır.

**4. Deney ve analiz.** Kılavuzdaki 1. aşama için her hücreden ilk 50 soru:

```powershell
python -m eval.calistir --model hepsi --yontem hepsi --veri data\ana_set.jsonl --cikti results\ana --hucre 50
python -m eval.analiz --sonuclar results\ana
```

**Parça parça çalıştırma (önerilen).** `eval/partlar.py` işi 9 numaralı parçaya böler (3 aşama × 3 model;
her parça tek model). 1. aşama hücre başına 50, 2. aşama 100 soruda `cot`, `pal`, `pal_dogrulama` ve
`zero_shot` çalıştırır; 3. aşama en pahalı yöntem olan `cot_sc`'yi hücre başına 50 soruda çalıştırır.
`pal_dogrulama` model çağırmaz: sıcaklık 0'da aynı istek aynı yanıtı verdiği için `cot` ve `pal`
yanıtlarını `results/ana/onbellek/` klasöründen alır (kayıttaki süre o yanıtların gerçek süresidir).

```powershell
python -m eval.partlar                        # liste: hangi parça bitti, ne kadar kaldı
python -m eval.partlar hepsi                  # bitmemiş tüm parçaları sırayla çalıştır (gece için)
python -m eval.partlar sonraki                # bitmemiş ilk parçayı çalıştır
python -m eval.partlar sonraki --dakika 120   # en fazla 2 saat çalış, sonra dur
python -m eval.partlar 4                      # belirli bir parçayı çalıştır
```

**İki bilgisayarda bölüşme.** Her parça tek modelden oluştuğu için iş modele göre bölünür
(1200 soruluk sette tahminen bilgisayar başına 14–15 saat):

```powershell
python -m eval.partlar sonraki --model qwen3.5:4b,gemma4:e4b   # 1. bilgisayar
python -m eval.partlar sonraki --model qwen3.5:9b              # 2. bilgisayar
```

Ek model denemek için adını `--model` ile vermek yeterlidir (`ollama list`teki ad); parçaları otomatik oluşur.

Koşullar: iki bilgisayarda **aynı** `data/ana_set.jsonl` (her kayıt setin parmak izini saklar;
farklıysa `eval.partlar` uyarır) ve `ollama list` çıktısında aynı model kimlikleri (ID).
Birleştirmek için 2. bilgisayarın `results/ana/*.jsonl` dosyaları 1. bilgisayarın `results/ana/`
klasörüne kopyalanır; dosya adlarında model adı olduğundan çakışmaz. Doğruluk sonuçları
bilgisayardan etkilenmez; **süreler** ise donanıma bağlıdır, bu yüzden süre karşılaştırması
yalnızca aynı bilgisayarda çalışan modeller arasında yapılmalıdır.

Kesinti sorun değildir; aynı komut kaldığı yerden devam eder. Süre tahminleri önce pilot
deneyden, deney ilerledikçe ölçülen sürelerden hesaplanır. `eval.calistir` de `--dakika` alır.

Analiz ana sette ek olarak `konu_zorluk.csv` / `konu_zorluk.png` (hangi model hangi konuda ve hangi
zorlukta takılıyor) üretir; grafik ve Excel'deki zorluk adları Kolay / Orta / Zor olarak gösterilir.
Excel dosyasında **Konu × Zorluk** sayfası vardır. Web arayüzünde test setinden soru getirirken
"Ana set" seçilip konu ve zorluk filtrelenebilir.

## 5d. Dil deneyi: aynı sorular İngilizce

Ana setteki 1162 sorunun aynıları İngilizce metinleriyle ve **İngilizce prompt şablonlarıyla** çözülür,
sonra Türkçe sonuçlarla soru soru karşılaştırılır. Türkçe şablonlar ve Türkçe sonuçlar değişmez.
Öz-tutarlılık (cot_sc) süre nedeniyle çalıştırılmaz; zero_shot, cot, pal ve pal_dogrulama çalışır.

```powershell
python -m data.ana_set_olustur --dil en          # data/ana_set_en.jsonl (aynı sorular, aynı sıra)
python -m eval.partlar --dil en --model qwen3.5:4b                    # liste ve süre tahmini
python -m eval.partlar hepsi --dil en --model qwen3.5:4b,gemma4:e4b   # çalıştır → results/ana_en
python -m eval.dil_karsilastir                   # results/ana ↔ results/ana_en → results/ana_en/dil
```

`--dil en` setin dilini denetler (İngilizce talimatla Türkçe soru çözülmez) ve kayıtlara
`prompt_dili: en` yazar. Karşılaştırma yalnızca iki dilde de çözülmüş (id, model, yöntem) üçlülerini
kullanır ve her model × yöntem için McNemar testi uygular. İki bilgisayar aynı `ana_set_en.jsonl`
dosyasını kullanmalıdır (parmak izi listede görünür).

### Arapça ve Çince

Arapça (`ar`) ve Çince (`zh`) setler İngilizce setten **yerel modelle çevrilir** (varsayılan `gemma4:e4b`,
sıcaklık 0). Prompt şablonları da o dildedir (`cozucu/solvers/promptlar.py`); cevap ayıklayıcı Arapça
(٣٫٥) ve tam genişlikli (１２) rakamları okur.

```powershell
python -m data.cevir --dil ar                    # data/ana_set_ar.jsonl  (~30–75 dk, kaldığı yerden devam eder)
python -m data.cevir --dil zh                    # data/ana_set_zh.jsonl
python -m eval.partlar hepsi --dil ar --model gemma4:e4b,qwen3.5:9b   # → results/ana_ar
python -m eval.partlar hepsi --dil zh --model gemma4:e4b,qwen3.5:9b   # → results/ana_zh
python -m eval.dil_karsilastir --dil hepsi       # her dil için TR karşılaştırması + results/dil_tum (4 dil yan yana)
```

Her çeviri otomatik denetlenir: kaynaktaki her sayı çeviride bulunmalı, LaTeX komutları düşmemeli, metin
hedef dilde olmalı. Geçmeyen çeviri bir kez yeniden denenir; yine geçmezse `ceviri_kontrol: false` olur
ve `data/ana_set_<dil>_kontrol.csv` dosyasına yazılır. Elle denetimde bulunan hatalar
`data/ana_set_<dil>_duzeltme.json` dosyasında tutulur ve son dosya her yazıldığında uygulanır (modelin ilk
çevirisi kayıtta `ceviri_ilk` alanında kalır). Çeviri bitmişse `python -m data.cevir --dil ar` model
çağırmadan yalnızca son dosyayı yeniden yazar. **Sınırlılıklar:** (1) Otomatik denetim
yazıyla yazılmış sayıların ("six" → "iki") ya da isimlerin yanlış çevrilmesini yakalayamaz; çeviriler
insan tarafından denetlenmemiştir. (2) Çeviri modeli test edilen modellerden biridir; o modelin kendi
çevirisini çözmesi hafif avantaj sağlayabilir. Raporda belirtilmelidir.

### Sonuçlar (Aralık 2026)

Altı model dört dilde de tamamlandı (toplam 115.152 çözüm). Düşünce zinciri (`cot`) doğruluğu, aynı 1.162 soru:

| Model | Türkçe | İngilizce | Arapça | Çince |
|---|---|---|---|---|
| gemma4:e4b | 89,9 | 93,9 | 91,6 | 90,8 |
| qwen3.5:9b | 85,3 | 93,7 | 86,7 | 90,1 |
| qwen3.5:4b | 80,5 | 90,4 | 71,9 | 87,3 |
| qwen2.5-coder:7b | 58,8 | 83,7 | 61,9 | 77,7 |
| phi4-mini | 50,6 | 71,5 | 54,5 | 63,9 |
| phi3.5-mini | 25,6 | 60,6 | 38,2 | 47,3 |

Bütün yöntemlerin özet tabloları `docs/sonuclar/<dil>/` altındadır (doğruluk, güven grupları, ECE, konu ve zorluk
kırılımları, McNemar, Türkçeyle fark). Ham kayıtlar (`results/`) soru metinlerini içerdiği için depoya girmez.
Yorumlar rapordadır: `docs/teslim/Bitirme_Projesi_Raporu_Ana_Deney.pdf`.

## 6. Arayüz

**Web arayüzü (önerilen, HTML/CSS/JS):**

```powershell
python -m api.sunucu
```

Tarayıcıda http://127.0.0.1:8000 açılır (yalnızca bu bilgisayardan erişilebilir). Sekmeler:
- **Soru Çöz:** soruyu yaz ya da test setinden rastgele getir → cevap, güven etiketi, CoT/PAL uzlaşması,
  numaralı çözüm adımları (matematik ifadeleri düzgün gösterilir), kodun hesapladığı ara değerler,
  çalıştırılan kod ve **"Sade dille açıkla"** düğmesi (çözümü öğrenci diliyle anlatan ek model çağrısı).
- **Karşılaştır:** aynı soruyu iki model/yöntemle yan yana çözer.
- **Sonuçlar:** sonuç klasörü seçilir; zorluk tablosu, 11 grafik, soru gezgini (✓/✗), Excel indirme.

**Streamlit arayüzü (ilk sürüm, hâlâ çalışır):** `streamlit run app/streamlit_app.py`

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
  cevap.py         cevap ayıklama (\boxed{} > "Cevap:" > son sayı), TANIMSIZ tespiti, toleranslı karşılaştırma
  veri.py          veri seti okuma (sütun adı otomatik bulma, JSONL)
  on_kontrol.py    kural tabanlı ön kontrol (tanımlanmamış fonksiyon soruluyor mu?)
  aciklama.py      çözümü adımlara bölme ve "sade dille açıkla"
  solvers/         5 yöntem, ortak arayüz coz(model, soru, ornek) -> dict; promptlar.py
  verifiers/       kod sandbox'ı, uzlaşma, yerine koyma, güven skoru
data/              soru üreticiler (pilot, v2, tuzak), zorluk kuralı, test setleri,
                   ana set kurma (ana_set_olustur.py) ve etiket uyumu (etiket_uyumu.py)
eval/              deney betiği, analiz, Excel raporu
api/ + web/        web arayüzü (FastAPI + HTML/CSS/JS)
app/               Streamlit arayüzü
tests/             pytest (sahte Ollama ile)
indir.py           veri seti indirici
```

## 8b. Pilot sonrası değişiklikler (prompt sürümü v2)

Pilot deney (`results/`) prompt **v1** ile yapıldı; v2 setindeki deneyler **v2** ile yapılır.
Her kayıtta `ayarlar.prompt_surumu` saklanır.

| Değişiklik | Neden |
|---|---|
| `pal_dogrulama` anlaşmazlıkta CoT cevabını seçer (önce PAL'ı seçiyordu) | Pilotta anlaşmazlıklarda CoT çok daha sık haklıydı (qwen3.5:4b sözelde 14'e 1) |
| PAL hata verip CoT cevabı kaldığında güven skoru 0 yerine 0,85 | Bu "orta" grup %95–100 doğruydu; eski skor kalibrasyonu bozuyordu |
| PAL prompt'una SymPy `Eq`/`solve` örneği; kod hata verirse hata mesajıyla bir kez düzelttirme | PAL kodlarının %8–19'u hatalıydı, çoğu yanlış SymPy kullanımı |
| Prompt'larda TANIMSIZ kuralı + kural tabanlı ön kontrol + 40 tuzak soru | Hatalı/çözülemez sorulara sayı uydurulmaması; yakalama ve yanlış alarm ölçülür |
| Gayriresmî sözel sorular | Pilotta yazım etkisi soru türüyle karışıyordu |
| Girdi token sayısı, `--dusunme`, çapraz model, zaman aşımı/429 tekrar denemesi | Ölçüm eksikleri ve bulut modelleri |

## 9. Sınırlamalar

- Yerine koyma testi yalnızca test setindeki üretilmiş fonksiyon/denklem sorularında çalışır;
  serbest sorularda güven yalnızca CoT–PAL uzlaşmasına dayanır.
- CoT ve PAL aynı modelden geldiği için aynı yanlışta uzlaşabilirler (özellikle soru yanlış anlaşıldığında).
- PAL sandbox'ı AST denetimi + ayrı süreç + zaman aşımıdır; işletim sistemi düzeyinde bir yalıtım değildir.
- n = 100 küçük bir örneklemdir; sonuçlar %95 güven aralıklarıyla birlikte yorumlanmalıdır
  (v2 setinde her zorluk seviyesinde 60 soru vardır; model farkları için McNemar testi raporlanır).
- gsm8k_tr_v02 çevirisinde bazı soruların etiketi hatalıdır (ör. birim çevirisi hatası);
  `supheli_etiketler` tablosu bunları elle inceleme için listeler.
- Veri setleri depoya konmaz (`veri_setleri/`). gsm8k_tr_v02'nin veri kartında lisans belirtilmemiştir;
  depodaki test setleri bu setten seçilmiş soruları içerir, bu yüzden depo özel tutulmaktadır.
