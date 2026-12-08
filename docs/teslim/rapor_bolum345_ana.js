// Ana deney raporu: 3., 4. ve 5. bölümler (rapor_ana_olustur.py bu parçayı rapor_olustur.js'in kopyasına yerleştirir)
H1("MATERYAL VE YÖNTEM");
H2("Donanım, Yazılım ve Modeller");
P("Deneyler iki dizüstü bilgisayarda yürütülmüştür. Birinci bilgisayarın özellikleri Çizelge 3.1’de verilmiştir; ikinci bilgisayar qwen3.5:4b modelinin tüm çözümleri ile phi3.5 modelinin düşünce zinciri ve öz-tutarlılık çözümleri için kullanılmıştır. Modeller, açık kaynaklı dil modellerini yerel olarak çalıştıran Ollama sunucusu üzerinden kullanılmıştır (Anonymous, 2026b). Ekran kartı belleğinin 8 GB olması, kullanılabilecek modellerin boyutunu sınırlayan asıl etkendir. Bu nedenle 4–9 milyar parametreli modeller seçilmiş ve tümü ağırlıkları yaklaşık 4 bite sıkıştırılmış (Q4) sürümleriyle kullanılmıştır. Süreler donanıma bağlı olduğundan süre karşılaştırmaları yalnızca aynı bilgisayarda çalışan modeller arasında yorumlanmıştır. Doğruluk sonuçları ise bilgisayardan büyük ölçüde bağımsızdır; aynı deneyin iki bilgisayarda tekrarlanmasıyla ölçülen küçük farklar Bölüm 4.7’de verilmiştir.");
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
P("Literatürden alınan beş çözüm yöntemi uygulanmıştır (Çizelge 3.4). Yöntemlerin hiçbiri model eğitimi gerektirmez; tümü hazır bir modelin üzerine eklenen çalışma biçimleridir. Tüm modellere aynı prompt şablonları, yani talimat ve sorudan oluşan aynı girdi metinleri gönderilmiştir. Modellerden nihai cevabı \\boxed{} işaretinin içine yazmaları istenmiştir; bu işaret, matematik formüllerini yazmak için yaygın olarak kullanılan LaTeX biçimlendirme dilinden alınmıştır ve cevabın çözüm metninden otomatik olarak ayıklanmasını sağlar. Sıcaklık, modelin bir sonraki token’ı seçerken ne kadar rastgele davranacağını belirleyen ayardır (Bölüm 2.1.2). Sıcaklık 0 alındığında model her adımda en olası token’ı seçer; böylece aynı soru tekrar sorulduğunda aynı cevabın üretilmesi amaçlanmıştır. Yalnızca öz-tutarlılık yöntemi farklı çözüm yolları üretebilmek için 0.7 sıcaklık kullanmaktadır. Prompt şablonları EK-1’de verilmiştir.");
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
P("Her model, dört yöntemle (zero_shot, cot, pal, pal_dogrulama) 1,162 sorunun tamamını çözmüştür. Üç model çağrısı gerektiren ve en uzun süren öz-tutarlılık yöntemi, her konu ve zorluk hücresinden 50 soru olmak üzere 600 soruda çalıştırılmıştır. Böylece altı model için toplam 31,488 çözüm yapılmıştır. pal_dogrulama yöntemi, aynı sorunun cot ve pal yanıtlarını yeniden model çağırmadan kullanmıştır; sıcaklık 0’da aynı bilgisayara aynı istek gönderildiğinde aynı yanıtın gelmesi beklendiği için bu tercih sonucu değiştirmez, yalnızca süreyi kısaltır. Bir yanıt en fazla 4096 token (yaklaşık birkaç sayfa metin) uzunluğunda olabilir. Deney, her soru çözüldükçe diske yazan ve yarıda kesildiğinde kaldığı yerden devam eden parçalara bölünerek gece çalışmalarıyla tamamlanmıştır.");
P("Modelin cevabı çözüm metninden ayıklanır ve veri setindeki doğru cevapla, aradaki göreli fark 10⁻⁴’ten küçükse eşit sayılacak biçimde karşılaştırılır. Cevabı yüzde olan 7 sözel soruda yüzdenin oran olarak yazılması da doğru kabul edilmiştir; örneğin “okulun genel geçme oranı nedir?” sorusunda %70 yerine yazılan 0.7 cevabı doğru sayılır. Bu kural deneyler bittikten sonra eklenmiş ve bütün kayıtlara aynı biçimde uygulanmıştır. Temel ölçüt doğruluktur: doğru cevaplanan soruların toplam soru sayısına oranı. Ölçülen doğruluk sınırlı sayıda soruya dayandığı için kesin bir değer değil, bir tahmindir; %95 güven aralığı, benzer sorulardan oluşan başka bir setle deney tekrarlansaydı doğruluğun büyük olasılıkla içinde kalacağı aralığı gösterir. Doğruluğun %95 güven aralığı Wilson (1927) yöntemiyle Eşitlik 3.2 kullanılarak hesaplanmıştır; burada p̂ ölçülen oran, n soru sayısı ve z = 1.96’dır:");
DENKLEM("GA = [ p̂ + z²/(2n) ± z·√( p̂(1 − p̂)/n + z²/(4n²) ) ] / (1 + z²/n)");
P("Güven skorunun ne kadar isabetli olduğu, Guo ve ark. (2017) tarafından tanımlanan beklenen kalibrasyon hatası (ECE) ile ölçülmüştür. Skorlar beş eşit kutuya ayrılır ve her kutudaki ortalama güven ile gerçek doğruluk arasındaki fark, kutudaki cevap oranıyla ağırlıklandırılarak toplanır (Eşitlik 3.3). ECE 0’a ne kadar yakınsa güven skoru o kadar güvenilirdir:");
DENKLEM("ECE = Σ (|B_k| / n) · |doğruluk(B_k) − güven(B_k)|");
P("İki modelin aynı sorulardaki farkı McNemar (1947) testiyle sınanmıştır. Bu test, iki modelin de doğru ya da ikisinin de yanlış bildiği soruları bilgi taşımadığı için dikkate almaz; yalnızca iki modelden birinin doğru bildiği soruları sayar. Testin verdiği olasılık değeri (p), iki model gerçekte eşit başarıda olsaydı gözlenen kadar büyük bir farkın tesadüfen ortaya çıkma olasılığıdır. 0.05’ten küçük p değerleri anlamlı fark olarak yorumlanmıştır; yani bu büyüklükte bir fark, modeller eşit olsaydı yirmi denemede birden daha seyrek görülürdü.");

H2("Dil Deneyinin Düzeni");
P("Modellerin Türkçe sorulardaki başarısının ne kadarının matematik bilgisinden, ne kadarının dilden kaynaklandığını görmek için ana setin 1,162 sorusu başka dillerde de çözdürülmüştür. İngilizce, modellerin eğitim verisinde en çok bulunan dil ve soruların özgün dili olduğu için seçilmiştir. Arapça ve Çince ise hem Latin dışı bir yazı sistemi kullandıkları hem de kendi rakam biçimleri bulunduğu için eklenmiştir. İngilizce metinler etiketleme dosyalarında tutulan, kaynak veri kümelerinin özgün metinleridir. Buna karşılık Türkçe metinlerin bir kısmı çeviridir; bu nedenle İngilizce ile Türkçe arasındaki fark, modelin dil becerisiyle birlikte çevirinin etkisini de içerir.");
P("Arapça ve Çince setler İngilizce setten, deneyde de kullanılan gemma4:e4b modeliyle sıcaklık 0’da çevrilmiştir. Her çeviri otomatik olarak denetlenmiştir: kaynaktaki her sayı çeviride bulunmalı, formüllerdeki LaTeX komutları düşmemeli ve metin hedef dilde yazılmış olmalıdır. Denetimi geçemeyen çeviri daha katı bir talimatla bir kez daha istenmiştir. Bu denetimden geçemeyen 25 çevirinin 24’ünün aslında doğru olduğu, yalnızca bir sayının yazıyla ya da başka bir biçimde verildiği görülmüştür. Ardından iki dilde de düzenli taramalar yapılmış (çevrilmeden kalan İngilizce sözcükler, Basitleştirilmiş Çince yerine kullanılan Geleneksel Çince karakterler, fazladan eklenen ayraçlar) ve her dilden rastgele 30 soru okunmuştur. Bu inceleme sonunda Arapçada 14, Çincede 15 çeviri düzeltilmiştir; düzeltmeler gerekçeleriyle birlikte ayrı bir dosyada tutulmakta ve modelin ilk çevirisi kayıtta saklanmaktadır. Düzeltilen hatalara örnek olarak bir kesrin ters çevrilmesi (beşte dört yerine dörtte beş), bir sorunun ilk paragrafının düşmesi ve yarısı İngilizce kalan cümleler verilebilir. Deneyler başladıktan sonra yapılan ek incelemede ise sözel soruların Arapçada 29’unda, Çincede 35’inde mil, inç, pound ve saat gibi birim adlarının İngilizce kaldığı görülmüştür. Bu sorular, yapılmış çözümlerle uyumsuzluk yaratmamak için düzeltilmemiştir; birim adları sorunun matematiğini değiştirmemekle birlikte metnin dil bütünlüğünü bozmaktadır. Çeviriler, ana dili Arapça ya da Çince olan bir kişi tarafından değil, yazılım araçları ve bir yapay zekâ asistanı yardımıyla denetlenmiştir.");
P("Her dilde prompt şablonları da o dile çevrilmiş, yani hem talimat hem soru aynı dilde verilmiştir. Öz-tutarlılık yöntemi süre nedeniyle yalnızca Türkçede çalıştırılmıştır. Diğer ayarlar (sıcaklık, yanıt sınırı, cevap ayıklama) Türkçe deneyle aynıdır; cevap ayıklayıcı, Arapça metinlerde kullanılan Doğu Arap rakamlarını (٣٫٥ = 3.5) ve Çince metinlerde görülen tam genişlikli rakamları (１２ = 12) da okuyacak biçimde genişletilmiştir. Diller, her model ve yöntem için aynı sorular üzerinde McNemar testiyle karşılaştırılmıştır. Yapılan çözümler Çizelge 3.5’te verilmiştir; dört dilde toplam 115,152 çözüm yapılmıştır.");
CIZELGE("Dil deneyinde yapılan çözümler", ["Dil", "Model", "Yöntem", "Çözüm sayısı"], [
  ["Türkçe", "6", "5 (cot_sc 600 soruda)", "31,488"],
  ["İngilizce", "6", "4", "27,888"],
  ["Arapça", "6", "4", "27,888"],
  ["Çince", "6", "4", "27,888"],
], [1.2, 1, 2, 1.4]);
P("Çözümler iki proje üyesinin bilgisayarına bölünmüştür. İngilizce ve Çince deneylerde qwen3.5:4b ve phi3.5-mini ikinci bilgisayarda, diğer dört model birinci bilgisayarda; Arapça deneyin tamamı ise birinci bilgisayarda çalıştırılmıştır. Bütün kayıtlarda soru setinin parmak izi, prompt sürümü ve ayarlar aynıdır. Bilgisayar farkının doğruluğa etkisi Bölüm 4.7’de ölçülmüştür.");

H2("Yazılım Mimarisi ve Kullanıcı Arayüzü");
P("Yazılım dört katmanlı olarak tasarlanmıştır: model sunucusuyla iletişim ve cevap ayıklama; kod çalıştırma, uzlaşma ve güven hesaplama modüllerinden oluşan doğrulama katmanı; ortak bir arayüzle tanımlanmış beş çözüm yöntemi; deney, analiz ve kullanıcı arayüzü. Yazılım, gerçek bir model gerektirmeyen ve model sunucusunu taklit eden otomatik testlerle denetlenmektedir. Klasör yapısı ve komutlar EK-4’te verilmiştir.");
P("Kullanıcı arayüzü, tarayıcıda açılan bir web sayfasıdır. Sayfa HTML, CSS ve JavaScript ile, sayfanın bağlandığı sunucu Python ile yazılmıştır. Sunucu ve modeller aynı bilgisayarda çalıştığı için yazılan sorular bilgisayarın dışına gönderilmez. Tasarım sade tutulmuştur: sayfa siyah, beyaz ve gri tonlardan oluşur; renk yalnızca anlam taşıdığı yerde, yani doğru, yanlış ve güven bilgisinde kullanılır. Sayfanın açık ve koyu olmak üzere iki teması ve dört sekmesi vardır:");
MADDE([
  "Çöz: Kullanıcı sorusunu yazar ya da test setinden rastgele bir soru getirir, modeli, talimat dilini (Türkçe, İngilizce, Arapça ya da Çince), sıcaklığı ve beş yöntemden birini seçer (Şekil 3.2).",
  "Karşılaştır: Aynı soru iki farklı model ya da yöntemle çözdürülür ve sonuçlar yan yana gösterilir.",
  "Sonuçlar: Yapılan deneylerin zorluğa, modele ve yönteme göre doğrulukları, grafikleri ve her sorunun doğru/yanlış sonucu gösterilir; sonuçlar hesap tablosu olarak indirilebilir.",
  "Diller: Türkçe sonuçlar İngilizce, Arapça ya da Çince sonuçlarla aynı sorular üzerinde karşılaştırılır (Şekil 3.4).",
]);
SEKIL(path.join(SEKIL_DIR, "web_soru.png"), "Web arayüzünün Çöz sekmesi: soru, model, dil, sıcaklık ve yöntem seçimi", 560);
P("Şekil 3.3’te bir fonksiyon sorusunun pal_dogrulama yöntemiyle çözümü görülmektedir. Kartın üstünde cevap ve güven etiketi yer alır. Altındaki dört adımlık şerit doğrulamanın nasıl yapıldığını gösterir: düşünce zincirinin bulduğu cevap, Python kodunun bulduğu cevap, iki cevabın uzlaşıp uzlaşmadığı ve buna göre verilen güven. Kullanıcı daha sonra çözüm adımlarını ve çalıştırılan kodu inceleyebilir, isterse modelden daha sade bir açıklama isteyebilir. İki çözüm farklı cevap bulduğunda kartta “Emin değilim” uyarısı gösterilir ve cevabın elle kontrol edilmesi önerilir.");
SEKIL(path.join(SEKIL_DIR, "web_cevap.png"), "pal_dogrulama yöntemiyle çözülen bir sorunun sonuç kartı (qwen3.5:4b)", 400);
SEKIL(path.join(SEKIL_DIR, "web_diller.png"), "Diller sekmesi: altı modelin Türkçe ve Çince doğruluklarının karşılaştırılması", 500);

// ======================================================================
// 4. ARAŞTIRMA BULGULARI VE TARTIŞMA
// ======================================================================
H1("ARAŞTIRMA BULGULARI VE TARTIŞMA");
P("Bu bölümde 1,162 soruluk ana setle yapılan deneyin bulguları sunulmaktadır. Altı model ve beş yöntemle toplam 31,488 çözüm yapılmıştır. Bölüm 4.8’de aynı soruların İngilizce, Arapça ve Çince çözümleri Türkçe sonuçlarla karşılaştırılmaktadır. Her sorunun her model ve yöntemdeki doğru/yanlış sonucu ayrı bir hesap tablosu dosyasında verilmiş, bir örneği EK-4’te gösterilmiştir.");
H2("Genel Doğruluk");
CIZELGE("Model ve yönteme göre doğruluk (%)", ["Model", "zero_shot", "cot", "cot_sc*", "pal", "pal_dogrulama"], [
  ["gemma4:e4b", "17.6 (16–20)", "**89.9 (88–92)**", "90.0 (87–92)", "84.9 (83–87)", "89.9 (88–92)"],
  ["qwen3.5:9b", "20.9 (19–23)", "85.3 (83–87)", "88.3 (86–91)", "74.4 (72–77)", "85.3 (83–87)"],
  ["qwen3.5:4b", "13.0 (11–15)", "80.5 (78–83)", "82.7 (79–85)", "69.3 (67–72)", "80.5 (78–83)"],
  ["qwen2.5-coder:7b", "18.3 (16–21)", "58.8 (56–62)", "61.5 (58–65)", "61.4 (59–64)", "58.9 (56–62)"],
  ["phi4-mini", "20.7 (19–23)", "50.6 (48–53)", "50.2 (46–54)", "48.3 (45–51)", "50.6 (48–53)"],
  ["phi3.5-mini", "19.4 (17–22)", "25.6 (23–28)", "26.3 (23–30)", "35.9 (33–39)", "25.0 (23–28)"],
], [1.5, 1, 1, 1, 1, 1.2], "Parantez içinde %95 Wilson güven aralığı verilmiştir. *cot_sc 600 soruda, diğer yöntemler 1,162 soruda çalıştırılmıştır.");
P("Çizelge 4.1 ve Şekil 4.1’e göre en yüksek doğruluğu gemma4:e4b modeli düşünce zinciri yöntemiyle elde etmiştir (%89.9). Bu modeli qwen3.5:9b (%85.3) ve qwen3.5:4b (%80.5) izlemektedir. Kod modeli qwen2.5-coder:7b ile küçük Phi modelleri belirgin biçimde geride kalmıştır. Bu çalışmanın sonuçlarına göre model seçimi, yöntem seçimi kadar etkilidir: aynı yöntemle en iyi ve en kötü model arasındaki fark 64 puandır.");
P("Doğrudan cevap (zero_shot) yöntemi altı modelde de %13–21 aralığında kalmıştır. Aynı modellerle düşünce zinciri yönteminin %26–90 doğruluk vermesi, Kojima ve ark. (2022) ile Wei ve ark. (2022) çalışmalarında gösterilen “ara adımları yazdırmak doğruluğu artırır” bulgusunun Türkçe sorularda ve küçük modellerde de geçerli olduğunu göstermektedir. pal_dogrulama yönteminin doğruluğu tasarımı gereği düşünce zinciriyle aynıdır, çünkü iki yöntem anlaşmadığında düşünce zinciri cevabını seçer. Bu yöntemin katkısı doğrulukta değil, Bölüm 4.5’te gösterilen güven etiketindedir.");
SEKIL(path.join(SEKIL_DIR, "ana_dogruluk.png"), "Model ve yönteme göre doğruluk (hata çubukları %95 Wilson aralığıdır)", 600);
H2("Modellerin Karşılaştırılması");
P("Düşünce zinciri yönteminde altı modelin olası 15 ikili karşılaştırmasının tamamında McNemar testi anlamlı bir fark göstermiştir (p < 0.001). Doğrulukları birbirine en yakın iki model olan gemma4:e4b ve qwen3.5:9b arasındaki 4.6 puanlık fark da anlamlıdır. Aynı ailenin iki boyutu karşılaştırıldığında 9 milyar parametreli model 4 milyarlık modelden 4.8 puan, yeni kuşak Phi-4-mini ise eski kuşak Phi-3.5-mini’den 25.0 puan daha başarılıdır.");
P("Şekil 4.2, her sorunun altı modelden kaçı tarafından doğru çözüldüğünü göstermektedir. 214 soruyu altı modelin tamamı doğru çözmüş, 48 soruyu ise hiçbir model çözememiştir. Hiçbir modelin çözemediği sorular, cevap anahtarındaki olası hataları bulmak için ayrıca incelenmiştir (Bölüm 4.6).");
SEKIL(path.join(SEKIL_DIR, "ana_kac_model.png"), "Her sorunun kaç model tarafından doğru çözüldüğü (düşünce zinciri)", 470);
H2("Zorluk ve Konuya Göre Doğruluk");
CIZELGE("Zorluk seviyesine göre düşünce zinciri doğruluğu (%)", ["Model", "Kolay", "Orta", "Zor", "Kolay − Zor"], [
  ["gemma4:e4b", "96.7", "93.0", "79.2", "17.5"],
  ["qwen3.5:9b", "92.2", "88.2", "74.5", "17.7"],
  ["qwen3.5:4b", "89.2", "85.2", "65.8", "23.4"],
  ["qwen2.5-coder:7b", "73.6", "63.5", "37.5", "36.1"],
  ["phi4-mini", "66.0", "51.5", "32.9", "33.1"],
  ["phi3.5-mini", "40.6", "26.0", "9.0", "31.6"],
], [1.8, 1, 1, 1, 1.2]);
P("Çizelge 4.2 ve Şekil 4.3’e göre altı modelin tamamında doğruluk Kolay’dan Orta’ya ve Orta’dan Zor’a düzenli olarak azalmaktadır. Zorluk etiketleri model sonuçlarına bakılmadan konduğu için bu düzenli düşüş, Bölüm 3.2.2’de anlatılan elle etiketlemenin soruların gerçek güçlüğünü yansıttığını göstermektedir. Düşüş zayıf modellerde daha büyüktür: güçlü modeller Zor sorularda 17–23 puan kaybederken zayıf modeller 32–36 puan kaybetmektedir.");
SEKIL(path.join(SEKIL_DIR, "ana_zorluk.png"), "Zorluk seviyesine göre düşünce zinciri doğruluğu (sağdaki sayı Zor seviyedeki doğruluktur)", 540);
P("Konulara göre sonuçlar Şekil 4.4’te verilmiştir. Bütün modeller için en kolay konu denklemdir (örneğin qwen3.5:9b’de %94.7). Güçlü modellerde en düşük doğruluk sözel problemlerde, zayıf modellerde ise sayılar konusunda görülmektedir; phi3.5-mini sayılar sorularının yalnızca %8.3’ünü çözebilmiştir. Sözel problemlerde birden fazla bilginin doğru sırayla birleştirilmesi, sayılar sorularında ise bölünebilme ve modüler aritmetik gibi özel kavramların bilinmesi gerekmektedir.");
SEKIL(path.join(SEKIL_DIR, "ana_konu.png"), "Konuya göre düşünce zinciri doğruluğu (%)", 470);
H2("Yöntemlerin Karşılaştırılması");
P("Programla çözme (PAL) yönteminin etkisi modele göre değişmektedir (Şekil 4.5). Güçlü modellerde PAL, düşünce zincirinden 5–11 puan daha düşük doğruluk vermiştir. Buna karşılık kod modeli qwen2.5-coder:7b’de PAL 2.7 puan, en zayıf model phi3.5-mini’de ise 10.2 puan daha yüksek doğruluk vermiştir. Gao ve ark. (2023) çalışmasına göre PAL’ın üstünlüğü, hesabı modelin yerine Python yorumlayıcısının yapmasından gelir. Bu çalışmanın sonuçları bu açıklamayla uyumludur: hesap hatası yapan zayıf modeller hesabı koda bırakınca kazanmakta, hesabı zaten doğru yapan güçlü modeller ise soruyu koda dökerken yaptıkları modelleme ve kod hataları nedeniyle kaybetmektedir. PAL kodlarının çalışırken hata verme oranı gemma4:e4b’de %2.6, Qwen modellerinde %11–14, Phi modellerinde %22–28’dir.");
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
  ["gemma4:e4b", "96.3 (978)", "76.7 (30)", "51.9 (154)", "0.102"],
  ["qwen3.5:9b", "97.9 (803)", "76.8 (142)", "44.2 (217)", "0.107"],
  ["qwen3.5:4b", "96.5 (747)", "71.0 (131)", "42.6 (284)", "0.142"],
  ["qwen2.5-coder:7b", "93.5 (558)", "45.6 (158)", "20.2 (446)", "0.162"],
  ["phi4-mini", "93.2 (426)", "32.7 (257)", "22.3 (479)", "0.233"],
  ["phi3.5-mini", "77.3 (238)", "14.4 (320)", "10.1 (604)", "0.293"],
], [1.7, 1.1, 1.1, 1.1, 0.7], "Hücrelerde doğruluk yüzdesi ve parantez içinde o gruptaki cevap sayısı verilmiştir.");
SEKIL(path.join(SEKIL_DIR, "ana_guven.png"), "pal_dogrulama yönteminde güven etiketine göre doğruluk (çubuk üstündeki sayı cevap sayısıdır)", 600);
P("Kalibrasyon açısından öz-tutarlılık yöntemi daha iyi sonuç vermiştir: üç genel modelde ECE 0.052–0.069 iken pal_dogrulama yönteminde 0.102–0.142’dir. Öz-tutarlılıkta üç çözümün üçü de aynı cevabı verdiğinde cevap bu modellerde %95–96 oranında doğrudur. Doğrulamanın en zayıf olduğu model phi3.5-mini’dir; bu modelde yüksek güvenli cevapların da ancak %77’si doğrudur. Bunun nedeni, zayıf bir modelin iki çözüm yolunun aynı yanlış cevapta daha sık buluşmasıdır. Uzlaşma iki yolun tutarlı olduğunu gösterir, ancak sorunun doğru anlaşıldığını kanıtlamaz.");
H2("Deney Sırasında Karşılaşılan Sorunlar");
P("Deney sırasında sonuçları etkileyebilecek beş sorun belirlenmiş ve giderilmiştir (Çizelge 4.5). En önemlisi, uzun çalışmalarda Ollama’nın model sürecinin bozulmasıdır. phi4-mini modelinin ilk çalıştırmasında PAL çağrılarının %96’sı boş yanıt döndürmüş, ikinci bilgisayardaki phi3.5-mini çalıştırmasında PAL çağrılarının %75’i tekrar döngüsüne girmiştir. Aynı sorular Ollama yeniden başlatıldıktan sonra sorulduğunda düzgün cevap alınmıştır; yani sorun modelden değil, çalışma ortamından kaynaklanmıştır. Bu nedenle yazılıma, şüpheli bir yanıt (boş yanıt, döngü, token sınırına dayanma ya da anlamsız tekrar) alındığında modeli bellekten boşaltıp isteği bir kez tekrarlayan bir koruma eklenmiş ve bu iki modelin etkilenen çözümleri yeniden yapılmıştır. Yeniden çalıştırmadan sonra phi3.5-mini’de döngü oranı %0.6’ya düşmüş, PAL doğruluğu %6.7’den %35.9’a çıkmıştır.");
CIZELGE("Deney sırasında karşılaşılan sorunlar ve çözümleri", ["Sorun", "Etkisi", "Çözüm"], [
  ["Ollama model sürecinin bozulması", "phi4-mini ve phi3.5-mini’de boş ya da döngüye giren yanıtlar", "Modeli yeniden yükleyip isteği tekrarlama; etkilenen çözümlerin yeniden yapılması"],
  ["Kural tabanlı ön kontrolün yanlış alarmı", "d(q), f⁻¹ ve fᵃ gösterimli 3 geçerli soru modele sorulmadan reddedildi", "Ana sette ön kontrol kapatıldı, 3 soru yeniden çözüldü"],
  ["İki türlü okunabilen ondalık ayraç", "“2,625” ve “2.625” 2625 olarak okunuyordu", "İki okumadan biri doğruysa cevap doğru sayıldı"],
  ["Yüzde cevabın oran olarak yazılması", "“Geçme oranı nedir?” sorusunda 0.7 cevabı (doğrusu %70) yanlış sayılıyordu", "Cevabı yüzde olan 7 soruda 0.7 = %70 kabul edildi"],
  ["Windows’ta yerel adres çözümlemesi", "Her model çağrısı 2.2 saniye gecikiyordu", "Sunucu adresi olarak 127.0.0.1 kullanıldı"],
], [1.7, 2.4, 2.4]);
P("Veri kalitesi de ayrıca denetlenmiştir. Analiz yazılımı, modellerin çoğunluğunun aynı cevapta birleştiği ve bu cevabın veri setindeki cevapla çeliştiği 16 soruyu listelemiştir. Bu sorulardan incelenenlerin tamamında cevap anahtarının doğru, modellerin ortak biçimde yanılmış olduğu görülmüştür. Örneğin “2x(x − 10) = −50 eşitliğini sağlayan tüm x değerlerinin toplamı” sorusunun cevabı 5’tir; denklemin tek bir (çift katlı) kökü vardır, ancak modellerin çoğu bu kökü iki kez sayarak 10 cevabını vermiştir.");
H2("Sonuçların Tekrarlanabilirliği");
P("Sıcaklık 0’da model her adımda en olası token’ı seçtiği için aynı soruya her zaman aynı cevabı vermesi beklenir. Bu beklentinin farklı bilgisayarlarda da geçerli olup olmadığı, Arapça deneyin qwen3.5:4b ve phi3.5-mini modelleriyle iki proje üyesinin bilgisayarında ayrı ayrı çalıştırılmasıyla sınanmıştır. İki çalıştırmada aynı soru seti (parmak izi aynı), aynı promptlar ve aynı ayarlar kullanılmıştır. Sonuçlar Çizelge 4.6’da verilmiştir.");
CIZELGE("Aynı Arapça deneyin iki bilgisayardaki sonuçları", ["Model", "Yöntem", "1. bilgisayar (%)", "2. bilgisayar (%)", "Fark (puan)", "Aynı cevap (%)", "Aynı doğru/yanlış (%)", "p"], [
  ["qwen3.5:4b", "zero_shot", "13.1", "12.8", "−0.3", "94.0", "98.7", "0.61"],
  ["qwen3.5:4b", "cot", "71.9", "71.9", "+0.1", "77.6", "84.9", "1.00"],
  ["qwen3.5:4b", "pal", "72.4", "73.0", "+0.6", "83.0", "88.6", "0.60"],
  ["phi3.5-mini", "zero_shot", "5.5", "5.6", "+0.1", "82.4", "95.4", "1.00"],
  ["phi3.5-mini", "cot", "38.2", "36.2", "−2.0", "54.5", "86.3", "0.08"],
  ["phi3.5-mini", "pal", "45.1", "44.2", "−0.9", "82.4", "93.5", "0.30"],
], [1.3, 1, 1, 1, 0.8, 0.9, 1.1, 0.6], "“Aynı cevap”, iki bilgisayarın aynı sayısal cevabı verdiği soruların oranıdır. “Aynı doğru/yanlış”, sorunun iki bilgisayarda da doğru ya da iki bilgisayarda da yanlış cevaplandığı soruların oranıdır. p, iki çalıştırmanın McNemar testidir.");
P("İki bilgisayar arasındaki doğruluk farkı en fazla 2.0 puandır ve hiçbir karşılaştırmada McNemar testi anlamlı bir fark göstermemiştir (p ≥ 0.08). Buna karşılık tek tek sorular düzeyinde sonuçlar aynı değildir. Düşünce zincirinde qwen3.5:4b soruların %77.6’sında, phi3.5-mini ise yalnızca %54.5’inde iki bilgisayarda aynı cevabı vermiştir; yanıt metinleri ise çoğu soruda kelimesi kelimesine aynı değildir. Farklı cevapların bir kısmı iki bilgisayarda da yanlıştır: bir sorunun bir bilgisayarda doğru, diğerinde yanlış cevaplanma oranı %1.3 ile %15.1 arasındadır. Doğrudan cevap yönteminde yanıtlar kısa olduğu için iki çalıştırma daha çok benzemektedir.");
P("Bu durumun olası nedeni şudur: model bir sonraki token’ı seçerken çok sayıda ondalıklı sayıyla işlem yapar. Farklı donanım ya da yazılım sürümleri bu işlemleri farklı sırayla yaptığında sonuçlar son basamaklarda çok küçük farklar gösterebilir. İki aday token’ın puanı birbirine çok yakınsa bu küçük fark en olası token’ı değiştirebilir. Bölüm 2.1.1’de açıklandığı gibi model sonraki bütün token’ları önceki token’lara dayanarak ürettiği için tek bir token farkı yanıtın geri kalanını da değiştirir. Zayıf modelin cevaplarının daha sık değişmesi, bu modelin emin olmadığı sorularda adayların puanlarının birbirine daha yakın olmasıyla uyumludur.");
P("Bu sonuç, bu çalışmadaki doğruluk değerlerinin bilgisayardan bilgisayara 2 puana kadar değişebildiğini göstermektedir. Bu nedenle 2 puandan küçük farklar, istatistiksel olarak anlamlı olsalar bile, güçlü biçimde yorumlanmamalıdır. Modeller arasındaki farklar (Türkçede birbirine en yakın iki model arasında 4.6 puan) ve dil deneyindeki büyük farklar bu değerin belirgin biçimde üzerindedir. Raporda Arapçanın sonuçları için birinci bilgisayardaki çalıştırma kullanılmıştır; bu bilgisayarda altı modelin tamamı aynı koşullarda çalıştırılmıştır.");
H2("Dil Deneyi");
P("Aynı 1,162 sorunun dört dildeki düşünce zinciri sonuçları Çizelge 4.7 ve Şekil 4.7’de verilmiştir. Modellerin doğruluk sırası dört dilde de aynıdır: gemma4:e4b her dilde ilk, phi3.5-mini son sıradadır. Ancak ilk iki model arasındaki fark her dilde anlamlı değildir; gemma4:e4b ve qwen3.5:9b Türkçe ve Arapçada birbirinden ayrılırken İngilizcede (p = 0.91) ve Çincede (p = 0.47) aralarında anlamlı bir fark yoktur.");
CIZELGE("Dillere göre düşünce zinciri doğruluğu (%)", ["Model", "Türkçe", "İngilizce (fark)", "Arapça (fark)", "Çince (fark)"], [
  ["gemma4:e4b", "89.9", "**93.9** (+4.0*)", "91.6 (+1.6)", "90.8 (+0.9)"],
  ["qwen3.5:9b", "85.3", "93.7 (+8.4*)", "86.7 (+1.5)", "90.1 (+4.8*)"],
  ["qwen3.5:4b", "80.5", "90.4 (+10.0*)", "71.9 (−8.6*)", "87.3 (+6.9*)"],
  ["qwen2.5-coder:7b", "58.8", "83.7 (+25.0*)", "61.9 (+3.1*)", "77.7 (+18.9*)"],
  ["phi4-mini", "50.6", "71.5 (+20.9*)", "54.5 (+3.9*)", "63.9 (+13.3*)"],
  ["phi3.5-mini", "25.6", "60.6 (+34.9*)", "38.2 (+12.6*)", "47.3 (+21.7*)"],
], [1.6, 0.8, 1.3, 1.3, 1.3], "Fark, aynı sorulardaki Türkçe doğruluğa göre puandır ve yuvarlanmamış değerlerden hesaplanmıştır. *McNemar testinde p < 0.05.");
SEKIL(path.join(SEKIL_DIR, "ana_dil.png"), "Dillere göre düşünce zinciri doğruluğu (hata çubukları %95 Wilson aralığıdır)", 555);
H3("İngilizce");
P("İngilizce, altı modelin tamamında Türkçeden anlamlı olarak daha başarılıdır. Fark güçlü modellerde küçük (gemma4:e4b’de 4.0, qwen3.5:9b’de 8.4 puan), zayıf modellerde çok büyüktür (phi4-mini’de 20.9, qwen2.5-coder:7b’de 25.0, phi3.5-mini’de 34.9 puan). Kod modeli İngilizcede %83.7 doğrulukla qwen3.5:4b’nin Türkçedeki doğruluğunu (%80.5) geçmektedir. Bu durum, zayıf modellerin Türkçedeki düşük başarısının yalnızca matematik bilgisinden kaynaklanmadığını göstermektedir.");
P("Şekil 4.8’e göre İngilizcenin üstünlüğü en çok sözel ve sayılar sorularında görülmektedir (phi3.5-mini’de sözelde +59.0, qwen2.5-coder:7b’de sayılarda +41.9 puan). Denklem soruları büyük ölçüde sembollerden oluştuğu için güçlü modellerde dilden az etkilenmektedir (gemma4:e4b’de +0.7 puan); phi3.5-mini ise denklemde de 31.7 puan kazanmıştır. gemma4:e4b ve Qwen modellerinde fark zorlukla birlikte artmaktadır: gemma4:e4b’de Kolay sorularda 0.8, Zor sorularda 8.8 puan; qwen2.5-coder:7b’de 18.6’ya karşı 31.2 puan. Phi modellerinde ise en büyük fark Orta seviyededir.");
SEKIL(path.join(SEKIL_DIR, "ana_dil_konu.png"), "Konuya göre İngilizce, Arapça ve Çincenin Türkçeye göre doğruluk farkı (puan, düşünce zinciri)", 560);
H3("Çince");
P("Çince, İngilizce ile Türkçe arasında bir yerdedir. Beş modelde Türkçeden anlamlı olarak daha başarılıdır (+4.8 ile +21.7 puan); gemma4:e4b’deki 0.9 puanlık fark ise anlamlı değildir (p = 0.38). Buna karşılık Çince, altı modelin tamamında İngilizceden 3.1–13.3 puan geridedir ve bu farkların hepsi anlamlıdır. Farkın konulara dağılımı İngilizceye benzemektedir: kazanç en çok sözel ve sayılar sorularındadır (phi3.5-mini’de sözelde +35.0, qwen2.5-coder:7b’de sayılarda +29.4 puan). Çince sorular da Arapça sorular gibi aynı modelle İngilizceden çevrilmiştir; buna rağmen gemma4:e4b dışındaki beş model Çincede Arapçadan 3.4–15.8 puan daha başarılıdır. Olası bir neden, modellerin eğitim verisinde Çincenin Arapça ve Türkçeden daha çok yer almasıdır; eğitim verilerinin dil dağılımı açıklanmadığı için bu deneyle doğrulanamamaktadır.");
H3("Arapça");
P("Arapça sonuçlar daha karışıktır. gemma4:e4b’deki +1.6 ve qwen3.5:9b’deki +1.5 puanlık farklar anlamlı değildir ve Bölüm 4.7’de ölçülen iki bilgisayar arasındaki farktan büyük değildir; bu iki model için Arapça ve Türkçe başarı eşit kabul edilmelidir. qwen2.5-coder:7b ve phi4-mini’deki +3.1 ve +3.9 puanlık farklar anlamlı ama küçüktür. Türkçe ve Arapça metinlerin farklı yollarla hazırlanmış olması bu farklarda bir etken olabilir. Ayrıca çeviriyi yapan gemma4:e4b’nin kendi çevirisini çözmesi, Arapça ve Çincede bu modele küçük bir avantaj sağlamış olabilir. İki model ise dikkat çekici biçimde ayrılmaktadır:");
MADDE([
  "qwen3.5:4b Arapçada 8.6 puan kaybetmiştir; Arapça, bu modelin Türkçeden düşük kaldığı tek dildir. Aynı deney ikinci bilgisayarda da aynı doğruluğu (%71.9) verdiği için bu kayıp tek bir çalıştırmaya özgü değildir (Çizelge 4.6). Kayıp denklem (−19.7 puan) ve fonksiyon (−11.4 puan) sorularında ve Kolay seviyede (−14.1 puan) yoğunlaşmaktadır. Bu modelin düşünce zinciri yanıtlarının ortanca uzunluğu Türkçede 499, İngilizcede 383, Çincede 391, Arapçada ise 243 tokendir. İncelenen örneklerde model Arapçada adımları yalnızca sözle tarif edip hesabı yapmadan bir sayı yazmaktadır. Örneğin 4f − 39 = −51 denkleminde “her iki tarafa 39 ekle, 4’e böl” yazıp −3 yerine 2.5 cevabını vermiştir.",
  "phi3.5-mini ise Arapçada 12.6 puan kazanmıştır. Bu modelin yanıtları Arapçada uzamış (ortanca 272’den 482 tokene) ve soruyu çözmeden “tanımsız” deme oranı %19.6’dan %8.5’e düşmüştür.",
]);
P("Farklı yazı sistemlerinde metin farklı sayıda tokene bölündüğü için token sayıları diller arasında yalnızca yaklaşık bir karşılaştırma sağlar.");
H3("Doğrudan cevap ve “tanımsız” yanıtları");
P("Promptlarda soru eksik ya da çelişkiliyse sayı yerine “tanımsız” yazılması istenmektedir. Ana setteki soruların hepsinin bir cevabı olduğu için bu yanıt her zaman yanlıştır. Çizelge 4.8’e göre bu kural doğrudan cevap yönteminde modele ve dile bağlı olarak çok farklı uygulanmaktadır: phi3.5-mini Arapçada soruların %62.6’sına, phi4-mini Çincede %57.8’ine “tanımsız” demiştir. Bu nedenle doğrudan cevap yönteminde phi3.5-mini’nin Arapça doğruluğu %5.5’e, phi4-mini’nin Çince doğruluğu %7.9’a düşmüştür. Düşünce zincirinde bu oran hiçbir dilde %20’ye ulaşmamaktadır.");
CIZELGE("Dillere göre “tanımsız” cevap oranı (%)", ["Model", "cot TR", "cot EN", "cot AR", "cot ZH", "zero_shot TR", "zero_shot EN", "zero_shot AR", "zero_shot ZH"], [
  ["gemma4:e4b", "3.3", "1.3", "1.5", "2.2", "1.6", "2.1", "4.2", "2.2"],
  ["qwen3.5:9b", "5.3", "0.3", "1.3", "1.5", "9.4", "1.5", "12.0", "8.1"],
  ["qwen3.5:4b", "3.4", "0.6", "4.7", "1.3", "3.9", "8.8", "18.9", "25.7"],
  ["qwen2.5-coder:7b", "7.5", "1.6", "6.2", "2.6", "3.0", "8.1", "10.6", "11.4"],
  ["phi4-mini", "7.9", "5.6", "13.3", "9.0", "12.7", "33.6", "23.7", "57.8"],
  ["phi3.5-mini", "19.6", "8.8", "8.5", "10.0", "24.1", "9.9", "62.6", "9.9"],
], [1.9, 0.7, 0.7, 0.7, 0.7, 1.05, 1.05, 1.05, 1.05], "TR: Türkçe, EN: İngilizce, AR: Arapça, ZH: Çince.");
P("Doğrudan cevap sonuçları yorumlanırken bir noktaya daha dikkat edilmelidir. Bu yöntemde modelden yalnızca cevabı yazması istenir, ancak Phi modelleri bu talimata her zaman uymamış ve soruyu yanıt içinde çözmeye başlamıştır. Doğrudan cevap yanıtlarının ortalama uzunluğu phi3.5-mini’de dile göre 168–286, phi4-mini’de Türkçede 262, Çincede 111 tokendir; diğer dört modelde ise ortalama, qwen3.5:4b’nin Çincesi (67 token) dışında en fazla 25 tokendir. Bu nedenle Phi modellerinin doğrudan cevap doğruluğu, yalnızca cevabı yazan modellerle tam olarak aynı koşulda ölçülmüş sayılmaz. Diller bu raporda bu nedenle düşünce zinciri üzerinden karşılaştırılmıştır.");
H3("Programla çözme ve doğrulama katmanı");
P("Programla çözme yönteminde de İngilizce bütün modellerde Türkçeden daha başarılıdır (gemma4:e4b’de +3.2 ile phi3.5-mini’de +23.6 puan arasında) ve PAL kodlarının hata oranı gemma4:e4b dışında azalmaktadır (örneğin phi3.5-mini’de %27.5’ten %16.3’e, qwen3.5:9b’de %12.3’ten %6.5’e). Çincede fark +1.0 ile +15.1, Arapçada −0.6 ile +9.2 puan arasındadır. PAL’ın düşünce zincirine göre durumu da dile bağlıdır. Türkçede PAL’dan kazanç sağlayan kod modeli İngilizcede düşünce zinciriyle 10.2, Çincede 9.2 puan daha başarılıdır. En zayıf model olan phi3.5-mini’de PAL’ın üstünlüğü Türkçede 10.2, Arapçada 6.9, Çincede 3.6 puandır; İngilizcede ise anlamlı bir fark kalmamıştır (−1.1 puan, p = 0.52). Buna göre modelin soruyu iyi anladığı dilde hesabı koda bırakmanın yararı azalmaktadır.");
P("Doğrulama katmanı her dilde işlevini korumuştur (Çizelge 4.9). Yüksek güvenli cevapların doğruluğu İngilizcede altı modelde %95.0–99.2 arasındadır. Türkçede yüksek güvenli cevaplarının yalnızca %77.3’ü doğru olan phi3.5-mini’de bu oran Arapçada %88.6’ya, Çincede %90.2’ye, İngilizcede %95.0’a çıkmıştır. Düşük güvenli cevaplarda doğruluk her dilde %56’nın altındadır. Böylece iki çözüm yolunun uzlaşmasına dayanan güven etiketinin dört dilde de doğru ve yanlış cevapları ayırdığı görülmektedir.");
CIZELGE("Dillere göre yüksek ve düşük güvenli cevapların doğruluğu (%, pal_dogrulama)", ["Model", "Yüksek TR", "Yüksek EN", "Yüksek AR", "Yüksek ZH", "Düşük TR", "Düşük EN", "Düşük AR", "Düşük ZH"], [
  ["gemma4:e4b", "96.3", "98.5", "96.8", "96.9", "51.9", "51.5", "55.7", "43.2"],
  ["qwen3.5:9b", "97.9", "99.2", "97.7", "98.2", "44.2", "52.3", "36.8", "38.5"],
  ["qwen3.5:4b", "96.5", "98.9", "95.5", "97.5", "42.6", "43.4", "29.6", "48.4"],
  ["qwen2.5-coder:7b", "93.5", "98.2", "91.9", "97.4", "20.2", "45.2", "24.4", "39.5"],
  ["phi4-mini", "93.2", "96.9", "93.9", "96.6", "22.3", "33.3", "21.9", "30.4"],
  ["phi3.5-mini", "77.3", "95.0", "88.6", "90.2", "10.1", "27.5", "16.2", "18.6"],
], [1.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9]);
P("Bu sonuçlar üç sınırlılıkla birlikte değerlendirilmelidir. Birincisi, İngilizce metinler özgün, Arapça ve Çince metinler ile Türkçe metinlerin bir kısmı çeviridir; bu nedenle dil farkı çeviri kalitesinden ayrılamamaktadır. İkincisi, modeller herkese açık olan bu İngilizce soruları eğitim sırasında görmüş olabilir; bu durum İngilizce doğruluğu olduğundan yüksek gösterebilir. Üçüncüsü, deneyler iki bilgisayara bölündüğü için qwen3.5:4b ve phi3.5-mini’de Arapça ile diğer diller arasındaki 2 puandan küçük farklar bilgisayardan da kaynaklanabilir; bu iki modelde gözlenen dil farkları bu değerin belirgin biçimde üzerindedir.");
H2("Literatürle Karşılaştırma");
P("Ana deneyin sonuçları, Bölüm 2.6’da özetlenen literatür bulgularıyla Çizelge 4.10’da karşılaştırılmıştır. Literatürdeki sonuçlar farklı modeller, diller ve veri kümeleriyle elde edildiği için sayılar doğrudan değil, etkinin yönü ve büyüklüğü bakımından karşılaştırılmıştır.");
CIZELGE("Ana deney sonuçlarının literatürle karşılaştırılması", ["Yöntem", "Literatürde bildirilen", "Bu çalışmada", "Değerlendirme"], [
  ["Düşünce zinciri", "GSM8K: PaLM 540B %17.9→58.1 (Wei ve ark., 2022); InstructGPT %10.4→40.7 (Kojima ve ark., 2022)", "Doğrudan cevaba göre +6 ile +72 puan (%13–21→%26–90)", "Aynı yönde; artış güçlü modellerde çok büyük, en zayıf modelde küçüktür"],
  ["Öz-tutarlılık", "40 yolla GSM8K’de +17.9 puan (Wang ve ark., 2023)", "3 yolla +0.7 ile +4.5 puan", "Aynı yönde ama küçük; yol sayısı azdır. Oy oranı güvenilir bir güven göstergesidir"],
  ["PAL", "Codex ile GSM8K’de CoT’yi +15 puan geçti (Gao ve ark., 2023)", "Güçlü modellerde −5 ile −11, zayıf modellerde +3 ile +10 puan", "Literatürdeki kazanç yalnızca hesap hatası yapan zayıf modellerde görülmüştür"],
  ["Dış doğrulama", "Dış geri bildirimsiz öz-düzeltme güvenilmez (Huang ve ark., 2024)", "Yüksek güvenli cevapların %93–98’i doğru (beş model)", "Modelden bağımsız kontrol doğru ve yanlış cevapları ayırabilmektedir"],
  ["Kalibrasyon", "Büyük modeller iyi kalibre, yeni görevde bozulma (Kadavath ve ark., 2022)", "ECE: cot_sc 0.052–0.069, pal_dogrulama 0.102–0.142 (genel modeller)", "Küçük modellerde kalibrasyon belirgin biçimde bozulmaktadır (phi3.5-mini 0.29–0.34)"],
  ["Dil", "Çevrilmiş GSM8K sorularında az temsil edilen dillerde doğruluk düşer (Shi ve ark., 2023)", "Türkçeye göre İngilizce +4 ile +35, Çince +1 ile +22, Arapça −9 ile +13 puan", "Aynı yönde; dil farkı zayıf modellerde ve sözel sorularda büyüktür"],
], [1.1, 2.2, 1.9, 2.3]);
P("Karşılaştırmanın en dikkat çekici sonucu yine PAL yöntemindedir. Gao ve ark. (2023) çalışmasında PAL’ın düşünce zincirini geçtiği bildirilirken bu çalışmada aynı sonuç yalnızca zayıf modellerde gözlenmiştir. Wei ve ark. (2022) çalışmasında düşünce zincirinin faydasının yalnızca çok büyük modellerde ortaya çıktığı bildirilmiştir; bu çalışmada ise 4 milyar parametreli qwen3.5:4b modeli bile düşünce zinciriyle %80 doğruluğa ulaşmıştır. Bu fark, güncel küçük modellerin akıl yürütme verileriyle eğitilmiş olmasıyla açıklanabilir. Dil deneyinin sonucu da Shi ve ark. (2023) çalışmasıyla uyumludur: bu çalışmada GSM8K’nin on dile çevrilmiş sürümünde modellerin eğitim verisinde az bulunan dillerde doğruluğun düştüğü bildirilmiştir. Bu projede de Türkçe, İngilizceye göre belirgin bir kayba yol açmış ve bu kayıp küçük modellerde büyümüştür.");

// ======================================================================
// 5. SONUÇLAR VE ÖNERİLER
// ======================================================================
H1("SONUÇLAR VE ÖNERİLER");
P("Bu projede, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı dil modelleriyle Türkçe matematik sorularını beş yöntemle çözen ve cevabın doğruluğunu modelden bağımsız kontrollerle denetleyen bir sistem geliştirilmiştir. Sistem, dört konu ve üç zorluk seviyesinde elle etiketlenmiş 1,162 soruluk bir set üzerinde altı modelle denenmiştir. Bu çalışmanın Bölüm 4’teki sonuçlarına göre:");
SIRALI([
  "En başarılı kombinasyon gemma4:e4b modeli ile düşünce zinciri yöntemidir (%89.9). qwen3.5:9b (%85.3) ve qwen3.5:4b (%80.5) bu modeli izlemektedir; modeller arasındaki farkların tamamı istatistiksel olarak anlamlıdır.",
  "Ara adımları yazdırmak (düşünce zinciri) altı modelin tamamında doğrudan cevaptan daha başarılıdır. Öz-tutarlılık doğruluğu 1–5 puan artırmakta, ancak süreyi üç katına çıkarmaktadır.",
  "Programla çözme yönteminin faydası modele bağlıdır: güçlü modellerde düşünce zincirinden kötü, hesap hatası yapan zayıf modellerde ise iyidir.",
  "Doğrulama katmanının yüksek güven verdiği cevaplar beş modelde %93–98 oranında doğrudur. Sistem, cevabın güvenilir olup olmadığını kullanıcıya doğru biçimde bildirebilmektedir.",
  "Elle konan zorluk etiketleri tutarlıdır: altı modelin tamamında doğruluk Kolay’dan Zor’a düzenli olarak düşmektedir.",
  "Aynı deney iki bilgisayarda tekrarlandığında doğruluk en fazla 2 puan değişmiş, ancak tek tek soruların cevapları önemli ölçüde farklılaşmıştır. Bu nedenle 2 puandan küçük farklar güçlü biçimde yorumlanmamalıdır.",
  "Aynı sorular İngilizce sorulduğunda altı modelin tamamı anlamlı olarak daha başarılıdır (+4 ile +35 puan); fark en çok zayıf modellerde ve sözel ile sayılar sorularında görülmektedir. Çince beş modelde Türkçeden iyi, altı modelde de İngilizceden geridedir. Arapçada sonuç modele bağlıdır.",
  "Modellerin doğruluk sırası dört dilde de aynıdır ve güven etiketi dört dilde de doğru ve yanlış cevapları ayırmaktadır; yüksek güvenli cevapların doğruluğu phi3.5-mini dışındaki beş modelde her dilde %91’in üzerindedir.",
]);
P("Çalışmanın sınırlılıkları da belirtilmelidir. Her konu tek bir proje üyesi tarafından etiketlendiği için iki etiketleyici arasındaki uyum ölçülememiştir. Ana setteki sorularda yerine koyma testi uygulanamamış, güven yalnızca iki çözüm yolunun uzlaşmasına dayanmıştır. Öz-tutarlılık yöntemi süre nedeniyle 600 soruda ve 3 çözüm yoluyla çalıştırılmıştır. Deney iki bilgisayarda yapıldığı için süreler yalnızca aynı bilgisayardaki modeller arasında karşılaştırılabilir; ayrıca sıcaklık 0’a rağmen farklı bilgisayarlarda doğruluk 2 puana kadar değişebilmektedir. Dil deneyinde Arapça ve Çince setler bir dil modeliyle çevrilmiş, çeviriler ana dili bu diller olan kişilerce değil yazılım araçları ve bir yapay zekâ asistanı yardımıyla denetlenmiştir; bazı sözel sorularda birim adları İngilizce kalmıştır. İngilizce metinler özgün, Türkçe metinlerin bir kısmı ise çeviri olduğundan dil farkı çeviri etkisinden ayrılamamaktadır. Modellerin herkese açık İngilizce soruları eğitim sırasında görmüş olma olasılığı da dışlanamamaktadır. Öz-tutarlılık yöntemi yalnızca Türkçede çalıştırılmıştır.");
P("Sonraki çalışmalar için şu öneriler sunulmaktadır:");
MADDE([
  "İki proje üyesinin aynı 30’ar soruyu bağımsız olarak etiketlemesi ve aralarındaki uyumun Cohen kappa katsayısıyla ölçülmesi önerilmektedir.",
  "Aynı modelin iki yolunun aynı yanlışta buluşmasını azaltmak için düşünce zincirini bir modelle, PAL’ı başka bir modelle çalıştıran çapraz doğrulamanın denenmesi önerilmektedir.",
  "Sorulardan fonksiyon ifadesini ve hedef değeri çıkaran bir katmanla yerine koyma testinin ana setteki denklem ve fonksiyon sorularında da uygulanması önerilmektedir.",
  "Matematiğe özel modellerin (örneğin MiMo-7B-RL) daha uzun yanıt sınırıyla ve bulut üzerinde çalışan büyük modellerin üst sınır referansı olarak denenmesi önerilmektedir.",
  "Arapça ve Çince çevirilerin ana dili bu diller olan kişilerce denetlenmesi ve Türkçe metinlerin İngilizceye geri çevrilerek özgün metinle karşılaştırılması, dil farkının çeviri kaynaklı kısmını ayırmak için önerilmektedir.",
  "Türkçe sorunun önce İngilizceye çevrilip sonra çözülmesinin doğruluğu artırıp artırmadığı ve fotoğraftan soru okuma ileride incelenebilecek konulardır.",
]);

