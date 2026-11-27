// Ana deney raporu: 3., 4. ve 5. bölümler (rapor_ana_olustur.py bu parçayı rapor_olustur.js'in kopyasına yerleştirir)
H1("MATERYAL VE YÖNTEM");
H2("Donanım, Yazılım ve Modeller");
P("Deneyler iki dizüstü bilgisayarda yürütülmüştür. Birinci bilgisayarın özellikleri Çizelge 3.1’de verilmiştir; ikinci bilgisayar qwen3.5:4b modelinin tüm çözümleri ile phi3.5 modelinin düşünce zinciri ve öz-tutarlılık çözümleri için kullanılmıştır. Modeller, açık kaynaklı dil modellerini yerel olarak çalıştıran Ollama sunucusu üzerinden kullanılmıştır (Anonymous, 2026b). Ekran kartı belleğinin 8 GB olması, kullanılabilecek modellerin boyutunu sınırlayan asıl etkendir. Bu nedenle 4–9 milyar parametreli modeller seçilmiş ve tümü ağırlıkları yaklaşık 4 bite sıkıştırılmış (Q4) sürümleriyle kullanılmıştır. Doğruluk sonuçları bilgisayardan etkilenmez; ancak süreler donanıma bağlı olduğundan süre karşılaştırmaları yalnızca aynı bilgisayarda çalışan modeller arasında yorumlanmıştır.");
CIZELGE("Kullanılan donanım, yazılım ve modeller", ["Bileşen", "Özellik"], [
  ["Ekran kartı", "NVIDIA RTX 4060 Laptop, 8 GB VRAM"],
  ["İşlemci / bellek", "AMD Ryzen 5 7640HS / 16 GB"],
  ["Model sunucusu", "Ollama 0.40 (yerel HTTP arayüzü)"],
  ["Genel modeller", "gemma4:e4b (6.6 GB), qwen3.5:9b (6.6 GB), qwen3.5:4b (3.3 GB)"],
  ["Küçük modeller", "phi4-mini (3.8 milyar parametre, 2.5 GB), phi3.5-mini (3.8 milyar parametre, 2.4 GB)"],
  ["Kod modeli", "qwen2.5-coder:7b (7.6 milyar parametre, 4.7 GB)"],
  ["Yazılım", "Python 3.12, SymPy, pandas, matplotlib, FastAPI, pytest"],
], [1, 2.6]);
P("Modeller üç gruptan seçilmiştir. Gemma 4 ve Qwen3.5 modelleri genel amaçlı, güncel modellerdir. Phi-4-mini ve Phi-3.5-mini, aynı ailenin iki kuşağından küçük modellerdir. Qwen2.5-Coder ise kod yazmak için eğitilmiş bir modeldir ve programla çözme yönteminin kod yazma becerisiyle ilişkisini incelemek için eklenmiştir. Matematiğe özel eğitilmiş MiMo-7B-RL modeli ön denemede tek bir yanıt için 4096 token sınırını aştığından ve tam deneyi yaklaşık 74 saat süreceğinden deneye dâhil edilmemiştir.");

H2("Soru Havuzunun Oluşturulması");
P("Ana deneyin sorularını içeren soru havuzu dört konudan ve üç zorluk seviyesinden oluşturulmuştur. Konular sözel problem, denklem, fonksiyon ve sayılardır; zorluk seviyeleri Kolay, Orta ve Zor’dur. Havuz üç adımda kurulmuştur: aday soruların toplanması, adayların elle etiketlenmesi ve etiketlere göre son setin seçilmesi.");
H3("Aday soruların toplanması");
P("Aday sorular, Bölüm 2.2’de tanıtılan üç açık veri kümesinden ve bu proje için yazılan bir soru üreticisinden alınmıştır (Çizelge 3.2). Sözel problemler, Cobbe ve ark. (2021) tarafından hazırlanan GSM8K veri kümesinin insan denetimli Türkçe sürümünden (Anonymous, 2026a) alınmıştır. Denklem, fonksiyon ve sayılar soruları Hendrycks ve ark. (2021) tarafından hazırlanan MATH veri kümesinin cebir, orta düzey cebir, kalkülüs öncesi ve sayılar teorisi bölümlerinden ve Saxton ve ark. (2019) tarafından hazırlanan DeepMind Mathematics veri kümesinin doğrusal denklem ve polinom değeri modüllerinden alınmıştır. Zor denklem hücresini tamamlamak için ayrıca cevapları SymPy sembolik matematik kütüphanesiyle (Meurer ve ark., 2017) hesaplanan 23 denklem sorusu üretilmiştir. İngilizce kaynaklı soruların Türkçe metinleri etiketleme dosyalarında tutulmuş ve etiketleme sırasında gözden geçirilmiştir.");
CIZELGE("Konulara göre aday soruların kaynakları", ["Konu", "Kaynak", "Aday soru", "Sette"], [
  ["Sözel problem", "GSM8K Türkçe sürümü (Cobbe ve ark., 2021)", "598", "300"],
  ["Denklem", "MATH cebir ve orta düzey cebir; DeepMind doğrusal denklem; üretilmiş denklemler", "637", "300"],
  ["Fonksiyon", "MATH cebir, orta düzey cebir ve kalkülüs öncesi; DeepMind polinom değeri", "450", "297"],
  ["Sayılar", "MATH sayılar teorisi (Hendrycks ve ark., 2021)", "450", "265"],
  ["Toplam", "", "2,135", "1,162"],
], [1.2, 3.8, 0.9, 0.8]);
H3("Zorluk seviyelerinin etiketlenmesi");
P("Soruların zorluğu, model sonuçlarına bakılmadan iki proje üyesi tarafından elle etiketlenmiştir. Zorluğun model sonuçlarından türetilmesi, modellerin daha sonra aynı zorluğa göre karşılaştırılmasını döngüsel hâle getireceği için bu yol seçilmiştir. Etiketlemede ekipçe hazırlanan bir kılavuz kullanılmıştır. Kılavuza göre zorluk, sorunun kaç işlem adımı ve kaç matematiksel kavram gerektirdiğine göre belirlenmiştir. Kaba bir ölçü olarak Kolay ortaokul, Orta lise, Zor ise yarışma düzeyine karşılık gelmektedir.");
P("Etiketleyiciye her soru için veri kümesinin kendi zorluk bilgisinden türetilen bir öneri gösterilmiştir. Bu öneri GSM8K sorularında çözümdeki adım sayısından, MATH sorularında veri kümesinin 1–5 arasındaki seviyesinden elde edilmiştir. Etiketleyiciler 2,135 sorunun 695’inde (%33) bu öneriyi değiştirmiştir. Sözel ve denklem soruları birinci proje üyesi, fonksiyon ve sayılar soruları ikinci proje üyesi tarafından etiketlenmiştir. Etiketleme sırasında konusu uymayan sorular “konu dışı”, zorluğuna karar verilemeyen sorular “kararsız”, cevabı hatalı olabilecek sorular “cevap şüpheli” notuyla işaretlenmiştir. Sözel sorulardan 24’ünün çevirisi ve 2’sinin cevabı, denklem sorularından 1’inin cevabı düzeltilmiş; her düzeltme gerekçesiyle birlikte dosyalarda kayıt altına alınmıştır.");
H3("Eleme ve son setin seçilmesi");
P("Etiketlenen adaylardan son set bir yazılım aracıyla, şu kurallara göre seçilmiştir: “konu dışı”, “kararsız” ya da “cevap şüpheli” notu taşıyan sorular alınmamıştır; cevabı tek bir sayı (tam sayı, ondalık sayı ya da kesir) olmayan sorular alınmamıştır, çünkü sistem tek bir sayısal cevabı karşılaştırmaktadır; aynı metne sahip ikinci bir soru alınmamıştır. Bu kurallarla 307 soru elenmiştir: 261’i konu dışı, 33’ü kararsız, 12’si cevap şüpheli ve 1’i birden fazla cevaplı olduğu için. Kalan 1,828 sorudan her konu ve zorluk hücresine en fazla 100 soru, sabit bir tohum değeriyle rastgele seçilmiştir. Üst sınır, hücrelerin deneyde eşit ağırlıkta temsil edilmesi ve toplam deney süresinin bir gecelik çalışmalara sığması için konmuştur. Elde edilen 1,162 soruluk setin hücrelere dağılımı Çizelge 3.3’te verilmiştir.");
CIZELGE("Ana setin konu ve zorluk hücrelerine dağılımı", ["Konu", "Kolay", "Orta", "Zor", "Toplam"], [
  ["Sözel problem", "100", "100", "100", "300"],
  ["Denklem", "100", "100", "100", "300"],
  ["Fonksiyon", "97", "100", "100", "297"],
  ["Sayılar", "100", "100", "65", "265"],
  ["Toplam", "397", "400", "365", "1,162"],
], [1.6, 1, 1, 1, 1]);
P("İki hücrede 100 soruya ulaşılamamıştır: Kolay fonksiyon hücresinde 97, Zor sayılar hücresinde 65 uygun aday bulunmuştur. Bu hücrelerde güven aralıkları diğerlerinden biraz daha geniştir. Setin dosyası her kayıtta saklanan bir parmak izi (dosya içeriğinin özeti) ile tanımlanmıştır; böylece iki bilgisayarda yapılan çözümlerin aynı soru setiyle yapıldığı doğrulanmıştır.");

H2("Çözüm Yöntemleri");
P("Literatürden alınan beş çözüm yöntemi uygulanmıştır (Çizelge 3.4). Yöntemlerin hiçbiri model eğitimi gerektirmez; tümü hazır bir modelin üzerine eklenen çalışma biçimleridir. Tüm modellere aynı prompt şablonları gönderilmiş ve modellerden nihai cevabı \\boxed{} içine yazmaları istenmiştir. Sıcaklık parametresi 0 alınarak her çalıştırmada aynı cevabın elde edilmesi sağlanmıştır; yalnızca öz-tutarlılık yöntemi farklı çözüm yolları üretebilmek için 0.7 sıcaklık kullanmaktadır. Prompt şablonları EK-1’de verilmiştir.");
CIZELGE("Karşılaştırılan çözüm yöntemleri", ["Yöntem", "Açıklama", "Model çağrısı", "Dayanak"], [
  ["zero_shot", "Model yalnızca sayısal cevabı yazar; karşılaştırma tabanı olarak kullanılır", "1", "—"],
  ["cot", "Model soruyu adım adım çözer ve her adımı yazar", "1", "Wei ve ark., 2022; Kojima ve ark., 2022"],
  ["cot_sc", "Düşünce zinciri 3 kez çalıştırılır, çoğunluk oyu alınır", "3", "Wang ve ark., 2023"],
  ["pal", "Model Python kodu yazar, kod güvenli ortamda çalışır", "1–2", "Gao ve ark., 2023"],
  ["pal_dogrulama", "cot ve pal birlikte çalışır; uzlaşma, yerine koyma ve güven skoru", "2–3", "Weng ve ark., 2023"],
], [1.2, 3.3, 0.9, 2]);

H2("Doğrulama Katmanı");
P("Doğrulama katmanının temel ilkesi, cevabın doğruluğunun modelin kendisine sorulmadan, modelden bağımsız kontrollerle denetlenmesidir. Bu ilke, Huang ve ark. (2024) çalışmasının dış geri bildirim olmadan modellerin kendi akıl yürütmelerini güvenilir biçimde düzeltemediği yönündeki bulgusuna dayanmaktadır. Sistemin bir soruyu işleme akışı Şekil 3.1’de gösterilmiştir.");
SEKIL(path.join(SEKIL_DIR, "akis_semasi.png"), "Sistemin bir soruyu çözme ve doğrulama akışı", 470);
P("PAL yönteminde modelin yazdığı kod güvenilmez kabul edilmiştir. Kod önce soyut sözdizimi ağacına (AST) çevrilerek denetlenir: yalnızca math, fractions ve sympy kütüphanelerine izin verilir; dosya, işletim sistemi ve ağ erişimi sağlayan modüller ile eval ve exec gibi fonksiyonlar reddedilir. Denetimi geçen kod ayrı bir süreçte, 10 saniyelik zaman sınırıyla çalıştırılır. Kod hata verirse hata mesajı modele geri verilerek kod bir kez düzelttirilir.");
P("pal_dogrulama yönteminde düşünce zinciri ve PAL cevapları karşılaştırılır. İki cevap göreli olarak 10⁻⁴’ten küçük bir farkla eşitse uzlaşma vardır ve ortak cevap seçilir. Uzlaşma yoksa düşünce zinciri cevabı seçilir; bu öncelik, 100 soruluk pilot deneyde iki yöntemin anlaşmadığı 22 sözel sorunun 14’ünde düşünce zincirinin, yalnızca 1’inde PAL’ın haklı çıkması üzerine belirlenmiştir. Ana setteki sorular veri kümelerinden alındığı için fonksiyon ifadesi ayrıca kaydedilmemiştir; bu nedenle ana deneyde cevabı soruya geri koyma (yerine koyma) testi uygulanmamış ve güven yalnızca uzlaşmaya dayanmıştır. Her cevap için yüksek, orta ve düşük güven etiketi ile 0–1 aralığında sayısal bir skor üretilmiştir (Eşitlik 3.1):");
DENKLEM("skor = 0.6·u + 0.4·y");
P("Burada u uzlaşma göstergesi (aynı: 1, farklı: 0), y ise yerine koyma testinin sonucudur; test yapılamıyorsa skor u’ya eşittir. PAL kodu hata verdiği için uzlaşma ölçülemiyorsa u yerine 0.85 kullanılır. Uzlaşan cevaplar yüksek, PAL’ın hata verdiği cevaplar orta, iki yöntemin farklı sonuç verdiği cevaplar düşük güvenli olarak etiketlenir. Öz-tutarlılık yönteminde ise güven, üç çözümden kaçının aynı cevabı verdiğine (oy oranına) göre belirlenir.");

H2("Deney Düzeni ve Değerlendirme Ölçütleri");
P("Her model, dört yöntemle (zero_shot, cot, pal, pal_dogrulama) 1,162 sorunun tamamını çözmüştür. Üç model çağrısı gerektiren ve en uzun süren öz-tutarlılık yöntemi, her konu ve zorluk hücresinden 50 soru olmak üzere 600 soruda çalıştırılmıştır. Böylece altı model için toplam 31,488 çözüm yapılmıştır. pal_dogrulama yöntemi, aynı sorunun cot ve pal yanıtlarını yeniden model çağırmadan kullanmıştır; sıcaklık 0’da aynı istek aynı yanıtı verdiği için bu sonucu değiştirmez, yalnızca süreyi kısaltır. Bir yanıt en fazla 4096 token uzunluğunda olabilir. Deney, her soru çözüldükçe diske yazan ve yarıda kesildiğinde kaldığı yerden devam eden parçalara bölünerek gece çalışmalarıyla tamamlanmıştır.");
P("Temel ölçüt doğruluktur: doğru cevaplanan soruların toplam soru sayısına oranı. Doğruluğun %95 güven aralığı Wilson (1927) yöntemiyle Eşitlik 3.2 kullanılarak hesaplanmıştır; burada p̂ ölçülen oran, n soru sayısı ve z = 1.96’dır:");
DENKLEM("GA = [ p̂ + z²/(2n) ± z·√( p̂(1 − p̂)/n + z²/(4n²) ) ] / (1 + z²/n)");
P("Güven skorunun ne kadar isabetli olduğu, Guo ve ark. (2017) tarafından tanımlanan beklenen kalibrasyon hatası (ECE) ile ölçülmüştür. Skorlar beş eşit kutuya ayrılır ve her kutudaki ortalama güven ile gerçek doğruluk arasındaki fark, kutudaki cevap oranıyla ağırlıklandırılarak toplanır (Eşitlik 3.3). ECE 0’a ne kadar yakınsa güven skoru o kadar güvenilirdir:");
DENKLEM("ECE = Σ (|B_k| / n) · |doğruluk(B_k) − güven(B_k)|");
P("İki modelin aynı sorulardaki farkı McNemar (1947) testiyle sınanmıştır. Bu test yalnızca iki modelden birinin doğru bildiği soruları sayar; 0.05’ten küçük olasılık değerleri anlamlı fark olarak yorumlanmıştır.");

H2("Yazılım Mimarisi ve Kullanıcı Arayüzü");
P("Yazılım dört katmanlı olarak tasarlanmıştır: model sunucusuyla iletişim ve cevap ayıklama; kod çalıştırma, uzlaşma ve güven hesaplama modüllerinden oluşan doğrulama katmanı; ortak bir arayüzle tanımlanmış beş çözüm yöntemi; deney, analiz ve kullanıcı arayüzü. Sistemin doğruluğu, gerçek bir model gerektirmeyen ve model sunucusunu taklit eden 356 otomatik testle denetlenmektedir. Web arayüzünde kullanıcı model ve yöntemi seçip sorusunu yazdığında cevap, güven etiketi, çözüm adımları ve çalıştırılan kod gösterilmektedir (Şekil 3.2). Yazılımın klasör yapısı ve komutları EK-3’te verilmiştir.");
SEKIL(path.join(SEKIL_DIR, "sekil_ui_pal_dogrulama.png"), "Web arayüzünde pal_dogrulama yöntemiyle bir fonksiyon sorusunun çözümü", 580);

// ======================================================================
// 4. ARAŞTIRMA BULGULARI VE TARTIŞMA
// ======================================================================
H1("ARAŞTIRMA BULGULARI VE TARTIŞMA");
P("Bu bölümde 1,162 soruluk ana setle yapılan deneyin bulguları sunulmaktadır. Altı model ve beş yöntemle toplam 31,488 çözüm yapılmıştır. Her sorunun her model ve yöntemdeki doğru/yanlış sonucu ayrı bir hesap tablosu dosyasında verilmiş, bir örneği EK-4’te gösterilmiştir.");
H2("Genel Doğruluk");
CIZELGE("Model ve yönteme göre doğruluk (%)", ["Model", "zero_shot", "cot", "cot_sc*", "pal", "pal_dogrulama"], [
  ["gemma4:e4b", "17.6 (16–20)", "**89.8 (88–92)**", "90.0 (87–92)", "84.9 (83–87)", "89.8 (88–92)"],
  ["qwen3.5:9b", "20.9 (19–23)", "85.2 (83–87)", "88.3 (86–91)", "74.2 (72–77)", "85.2 (83–87)"],
  ["qwen3.5:4b", "13.0 (11–15)", "80.4 (78–83)", "82.7 (79–86)", "69.2 (66–72)", "80.4 (78–83)"],
  ["qwen2.5-coder:7b", "18.3 (16–21)", "58.8 (56–62)", "61.5 (58–65)", "61.4 (58–64)", "58.9 (56–62)"],
  ["phi4-mini", "20.7 (18–23)", "50.5 (48–53)", "50.2 (46–54)", "48.3 (45–51)", "50.5 (48–53)"],
  ["phi3.5-mini", "19.4 (17–22)", "25.6 (23–28)", "26.3 (23–30)", "35.9 (33–39)", "25.0 (23–28)"],
], [1.5, 1, 1, 1, 1, 1.2], "Parantez içinde %95 Wilson güven aralığı verilmiştir. *cot_sc 600 soruda, diğer yöntemler 1,162 soruda çalıştırılmıştır.");
P("Çizelge 4.1 ve Şekil 4.1’e göre en yüksek doğruluğu gemma4:e4b modeli düşünce zinciri yöntemiyle elde etmiştir (%89.8). Bu modeli qwen3.5:9b (%85.2) ve qwen3.5:4b (%80.4) izlemektedir. Kod modeli qwen2.5-coder:7b ile küçük Phi modelleri belirgin biçimde geride kalmıştır. Bu çalışmanın sonuçlarına göre model seçimi, yöntem seçimi kadar etkilidir: aynı yöntemle en iyi ve en kötü model arasındaki fark 64 puandır.");
P("Doğrudan cevap (zero_shot) yöntemi altı modelde de %13–21 aralığında kalmıştır. Aynı modellerle düşünce zinciri yönteminin %26–90 doğruluk vermesi, Kojima ve ark. (2022) ile Wei ve ark. (2022) çalışmalarında gösterilen “ara adımları yazdırmak doğruluğu artırır” bulgusunun Türkçe sorularda ve küçük modellerde de geçerli olduğunu göstermektedir. pal_dogrulama yönteminin doğruluğu tasarımı gereği düşünce zinciriyle aynıdır, çünkü iki yöntem anlaşmadığında düşünce zinciri cevabını seçer. Bu yöntemin katkısı doğrulukta değil, Bölüm 4.5’te gösterilen güven etiketindedir.");
SEKIL(path.join(SEKIL_DIR, "ana_dogruluk.png"), "Model ve yönteme göre doğruluk (hata çubukları %95 Wilson aralığıdır)", 600);
H2("Modellerin Karşılaştırılması");
P("Düşünce zinciri yönteminde altı modelin olası 15 ikili karşılaştırmasının tamamında McNemar testi anlamlı bir fark göstermiştir (p < 0.001). Birbirine en yakın iki model olan qwen3.5:4b ve qwen3.5:9b arasında bile fark anlamlıdır (p = 0.0001). Aynı ailenin iki boyutu karşılaştırıldığında 9 milyar parametreli model 4 milyarlık modelden 4.8 puan, yeni kuşak Phi-4-mini ise eski kuşak Phi-3.5-mini’den 24.9 puan daha başarılıdır.");
P("Şekil 4.2, her sorunun altı modelden kaçı tarafından doğru çözüldüğünü göstermektedir. 214 soruyu altı modelin tamamı doğru çözmüş, 49 soruyu ise hiçbir model çözememiştir. Hiçbir modelin çözemediği sorular, cevap anahtarındaki olası hataları bulmak için ayrıca incelenmiştir (Bölüm 4.6).");
SEKIL(path.join(SEKIL_DIR, "ana_kac_model.png"), "Her sorunun kaç model tarafından doğru çözüldüğü (düşünce zinciri)", 470);
H2("Zorluk ve Konuya Göre Doğruluk");
CIZELGE("Zorluk seviyesine göre düşünce zinciri doğruluğu (%)", ["Model", "Kolay", "Orta", "Zor", "Kolay − Zor"], [
  ["gemma4:e4b", "96.7", "93.0", "78.9", "17.8"],
  ["qwen3.5:9b", "92.2", "88.2", "74.2", "18.0"],
  ["qwen3.5:4b", "89.2", "85.2", "65.5", "23.7"],
  ["qwen2.5-coder:7b", "73.6", "63.5", "37.5", "36.1"],
  ["phi4-mini", "66.0", "51.5", "32.6", "33.4"],
  ["phi3.5-mini", "40.6", "26.0", "9.0", "31.6"],
], [1.8, 1, 1, 1, 1.2]);
P("Çizelge 4.2 ve Şekil 4.3’e göre altı modelin tamamında doğruluk Kolay’dan Orta’ya ve Orta’dan Zor’a düzenli olarak azalmaktadır. Zorluk etiketleri model sonuçlarına bakılmadan konduğu için bu düzenli düşüş, Bölüm 3.2.2’de anlatılan elle etiketlemenin soruların gerçek güçlüğünü yansıttığını göstermektedir. Düşüş zayıf modellerde daha büyüktür: güçlü modeller Zor sorularda 18–24 puan kaybederken zayıf modeller 32–36 puan kaybetmektedir.");
SEKIL(path.join(SEKIL_DIR, "ana_zorluk.png"), "Zorluk seviyesine göre düşünce zinciri doğruluğu (sağdaki sayı Zor seviyedeki doğruluktur)", 540);
P("Konulara göre sonuçlar Şekil 4.4’te verilmiştir. Bütün modeller için en kolay konu denklemdir (örneğin qwen3.5:9b’de %94.7). Güçlü modellerde en düşük doğruluk sözel problemlerde, zayıf modellerde ise sayılar konusunda görülmektedir; phi3.5-mini sayılar sorularının yalnızca %8.3’ünü çözebilmiştir. Sözel problemlerde birden fazla bilginin doğru sırayla birleştirilmesi, sayılar sorularında ise bölünebilme ve modüler aritmetik gibi özel kavramların bilinmesi gerekmektedir.");
SEKIL(path.join(SEKIL_DIR, "ana_konu.png"), "Konuya göre düşünce zinciri doğruluğu (%)", 470);
H2("Yöntemlerin Karşılaştırılması");
P("Programla çözme (PAL) yönteminin etkisi modele göre değişmektedir (Şekil 4.5). Güçlü modellerde PAL, düşünce zincirinden 5–11 puan daha düşük doğruluk vermiştir. Buna karşılık kod modeli qwen2.5-coder:7b’de PAL 2.6 puan, en zayıf model phi3.5-mini’de ise 10.3 puan daha yüksek doğruluk vermiştir. Gao ve ark. (2023) çalışmasına göre PAL’ın üstünlüğü, hesabı modelin yerine Python yorumlayıcısının yapmasından gelir. Bu çalışmanın sonuçları bu açıklamayla uyumludur: hesap hatası yapan zayıf modeller hesabı koda bırakınca kazanmakta, hesabı zaten doğru yapan güçlü modeller ise soruyu koda dökerken yaptıkları modelleme ve kod hataları nedeniyle kaybetmektedir. PAL kodlarının çalışırken hata verme oranı gemma4:e4b’de %2.6, Qwen modellerinde %11–14, Phi modellerinde %22–28’dir.");
SEKIL(path.join(SEKIL_DIR, "ana_pal_fark.png"), "Programla çözmenin düşünce zincirine göre doğruluk farkı (puan)", 520);
P("Öz-tutarlılık (cot_sc) yönteminin katkısı, aynı 600 soruda düşünce zinciriyle karşılaştırılmıştır (Çizelge 4.3). Öz-tutarlılık doğruluğu 0.7–4.5 puan artırmış, ancak üç çözüm ürettiği için süreyi yaklaşık üç katına çıkarmıştır. Wang ve ark. (2023) çalışmasında GSM8K’de 17.9 puanlık kazanç 40 çözüm yoluyla elde edilmiştir; bu çalışmada donanım süresi nedeniyle 3 yol kullanılması, kazancın küçük kalmasının nedenidir.");
CIZELGE("Aynı 600 soruda düşünce zinciri ve öz-tutarlılık", ["Model", "cot (%)", "cot_sc (%)", "Fark (puan)", "cot süre (sn)", "cot_sc süre (sn)"], [
  ["gemma4:e4b", "88.5", "90.0", "+1.5", "7.0", "22.3"],
  ["qwen3.5:9b", "84.8", "88.3", "+3.5", "19.4", "65.8"],
  ["qwen3.5:4b", "81.7", "82.7", "+1.0", "15.8", "57.9"],
  ["qwen2.5-coder:7b", "57.0", "61.5", "+4.5", "10.7", "26.2"],
  ["phi4-mini", "49.5", "50.2", "+0.7", "7.0", "22.1"],
  ["phi3.5-mini", "24.7", "26.3", "+1.7", "6.9", "18.2"],
], [1.6, 0.8, 0.9, 0.9, 1, 1.1], "Süreler soru başına ortalamadır. qwen3.5:4b ve phi3.5-mini süreleri ikinci bilgisayarda ölçülmüştür.");
H2("Doğrulama Katmanının Etkisi");
P("Projenin ikinci araştırma sorusu, modelden bağımsız doğrulamanın doğru ve yanlış cevapları ayırıp ayıramadığıdır. Çizelge 4.4 ve Şekil 4.6’ya göre pal_dogrulama yönteminin yüksek güven verdiği cevaplar beş modelde %93–98 oranında doğrudur. Düşük güven verilen cevaplarda bu oran %10–52’ye düşmektedir. Örneğin qwen3.5:9b modelinde yüksek güvenli 803 cevabın %97.9’u, düşük güvenli 217 cevabın ise yalnızca %44.2’si doğrudur. Bu sonuç, sistemin “emin değilim” uyarısının işlevsel olduğunu göstermektedir. Yüksek güven grubu gemma4:e4b’de soruların %84’ünü, qwen3.5:9b’de %69’unu kapsamaktadır; yani sistem soruların çoğunluğunda neredeyse kesin doğru bir cevap verebilmektedir.");
CIZELGE("pal_dogrulama yönteminde güven etiketine göre doğruluk ve kalibrasyon hatası", ["Model", "Yüksek güven", "Orta güven", "Düşük güven", "ECE"], [
  ["gemma4:e4b", "96.2 (978)", "76.7 (30)", "51.9 (154)", "0.103"],
  ["qwen3.5:9b", "97.9 (803)", "76.1 (142)", "44.2 (217)", "0.108"],
  ["qwen3.5:4b", "96.4 (747)", "71.0 (131)", "42.6 (284)", "0.143"],
  ["qwen2.5-coder:7b", "93.5 (558)", "45.6 (158)", "20.2 (446)", "0.162"],
  ["phi4-mini", "93.2 (426)", "32.7 (257)", "22.1 (479)", "0.232"],
  ["phi3.5-mini", "77.3 (238)", "14.4 (320)", "10.1 (604)", "0.293"],
], [1.7, 1.1, 1.1, 1.1, 0.7], "Hücrelerde doğruluk yüzdesi ve parantez içinde o gruptaki cevap sayısı verilmiştir.");
SEKIL(path.join(SEKIL_DIR, "ana_guven.png"), "pal_dogrulama yönteminde güven etiketine göre doğruluk (çubuk üstündeki sayı cevap sayısıdır)", 600);
P("Kalibrasyon açısından öz-tutarlılık yöntemi daha iyi sonuç vermiştir: üç genel modelde ECE 0.052–0.069 iken pal_dogrulama yönteminde 0.103–0.143’tür. Öz-tutarlılıkta üç çözümün üçü de aynı cevabı verdiğinde cevap bu modellerde %95–96 oranında doğrudur. Doğrulamanın en zayıf olduğu model phi3.5-mini’dir; bu modelde yüksek güvenli cevapların da ancak %77’si doğrudur. Bunun nedeni, zayıf bir modelin iki çözüm yolunun aynı yanlış cevapta daha sık buluşmasıdır. Uzlaşma iki yolun tutarlı olduğunu gösterir, ancak sorunun doğru anlaşıldığını kanıtlamaz.");
H2("Deney Sırasında Karşılaşılan Sorunlar");
P("Deney sırasında sonuçları etkileyebilecek dört sorun belirlenmiş ve giderilmiştir (Çizelge 4.5). En önemlisi, uzun çalışmalarda Ollama’nın model sürecinin bozulmasıdır. phi4-mini modelinin ilk çalıştırmasında PAL çağrılarının %96’sı boş yanıt döndürmüş, ikinci bilgisayardaki phi3.5-mini çalıştırmasında PAL çağrılarının %75’i tekrar döngüsüne girmiştir. Aynı sorular Ollama yeniden başlatıldıktan sonra sorulduğunda düzgün cevap alınmıştır; yani sorun modelden değil, çalışma ortamından kaynaklanmıştır. Bu nedenle yazılıma, şüpheli bir yanıt (boş yanıt, döngü, token sınırına dayanma ya da anlamsız tekrar) alındığında modeli bellekten boşaltıp isteği bir kez tekrarlayan bir koruma eklenmiş ve bu iki modelin etkilenen çözümleri yeniden yapılmıştır. Yeniden çalıştırmadan sonra phi3.5-mini’de döngü oranı %0.6’ya düşmüş, PAL doğruluğu %6.7’den %35.9’a çıkmıştır.");
CIZELGE("Deney sırasında karşılaşılan sorunlar ve çözümleri", ["Sorun", "Etkisi", "Çözüm"], [
  ["Ollama model sürecinin bozulması", "phi4-mini ve phi3.5-mini’de boş ya da döngüye giren yanıtlar", "Modeli yeniden yükleyip isteği tekrarlama; etkilenen çözümlerin yeniden yapılması"],
  ["Kural tabanlı ön kontrolün yanlış alarmı", "d(q), f⁻¹ ve fᵃ gösterimli 3 geçerli soru modele sorulmadan reddedildi", "Ana sette ön kontrol kapatıldı, 3 soru yeniden çözüldü"],
  ["İki türlü okunabilen ondalık ayraç", "“2,625” ve “2.625” 2625 olarak okunuyordu", "İki okumadan biri doğruysa cevap doğru sayıldı"],
  ["Windows’ta yerel adres çözümlemesi", "Her model çağrısı 2.2 saniye gecikiyordu", "Sunucu adresi olarak 127.0.0.1 kullanıldı"],
], [1.7, 2.4, 2.4]);
P("Veri kalitesi de ayrıca denetlenmiştir. Analiz yazılımı, modellerin çoğunluğunun aynı cevapta birleştiği ve bu cevabın veri setindeki cevapla çeliştiği 16 soruyu listelemiştir. Bu sorulardan incelenenlerin tamamında cevap anahtarının doğru, modellerin ortak biçimde yanılmış olduğu görülmüştür. Örneğin “2x(x − 10) = −50 eşitliğini sağlayan tüm x değerlerinin toplamı” sorusunun cevabı 5’tir; denklemin tek bir (çift katlı) kökü vardır, ancak modellerin çoğu bu kökü iki kez sayarak 10 cevabını vermiştir.");
H2("Literatürle Karşılaştırma");
P("Ana deneyin sonuçları, Bölüm 2.6’da özetlenen literatür bulgularıyla Çizelge 4.6’da karşılaştırılmıştır. Literatürdeki sonuçlar farklı modeller, diller ve veri kümeleriyle elde edildiği için sayılar doğrudan değil, etkinin yönü ve büyüklüğü bakımından karşılaştırılmıştır.");
CIZELGE("Ana deney sonuçlarının literatürle karşılaştırılması", ["Yöntem", "Literatürde bildirilen", "Bu çalışmada", "Değerlendirme"], [
  ["Düşünce zinciri", "GSM8K: PaLM 540B %17.9→58.1 (Wei ve ark., 2022); InstructGPT %10.4→40.7 (Kojima ve ark., 2022)", "Doğrudan cevaba göre +6 ile +72 puan (%13–21→%26–90)", "Aynı yönde; artış güçlü modellerde çok büyük, en zayıf modelde küçüktür"],
  ["Öz-tutarlılık", "40 yolla GSM8K’de +17.9 puan (Wang ve ark., 2023)", "3 yolla +0.7 ile +4.5 puan", "Aynı yönde ama küçük; yol sayısı azdır. Oy oranı güvenilir bir güven göstergesidir"],
  ["PAL", "Codex ile GSM8K’de CoT’yi +15 puan geçti (Gao ve ark., 2023)", "Güçlü modellerde −5 ile −11, zayıf modellerde +3 ile +10 puan", "Literatürdeki kazanç yalnızca hesap hatası yapan zayıf modellerde görülmüştür"],
  ["Dış doğrulama", "Dış geri bildirimsiz öz-düzeltme güvenilmez (Huang ve ark., 2024)", "Yüksek güvenli cevapların %93–98’i doğru (beş model)", "Modelden bağımsız kontrol doğru ve yanlış cevapları ayırabilmektedir"],
  ["Kalibrasyon", "Büyük modeller iyi kalibre, yeni görevde bozulma (Kadavath ve ark., 2022)", "ECE: cot_sc 0.052–0.069, pal_dogrulama 0.103–0.143 (genel modeller)", "Küçük modellerde kalibrasyon belirgin biçimde bozulmaktadır (phi3.5-mini 0.29–0.34)"],
], [1.1, 2.2, 1.9, 2.3]);
P("Karşılaştırmanın en dikkat çekici sonucu yine PAL yöntemindedir. Gao ve ark. (2023) çalışmasında PAL’ın düşünce zincirini geçtiği bildirilirken bu çalışmada aynı sonuç yalnızca zayıf modellerde gözlenmiştir. Wei ve ark. (2022) çalışmasında düşünce zincirinin faydasının yalnızca çok büyük modellerde ortaya çıktığı bildirilmiştir; bu çalışmada ise 4 milyar parametreli qwen3.5:4b modeli bile düşünce zinciriyle %80 doğruluğa ulaşmıştır. Bu fark, güncel küçük modellerin akıl yürütme verileriyle eğitilmiş olmasıyla açıklanabilir.");

// ======================================================================
// 5. SONUÇLAR VE ÖNERİLER
// ======================================================================
H1("SONUÇLAR VE ÖNERİLER");
P("Bu projede, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı dil modelleriyle Türkçe matematik sorularını beş yöntemle çözen ve cevabın doğruluğunu modelden bağımsız kontrollerle denetleyen bir sistem geliştirilmiştir. Sistem, dört konu ve üç zorluk seviyesinde elle etiketlenmiş 1,162 soruluk bir set üzerinde altı modelle denenmiştir. Bu çalışmanın Bölüm 4’teki sonuçlarına göre:");
SIRALI([
  "En başarılı kombinasyon gemma4:e4b modeli ile düşünce zinciri yöntemidir (%89.8). qwen3.5:9b (%85.2) ve qwen3.5:4b (%80.4) bu modeli izlemektedir; modeller arasındaki farkların tamamı istatistiksel olarak anlamlıdır.",
  "Ara adımları yazdırmak (düşünce zinciri) altı modelin tamamında doğrudan cevaptan daha başarılıdır. Öz-tutarlılık doğruluğu 1–5 puan artırmakta, ancak süreyi üç katına çıkarmaktadır.",
  "Programla çözme yönteminin faydası modele bağlıdır: güçlü modellerde düşünce zincirinden kötü, hesap hatası yapan zayıf modellerde ise iyidir.",
  "Doğrulama katmanının yüksek güven verdiği cevaplar beş modelde %93–98 oranında doğrudur. Sistem, cevabın güvenilir olup olmadığını kullanıcıya doğru biçimde bildirebilmektedir.",
  "Elle konan zorluk etiketleri tutarlıdır: altı modelin tamamında doğruluk Kolay’dan Zor’a düzenli olarak düşmektedir.",
]);
P("Çalışmanın sınırlılıkları da belirtilmelidir. Her konu tek bir proje üyesi tarafından etiketlendiği için iki etiketleyici arasındaki uyum ölçülememiştir. Ana setteki sorularda yerine koyma testi uygulanamamış, güven yalnızca iki çözüm yolunun uzlaşmasına dayanmıştır. Öz-tutarlılık yöntemi süre nedeniyle 600 soruda ve 3 çözüm yoluyla çalıştırılmıştır. Deney iki bilgisayarda yapıldığı için süreler yalnızca aynı bilgisayardaki modeller arasında karşılaştırılabilir.");
P("Sonraki çalışmalar için şu öneriler sunulmaktadır:");
MADDE([
  "İki proje üyesinin aynı 30’ar soruyu bağımsız olarak etiketlemesi ve aralarındaki uyumun Cohen kappa katsayısıyla ölçülmesi önerilmektedir.",
  "Aynı modelin iki yolunun aynı yanlışta buluşmasını azaltmak için düşünce zincirini bir modelle, PAL’ı başka bir modelle çalıştıran çapraz doğrulamanın denenmesi önerilmektedir.",
  "Sorulardan fonksiyon ifadesini ve hedef değeri çıkaran bir katmanla yerine koyma testinin ana setteki denklem ve fonksiyon sorularında da uygulanması önerilmektedir.",
  "Matematiğe özel modellerin (örneğin MiMo-7B-RL) daha uzun yanıt sınırıyla ve bulut üzerinde çalışan büyük modellerin üst sınır referansı olarak denenmesi önerilmektedir.",
  "Fotoğraftan soru okuma ve Türkçe soruların İngilizceye çevrilerek çözülmesinin etkisi ileride incelenebilecek konulardır.",
]);

