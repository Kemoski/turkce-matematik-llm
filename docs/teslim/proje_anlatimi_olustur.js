// Proje anlatımı: ekibin projeyi baştan sona anlayıp hocalara anlatabilmesi için sade dilli rehber.
//   cd docs/teslim && node proje_anlatimi_olustur.js [cikti.docx]
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType,
  BorderStyle, ShadingType, LevelFormat, ImageRun, TableOfContents, Footer, PageNumber, PageBreak,
} = require("docx");

const FONT = "Calibri";
const GEN = 9638;                       // A4, 2 cm kenar boşluğu → metin genişliği (DXA)
const SEKIL = path.join(__dirname, "sekiller");
const govde = [];

function runs(metin, ek = {}) {
  return String(metin).split(/(\*\*[^*]+\*\*|~[^~]+~|`[^`]+`)/).filter(Boolean).map((p) => {
    if (p.startsWith("**")) return new TextRun({ text: p.slice(2, -2), bold: true, font: FONT, ...ek });
    if (p.startsWith("~")) return new TextRun({ text: p.slice(1, -1), italics: true, font: FONT, ...ek });
    if (p.startsWith("`")) return new TextRun({ text: p.slice(1, -1), font: "Consolas", size: 20, ...ek });
    return new TextRun({ text: p, font: FONT, ...ek });
  });
}
const P = (...m) => m.forEach((t) => govde.push(new Paragraph({ children: runs(t), spacing: { after: 120, line: 300 } })));
const H1 = (t) => govde.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: govde.length > 4, children: [new TextRun(t)] }));
const H2 = (t) => govde.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] }));
const H3 = (t) => govde.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] }));
const MADDE = (l) => l.forEach((t) => govde.push(new Paragraph({ children: runs(t), numbering: { reference: "madde", level: 0 }, spacing: { after: 80, line: 290 } })));
const SIRA = (() => { let n = 0; return (l) => { n += 1; l.forEach((t) => govde.push(new Paragraph({ children: runs(t), numbering: { reference: "sira", level: 0, instance: n }, spacing: { after: 80, line: 290 } }))); }; })();

const kenar = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
function TABLO(basliklar, satirlar, oranlar) {
  const top = oranlar.reduce((a, b) => a + b, 0);
  const g = oranlar.map((o) => Math.floor(GEN * o / top));
  g[g.length - 1] += GEN - g.reduce((a, b) => a + b, 0);
  const hucre = (m, i, baslik) => new TableCell({
    width: { size: g[i], type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: { top: kenar, bottom: kenar, left: kenar, right: kenar },
    shading: baslik ? { type: ShadingType.CLEAR, color: "auto", fill: "1F1F1F" } : undefined,
    children: String(m).split("|").map((s) => new Paragraph({ children: runs(s, { size: 19, color: baslik ? "FFFFFF" : undefined, bold: baslik || undefined }) })),
  });
  govde.push(new Table({ width: { size: GEN, type: WidthType.DXA }, columnWidths: g,
    rows: [new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, i, true)) }),
      ...satirlar.map((s) => new TableRow({ cantSplit: true, children: s.map((m, i) => hucre(m, i, false)) }))] }));
  govde.push(new Paragraph({ children: [], spacing: { after: 120 } }));
}
// Gri zeminli bilgi kutusu: "Hocaya şöyle söyleyin" gibi notlar
function KUTU(baslik, ...satirlar) {
  const c = (k) => ({ style: BorderStyle.SINGLE, size: 6, color: k });
  govde.push(new Table({ width: { size: GEN, type: WidthType.DXA }, columnWidths: [GEN], rows: [new TableRow({ children: [new TableCell({
    width: { size: GEN, type: WidthType.DXA }, margins: { top: 120, bottom: 120, left: 180, right: 180 },
    shading: { type: ShadingType.CLEAR, color: "auto", fill: "F3F3F3" }, borders: { top: c("D9D9D9"), bottom: c("D9D9D9"), left: c("D9D9D9"), right: c("D9D9D9") },
    children: [new Paragraph({ children: runs(baslik, { bold: true }), spacing: { after: 80 } }),
      ...satirlar.map((s) => new Paragraph({ children: runs(s), spacing: { after: 60, line: 290 } }))],
  })] })] }));
  govde.push(new Paragraph({ children: [], spacing: { after: 120 } }));
}
function SEKIL_EKLE(yol, aciklama, genislik = 560) {
  if (!fs.existsSync(yol)) { P(`~[Şekil bulunamadı: ${path.basename(yol)}]~`); return; }
  const b = fs.readFileSync(yol);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  govde.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: "png", data: b, transformation: { width: genislik, height: Math.round(genislik * h / w) } })] }));
  govde.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: runs(aciklama, { italics: true, size: 19, color: "595959" }) }));
}

// =====================================================================================
govde.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 2400, after: 200 }, children: [new TextRun({ text: "Projemizi Anlamak", font: FONT, size: 60, bold: true })] }));
govde.push(new Paragraph({ spacing: { after: 400 }, children: [new TextRun({ text: "Yerel dil modelleriyle Türkçe matematik sorusu çözme ve cevap doğrulama — baştan sona, sade bir dille", font: FONT, size: 28, color: "595959" })] }));
P("Bu belge bir rapor değil. Projeyi ikimizin baştan sona anlaması ve hocalara kendi cümlelerimizle rahatça anlatabilmemiz için hazırlanmış bir rehber. Resmî ve ayrıntılı hâli proje raporunda, slaytlar sunum dosyasında.",
  "Nasıl kullanılır: Önce 1. bölümü okuyun, projenin tamamı tek sayfada orada. Sonra sırayla gidin. Gri kutular “sunumda bunu söyle” notlarıdır. En sonda hocaların sorabileceği sorular ve kısa cevapları var.");
govde.push(new Paragraph({ children: [new TextRun({ text: "İçindekiler", font: FONT, size: 28, bold: true })], spacing: { before: 400, after: 120 } }));
govde.push(new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }));

// =====================================================================================
H1("1. Proje tek sayfada");
P("**Problem.** Büyük dil modelleri (ChatGPT benzeri modeller) matematik sorularında hata yapabiliyor. Asıl tehlike şu: yanlış cevabı da doğru cevap kadar emin bir dille veriyorlar. Kullanıcı hangisinin doğru olduğunu anlayamıyor.",
  "**Ne yaptık.** Kendi dizüstü bilgisayarımızda, internete bağlanmadan çalışan küçük açık kaynaklı modellerle Türkçe matematik sorularını çözen bir sistem kurduk. Sistem soruyu çözdükten sonra cevabı **modelin kendisine sormadan**, bağımsız yollarla kontrol ediyor ve cevaba bir **güven etiketi** veriyor: yüksek, orta ya da düşük. Güven düşükse “emin değilim” diyor.",
  "**Neyi ölçtük.** İki sorunun cevabını aradık:");
SIRA(["Hangi model ve hangi çözüm yöntemi Türkçe matematik sorularında en doğru sonucu veriyor?",
  "Modelden bağımsız doğrulama, doğru ve yanlış cevapları birbirinden ayırabiliyor mu?"]);
P("**Nasıl ölçtük.** Dört konuda (sözel problem, denklem, fonksiyon, sayılar) ve üç zorlukta (Kolay, Orta, Zor) toplam **1.162 soruluk** bir set hazırladık. Bu seti **6 model** ve **5 yöntemle** çözdürdük; toplam **31.488 çözüm** yapıldı. Sonra aynı soruları İngilizce, Arapça ve Çince de çözdürüp Türkçeyle karşılaştırdık; dört dilde toplam **115.152 çözüm** oldu.",
  "**Ne bulduk (en kısa hâliyle).**");
MADDE(["En iyi kombinasyon: **Gemma 4 E4B + düşünce zinciri (adım adım çözüm), %89,9 doğru.**",
  "Modele adım adım düşündürmek her modelde doğrudan cevaptan çok daha iyi (%13–21 → %26–90).",
  "Doğrulama katmanı çalışıyor: “yüksek güven” dediği cevaplar beş modelde **%93–98** doğru, “düşük güven” dedikleri **%10–52** doğru.",
  "Elle koyduğumuz zorluk etiketleri tutarlı: altı modelin hepsinde doğruluk Kolay → Orta → Zor düzenli olarak düşüyor.",
  "Aynı sorular İngilizce sorulunca altı modelin hepsi daha başarılı; fark en güçlü modelde küçük (+4), zayıf modellerde çok büyük (+21 ile +35 puan). Çince arada, Arapça ise modele göre değişiyor."]);
KUTU("Sunumda açılış cümlesi", "“Küçük, yerel dil modelleri Türkçe matematik sorularını ne kadar doğru çözebiliyor ve bir cevabın doğru olup olmadığını modelin kendisine sormadan anlayabilir miyiz? Bu projede ikisini de sayısal olarak ölçtük.”");

// =====================================================================================
H1("2. Önce birkaç kavram");
P("Sunumda bu kelimeler sık geçecek. Hoca sorarsa tek cümleyle açıklayabilmemiz yeterli.");
TABLO(["Kavram", "Basitçe ne demek?"], [
  ["Büyük dil modeli (LLM)", "Çok büyük metinlerle eğitilmiş, bir metnin devamını tahmin ederek cevap üreten yapay zekâ modeli."],
  ["Yerel (local) model", "İnternette bir şirketin sunucusunda değil, bizim bilgisayarımızda çalışan model. Veri dışarı çıkmaz, ücretsizdir."],
  ["Ollama", "Bilgisayarda yerel modelleri indirip çalıştıran ücretsiz program. Bizim yazılımımız modellere Ollama üzerinden soru gönderiyor."],
  ["Parametre (4B, 9B)", "Modelin “boyutu”. 4B = 4 milyar sayı (ağırlık). Büyük model genelde daha akıllı ama daha yavaş ve daha çok bellek ister."],
  ["Q4 sıkıştırma", "Modelin sayılarını 16 bit yerine yaklaşık 4 bitle saklamak. 9B'lik model 18 GB'tan ~6,5 GB'a iner, 8 GB ekran kartına sığar."],
  ["Prompt (talimat)", "Modele soruyla birlikte gönderdiğimiz yönerge. Örn. “Soruyu adım adım çöz, cevabı \\boxed{} içine yaz.”"],
  ["Sıcaklık (temperature)", "Modelin ne kadar “rastgele” cevap vereceği. 0 = her adımda en olası parça seçilir, rastgelelik yok. Deneylerde 0 kullandık. Yine de farklı bilgisayarlarda sonuç birebir aynı çıkmıyor (Bölüm 8.4)."],
  ["Token", "Modelin metni böldüğü parçalar (kabaca hece/kelime parçası). Uzun cevap = çok token = daha uzun süre."],
  ["Doğruluk", "Doğru cevaplanan soru sayısı ÷ toplam soru. Ana ölçütümüz."],
  ["Güven aralığı (Wilson)", "“Doğruluk %85” dediğimizde gerçek değerin büyük olasılıkla bulunduğu aralık (örn. %83–87)."],
  ["McNemar testi", "İki modelin aynı sorulardaki farkının şans eseri olup olmadığını söyleyen istatistik testi."],
  ["ECE (kalibrasyon hatası)", "Güven skorunun ne kadar dürüst olduğu. “%90 eminim” dediği cevapların gerçekten ~%90'ı doğruysa ECE küçüktür."],
], [2.2, 5.8]);

// =====================================================================================
H1("3. Sistem nasıl çalışıyor?");
P("Bir soru sisteme girdiğinde şu yolu izliyor:");
SIRA(["**Soru gelir.** Kullanıcı web arayüzüne yazar ya da deney betiği soru setinden alır.",
  "**Yöntem seçilir.** Beş yöntemden biri (aşağıda anlatılıyor). Yöntem, modele hangi talimatı göndereceğimizi ve kaç kez soracağımızı belirler.",
  "**Model çağrılır.** Soru ve talimat Ollama'ya gönderilir, model cevabını yazar.",
  "**Cevap ayıklanır.** Modelin uzun metninden nihai sayı çekilir. Modelden cevabı `\\boxed{42}` biçiminde yazmasını istiyoruz; bu yoksa “Cevap: …” satırına, o da yoksa metindeki son sayıya bakılır. “3,5” ile “3.5” gibi yazımlar, “%40”, “₺” gibi işaretler temizlenir.",
  "**Doğrulama yapılır** (yalnızca PAL + doğrulama yönteminde): iki bağımsız çözüm karşılaştırılır, kod güvenli ortamda çalıştırılır.",
  "**Güven etiketi verilir:** yüksek / orta / düşük. Düşükse arayüz “Emin değilim” uyarısı gösterir.",
  "**Kayıt tutulur.** Deneyde her çözüm; soru, modelin ham çıktısı, ayıklanan cevap, doğru mu, süre, token ve tüm ayarlarla birlikte bir satır olarak diske yazılır."]);
SEKIL_EKLE(path.join(SEKIL, "akis_semasi.png"), "Sistemin bir soruyu çözme ve doğrulama akışı", 420);

H2("3.1. Beş çözüm yöntemi");
P("Hiçbir yöntem model eğitmeyi gerektirmiyor; hepsi hazır bir modelin üzerine eklenen “çalışma biçimleri”. Hepsi literatürdeki bir makaleye dayanıyor.");
TABLO(["Yöntem (kod adı)", "Ne yapıyor?", "Model çağrısı", "Dayandığı çalışma"], [
  ["Doğrudan cevap (zero_shot)", "Modele “sadece sayıyı yaz, açıklama yapma” deriz. Karşılaştırma tabanı.", "1", "—"],
  ["Düşünce zinciri (cot)", "“Adım adım çöz, her adımı yaz” deriz. Model önce düşünür, sonra cevaplar.", "1", "Wei ve ark. 2022; Kojima ve ark. 2022"],
  ["Öz-tutarlılık (cot_sc)", "Düşünce zincirini biraz rastgelelikle (sıcaklık 0,7) 3 kez çözdürür, çoğunluk oyunu alır.", "3", "Wang ve ark. 2023"],
  ["Programla çözme (pal)", "Model hesabı kendi yapmaz, soruyu çözen Python kodu yazar; kodu biz çalıştırırız.", "1–2", "Gao ve ark. 2023"],
  ["PAL + doğrulama (pal_dogrulama)", "Düşünce zinciri ve PAL'ı ayrı ayrı çalıştırır, iki cevabı karşılaştırır, güven etiketi verir.", "2", "Weng ve ark. 2023"],
], [2.2, 3.8, 1, 2]);
KUTU("Örnekle anlatın", "Soru: “f(x) = x² + 3x + 5 ise f(4) kaçtır?”",
  "Doğrudan cevap: model düşünmeden “21” yazabilir (yanlış).",
  "Düşünce zinciri: “16 + 12 + 5 = 33” diye adım adım gider → 33.",
  "PAL: `cevap = 4**2 + 3*4 + 5` kodunu yazar, kodu biz çalıştırırız → 33.",
  "PAL + doğrulama: iki yol da 33 buldu → uzlaşma var → **yüksek güven**.");

H2("3.2. Doğrulama katmanı (projenin asıl katkısı)");
P("Temel fikir: **cevabın doğru olup olmadığını modele sormuyoruz.** Huang ve ark. (2024) çalışması, modellerin dışarıdan bir geri bildirim olmadan kendi hatalarını güvenilir biçimde düzeltemediğini gösteriyor. O yüzden kontrolü kodla ve iki bağımsız çözümü karşılaştırarak yapıyoruz.");
MADDE(["**Güvenli kod çalıştırma (sandbox).** Modelin yazdığı kod güvenilmez kabul edilir. Önce kodun yapısı incelenir: yalnızca `math`, `fractions` ve `sympy` kütüphanelerine izin var; dosya, internet, işletim sistemi erişimi ve `eval`/`exec` gibi tehlikeli komutlar reddedilir. Kod ayrı bir süreçte, 10 saniye sınırıyla çalışır. Kod hata verirse hata mesajı modele geri gösterilir ve bir kez düzeltmesi istenir.",
  "**Uzlaşma.** Düşünce zinciri cevabı ile PAL cevabı aynı mı? (Çok küçük farklar, 10⁻⁴ göreli tolerans, aynı sayılır.)",
  "**Yerine koyma testi.** Kendi ürettiğimiz denklem sorularında bulunan cevap denkleme geri konup sağlıyor mu diye bakılır (Weng ve ark. 2023'teki öz-doğrulama fikri). Ana setteki sorular hazır veri kümelerinden geldiği için bu test orada uygulanamadı; güven yalnızca uzlaşmaya dayandı.",
  "**Final cevap.** Uzlaşma varsa ortak cevap. Yoksa düşünce zincirinin cevabı seçilir; çünkü pilot deneyde iki yöntemin anlaşmadığı durumlarda düşünce zinciri 14 kez, PAL yalnızca 1 kez haklı çıkmıştı.",
  "**Güven etiketi.** İki yol aynı cevap → **yüksek**. Kod hata verdi, sadece düşünce zinciri var → **orta**. İki yol farklı → **düşük** (“Emin değilim”). Ayrıca 0–1 arası sayısal skor: `skor = 0,6·uzlaşma + 0,4·yerine koyma`."]);
KUTU("Sık karıştırılan nokta", "PAL + doğrulama yöntemi doğruluğu artırmıyor; doğruluğu düşünce zinciriyle aynı (çünkü anlaşmazlıkta düşünce zincirini seçiyor). Katkısı başka: **hangi cevaba güvenebileceğimizi** söylüyor. Bunu sunumda açıkça söyleyin, hoca kesin soracaktır.");

// =====================================================================================
H1("4. Modeller: hangileri, nereden, neden?");
P("Tüm modelleri **Ollama**'nın model kütüphanesinden (ollama.com/library) `ollama pull <model_adı>` komutuyla indirdik. Hepsi açık ağırlıklı, ücretsiz modeller. Asıl kısıtımız bilgisayarın **8 GB ekran kartı belleği** (NVIDIA RTX 4060 Laptop). Bu yüzden 4–9 milyar parametreli modelleri, hepsi aynı şekilde 4 bit (Q4) sıkıştırılmış olarak seçtik; böylece karşılaştırma adil oldu.");
TABLO(["Model (Ollama adı)", "Boyut", "Grup", "Neden seçtik?"], [
  ["gemma4:e4b (Google)", "6,6 GB", "Genel amaçlı", "Çok dilli, Türkçesi güçlü güncel model"],
  ["qwen3.5:9b (Alibaba)", "6,6 GB", "Genel amaçlı", "Ailenin büyüğü; 8 GB'a sığan en büyük model"],
  ["qwen3.5:4b (Alibaba)", "3,3 GB", "Genel amaçlı", "Aynı ailenin küçüğü: boyutun etkisini görmek için"],
  ["qwen2.5-coder:7b (Alibaba)", "4,7 GB", "Kod modeli", "Kod yazmaya özel; PAL'da avantajlı mı diye"],
  ["phi4-mini (Microsoft)", "2,5 GB", "Küçük model", "Küçük ve hızlı; yeni kuşak"],
  ["phi3.5-mini, Q4_K_M (Microsoft)", "2,4 GB", "Küçük model", "Aynı ailenin eski kuşağı: kuşak farkını görmek için"],
], [2.6, 1, 1.4, 3.6]);
P("Denediğimiz ama dâhil etmediğimiz model: **MiMo-7B-RL** (Hugging Face'ten). Matematiğe özel ve güçlü, ama her soruda çok uzun “düşünüyor”: tam deney ~74 saat sürecekti ve programla çözmede yanıt sınırına takılıyordu. Raporda öneri olarak geçiyor.",
  "Neden model eğitmedik (fine-tune)? Proje tanımı gereği amaç hazır modelleri ve literatürdeki yöntemleri karşılaştırmaktı. 8 GB ekran kartıyla eğitim de pratik değildi. Bu, sonraki çalışma önerisi olarak raporda var.");

// =====================================================================================
H1("5. Veriler: nereden bulduk, nasıl hazırladık?");
H2("5.1. Kaynak veri kümeleri");
P("Sorular, Hugging Face gibi açık veri sitelerinden indirdiğimiz hazır veri kümelerinden geliyor. İndirme işini projedeki `indir.py` betiği yapıyor; veriler `veri_setleri/` klasörüne iniyor (lisans ve boyut nedeniyle GitHub'a koymadık).");
TABLO(["Konu", "Kaynak", "Ne tür sorular?"], [
  ["Sözel problem", "GSM8K'nın insan denetimli Türkçe sürümü (gsm8k_tr-v0.2, Hugging Face). Aslı: Cobbe ve ark. 2021", "İlkokul–ortaokul düzeyi, 2–8 adımlı hikâyeli problemler"],
  ["Denklem", "MATH (Hendrycks ve ark. 2021) cebir bölümleri + DeepMind Mathematics (Saxton ve ark. 2019) + kendi ürettiğimiz 23 zor denklem", "Birinci–ikinci derece, köklü, üslü denklemler"],
  ["Fonksiyon", "MATH cebir/orta düzey cebir/kalkülüs öncesi + DeepMind polinom değeri soruları", "f(a) değeri, bileşke, ters fonksiyon, parçalı fonksiyon"],
  ["Sayılar", "MATH sayılar teorisi bölümü", "Bölünebilme, kalan, asal çarpanlar, modüler aritmetik"],
], [1.4, 4, 2.6]);
KUTU("Bu kısmı kendiniz tamamlayın", "İngilizce kaynaklı (MATH, DeepMind) soruların Türkçeye nasıl çevrildiğini (elle mi, bir araçla mı, sonra kontrol ettik mi) siz anlatmalısınız; bu bilgi yazılım kayıtlarında yok. Sunumda bunu kendi cümlenizle söyleyin.");

H2("5.2. Etiketleme: kim ne yaptı?");
P("Aday soruları dört Excel dosyasına koyduk ve her soruya **elle** Kolay / Orta / Zor etiketi verdik. Zorluğu model sonuçlarına bakarak belirlemedik; yoksa “modeller zor sorularda kötü” sonucu döngüsel olurdu (zor = modellerin bilemediği).");
TABLO(["Dosya", "Aday soru", "Etiketleyen"], [
  ["Sözel problem", "598", "Ali Kemal Akdeniz"],
  ["Denklem", "637", "Ali Kemal Akdeniz"],
  ["Fonksiyon", "450", "İkbal Gökçe"],
  ["Sayılar", "450", "İkbal Gökçe"],
  ["Toplam", "2.135", ""],
], [3, 2, 3]);
MADDE(["**Kural (etiketleme kılavuzu):** Zorluk, sorunun kaç işlem adımı ve kaç kavram gerektirdiğine göre. Kaba ölçü: Kolay ≈ ortaokul, Orta ≈ lise, Zor ≈ yarışma düzeyi.",
  "Her soruda veri kümesinin kendi zorluk bilgisi “öneri” olarak gösterildi (GSM8K'da adım sayısı, MATH'te 1–5 seviyesi). Etiketleyiciler 2.135 sorunun **695'inde (%33)** bu öneriyi değiştirdi; yani etiketler gerçekten düşünülerek verildi.",
  "Uygun olmayan sorular not düşülerek işaretlendi: “konu dışı”, “kararsız”, “cevap şüpheli”.",
  "Düzeltmeler kayıt altında: sözel sorularda 24 çeviri hatası ve 2 cevap düzeltildi (örn. “square feet” yanlışlıkla “metrekare” çevrilmişti), denklemde 1 cevap düzeltildi."]);

H2("5.3. Birleştirme: dört Excel'den tek set");
P("Dört dosyayı `python -m data.ana_set_olustur` komutuyla tek bir soru setinde birleştirdik. Program şu kuralları uyguluyor:");
SIRA(["“Konu dışı”, “kararsız”, “cevap şüpheli” işaretli sorular alınmaz.",
  "Cevabı tek bir sayı olmayan sorular alınmaz (örn. “−2 ve 1” iki cevaplı). Sistem tek sayı karşılaştırıyor.",
  "Aynı metin iki kez varsa ikincisi alınmaz.",
  "Kalanlardan her konu × zorluk hücresine **en fazla 100 soru** sabit bir rastgelelik tohumuyla (42) seçilir. Böylece her hücre eşit ağırlıkta olur ve deney süresi makul kalır."]);
P("Sonuç: 307 soru elendi (261 konu dışı, 33 kararsız, 12 cevap şüpheli, 1 çok cevaplı), 1.828 uygun soru kaldı, bunlardan **1.162 soru** seçildi.");
TABLO(["Konu", "Kolay", "Orta", "Zor", "Toplam"], [
  ["Sözel problem", "100", "100", "100", "300"], ["Denklem", "100", "100", "100", "300"],
  ["Fonksiyon", "97", "100", "100", "297"], ["Sayılar", "100", "100", "65", "265"],
  ["Toplam", "397", "400", "365", "1.162"],
], [2.6, 1, 1, 1, 1.2]);
P("İki hücrede 100'e ulaşılamadı (Kolay fonksiyonda 97, Zor sayılarda 65 uygun soru vardı). Setin dosyasının bir “parmak izi” (içeriğin kısa özeti, `190e2621d20d`) her kayda yazılıyor; böylece iki bilgisayarın aynı setle çalıştığından emin olduk.",
  "**İngilizce set:** Aynı 1.162 soru, aynı sırayla, Excel'deki İngilizce metinleriyle ayrıca yazıldı (`--dil en`, parmak izi `a5edc9611dd3`). Cevaplar, konu ve zorluk birebir aynı; yalnızca soru metni İngilizce.");

// =====================================================================================
H1("6. Deneyi nasıl yaptık?");
H2("6.1. İş bölümü ve iki bilgisayar");
P("Toplam iş çok uzun olduğu için modelleri iki bilgisayara böldük. Doğruluk bilgisayardan bilgisayara en fazla 2 puan değişti (Bölüm 8.4). Süreler donanıma bağlı olduğu için süre karşılaştırmasını yalnızca aynı bilgisayardaki modeller arasında yaptık.");
TABLO(["Deney", "Ali'nin bilgisayarı", "İkbal'in bilgisayarı"], [
  ["Türkçe", "gemma4:e4b, qwen3.5:9b, qwen2.5-coder:7b, phi4-mini (ve phi3.5'in tekrarlanan PAL çözümleri)", "qwen3.5:4b, phi3.5-mini (düşünce zinciri, öz-tutarlılık)"],
  ["İngilizce", "gemma4:e4b, qwen3.5:9b, qwen2.5-coder:7b, phi4-mini", "qwen3.5:4b, phi3.5-mini"],
  ["Arapça", "Altı modelin hepsi", "qwen3.5:4b, phi3.5-mini (tekrar; iki bilgisayarı karşılaştırmak için)"],
  ["Çince", "gemma4:e4b, qwen3.5:9b, qwen2.5-coder:7b, phi4-mini", "qwen3.5:4b, phi3.5-mini"],
], [1.4, 3.6, 3]);
H2("6.2. Deney nasıl yürütüldü?");
MADDE(["Her model 4 yöntemle (doğrudan cevap, düşünce zinciri, PAL, PAL + doğrulama) **1.162 sorunun tamamını** çözdü. En pahalı yöntem olan öz-tutarlılık (her soruda 3 çağrı) süre nedeniyle her hücreden 50 soru, yani **600 soruda** çalıştırıldı.",
  "İş “parçalara” bölündü ve gece boyu tek komutla çalıştı: `python -m eval.partlar hepsi --model …`. Elektrik kesilse ya da bilgisayar kapansa bile aynı komut kaldığı yerden devam ediyor; her soru çözülür çözülmez diske yazılıyor.",
  "PAL + doğrulama için model yeniden çalışmadı: sıcaklık 0'da aynı bilgisayarda aynı isteğin aynı yanıtı vermesi beklendiği için düşünce zinciri ve PAL'ın kayıtlı yanıtları kullanıldı. Sonuç aynı, süre çok daha kısa.",
  "**Birleştirme:** Her bilgisayar sonuçlarını `results/ana/` klasörüne model adıyla ayrı dosyalar olarak yazdı. İkbal'in dosyalarını Ali'nin klasörüne kopyaladık; her kayıt (soru kimliği, model, yöntem) üçlüsüyle tanımlı olduğu için çakışma olmadı."]);
H2("6.3. Karşılaştığımız sorunlar (anlatmaya değer)");
TABLO(["Sorun", "Ne oldu?", "Nasıl çözdük?"], [
  ["Yavaş bağlantı", "Windows'ta “localhost” adresi her model çağrısını 2,2 sn bekletiyordu", "Adres olarak 127.0.0.1 kullandık; deney süresi ciddi kısaldı"],
  ["Ollama'nın bozulması", "Uzun çalışmalarda phi4-mini PAL yanıtlarının %96'sını boş verdi; phi3.5'te %75 “döngü” görüldü", "Ollama yeniden başlatılınca aynı sorular düzgün çözüldü. Şüpheli yanıtta modeli yeniden yükleyip tekrar soran bir koruma ekledik ve etkilenen çözümleri yeniden yaptık"],
  ["Ön kontrolün yanlış alarmı", "“Tanımsız fonksiyon” yakalayıcısı 3 geçerli soruyu (d(q), f⁻¹, fᵃ gösterimli) reddetti", "Ana sette ön kontrolü kapattık, 3 soru yeniden çözüldü"],
  ["Ondalık ayraç", "“2,625” ve “2.625” yanlışlıkla 2625 okunuyordu", "İki okumadan biri doğruysa doğru saydık"],
  ["Yüzde cevaplar", "Cevabı %70 olan soruda model 0,7 yazınca yanlış sayılıyordu", "Cevabı yüzde olan 7 soruyu elle belirledik; yalnızca onlarda oran yazımını da doğru saydık"],
], [1.6, 3.2, 3.2]);
KUTU("Bunu sunumda neden anlatmalı?", "Gerçek bir deneyde her şeyin yolunda gitmediğini, bizim bunu fark edip veriyle (yeniden başlatınca düzelmesi) kanıtladığımızı ve düzelttiğimizi gösterir. Örneğin phi3.5'in PAL doğruluğu bu düzeltmeyle %6,7'den %35,9'a çıktı.");

// =====================================================================================
H1("7. Doğruluğu nasıl ölçtük?");
MADDE(["**Doğruluk:** Ayıklanan cevap doğru cevaba (göreli 10⁻⁴ toleransla) eşitse doğru. Doğru sayısı ÷ soru sayısı.",
  "**Wilson güven aralığı:** 1.162 soruda %85 bulduk; gerçek değer büyük olasılıkla %83–87 arasında. Az sorulu hücrelerde aralık genişler.",
  "**McNemar testi:** İki modeli karşılaştırırken yalnızca birinin doğru, diğerinin yanlış bildiği sorulara bakar. Örn. Gemma 99 soruyu Qwen 9B'nin bilemediği yerde bilmiş, Qwen 9B 45 soruyu Gemma'nın bilemediği yerde; bu fark şans eseri olamayacak kadar büyük (p < 0,001).",
  "**Güven gruplarına göre doğruluk:** “Yüksek güven” denen cevapların yüzde kaçı gerçekten doğru? Doğrulamanın işe yaradığının kanıtı bu.",
  "**ECE (kalibrasyon hatası):** Güven skoru ile gerçek doğruluk ne kadar örtüşüyor? 0'a yakın = dürüst güven.",
  "**Şüpheli etiket taraması:** Modellerin çoğu aynı cevapta birleşip veri setindeki cevapla çelişiyorsa o soru elle incelenir. 16 soru listelendi; incelediklerimizde anahtar doğru çıktı, modeller ortak yanılmıştı (örn. çift katlı kökü iki kez sayıp 5 yerine 10 dediler)."]);

// =====================================================================================
H1("8. Sonuçlar");
H2("8.1. Genel tablo (Türkçe)");
TABLO(["Model", "Doğrudan", "Düşünce zinciri", "Öz-tutarlılık*", "PAL", "PAL + doğr."], [
  ["Gemma 4 E4B", "17,6", "**89,9**", "90,0", "84,9", "89,9"],
  ["Qwen3.5 9B", "20,9", "85,3", "88,3", "74,4", "85,3"],
  ["Qwen3.5 4B", "13,0", "80,5", "82,7", "69,3", "80,5"],
  ["Qwen2.5-Coder 7B", "18,3", "58,8", "61,5", "61,4", "58,9"],
  ["Phi-4-mini", "20,7", "50,6", "50,2", "48,3", "50,6"],
  ["Phi-3.5-mini", "19,4", "25,6", "26,3", "35,9", "25,0"],
], [2.2, 1.1, 1.4, 1.4, 1, 1.2]);
P("~* Öz-tutarlılık 600 soruda, diğerleri 1.162 soruda. Değerler yüzde doğruluk.~");
SEKIL_EKLE(path.join(SEKIL, "ana_dogruluk.png"), "Model ve yönteme göre doğruluk (hata çubukları %95 güven aralığı)", 560);
H2("8.2. Yedi bulgu ve nasıl yorumlanır");
SIRA(["**Model sıralaması net:** Gemma > Qwen 9B > Qwen 4B > Coder > Phi-4 > Phi-3.5. 15 model çiftinin hepsinde fark anlamlı (McNemar p < 0,001). Aynı ailede büyük model daha iyi (Qwen 9B, 4B'den 4,8 puan); yeni kuşak eskisinden çok daha iyi (Phi-4, Phi-3.5'ten 25,0 puan).",
  "**Adım adım düşündürmek her modelde işe yarıyor:** doğrudan cevap %13–21'de kalırken düşünce zinciri %26–90. Kojima ve ark. (2022) ile Wei ve ark. (2022) bulgusu Türkçede ve küçük modellerde de geçerli.",
  "**Zorluk etiketleri tutarlı:** Her modelde Kolay > Orta > Zor (Gemma 97 / 93 / 79). Zayıf modeller Zor'da daha çok kaybediyor (32–36 puan; güçlülerde 18–24).",
  "**Konular:** Denklem en kolay (Qwen 9B'de %95). Güçlü modeller en çok sözelde, zayıf modeller sayılarda zorlanıyor (Phi-3.5 sayılarda %8).",
  "**PAL modele göre değişiyor:** Güçlü modellerde düşünce zincirinden 5–11 puan kötü, en zayıf modelde 10 puan iyi. Yorum: Gao ve ark. (2023)'e göre PAL'ın avantajı hesabı bilgisayara bırakmak. Hesap hatası yapan zayıf model bundan kazanıyor; hesabı zaten doğru yapan güçlü model ise soruyu koda dökerken hata yapıyor.",
  "**Öz-tutarlılık az kazandırıyor:** Aynı 600 soruda +0,7 ile +4,5 puan, buna karşılık ~3 kat süre. Wang ve ark. (2023) 40 çözümle +17,9 puan bulmuştu; biz donanım nedeniyle 3 çözüm kullandık.",
  "**Doğrulama işe yarıyor (asıl katkı):** “Yüksek güven” cevapları beş modelde %93–98 doğru (Qwen 9B'de 803 cevabın %97,9'u). “Düşük güven” cevapları %10–52 doğru. Yani sistem “emin değilim” dediğinde gerçekten dikkat etmek gerekiyor."]);
SEKIL_EKLE(path.join(SEKIL, "ana_guven.png"), "PAL + doğrulama: güven etiketine göre doğruluk (çubuk üstü: cevap sayısı)", 400);
SEKIL_EKLE(path.join(SEKIL, "ana_zorluk.png"), "Zorluğa göre düşünce zinciri doğruluğu", 400);

H2("8.3. Dil deneyi: Türkçe, İngilizce, Arapça, Çince");
P("Aynı 1.162 soruyu dört dilde çözdürdük; talimat da sorunun dilindeydi. Öz-tutarlılık yalnızca Türkçede çalıştı. İngilizce metinler soruların özgün hâli. Arapça ve Çinceyi Gemma 4 E4B ile İngilizceden çevirdik, sonra yazılım araçları ve bir yapay zekâ asistanıyla denetledik; ana dili bu diller olan biri kontrol etmedi.");
TABLO(["Model", "Türkçe", "İngilizce", "Arapça", "Çince"], [
  ["Gemma 4 E4B", "89,9", "93,9 (+4,0*)", "91,6 (+1,6)", "90,8 (+0,9)"],
  ["Qwen3.5 9B", "85,3", "93,7 (+8,4*)", "86,7 (+1,5)", "90,1 (+4,8*)"],
  ["Qwen3.5 4B", "80,5", "90,4 (+10,0*)", "71,9 (−8,6*)", "87,3 (+6,9*)"],
  ["Qwen2.5-Coder 7B", "58,8", "83,7 (+25,0*)", "61,9 (+3,1*)", "77,7 (+18,9*)"],
  ["Phi-4-mini", "50,6", "71,5 (+20,9*)", "54,5 (+3,9*)", "63,9 (+13,3*)"],
  ["Phi-3.5-mini", "25,6", "60,6 (+34,9*)", "38,2 (+12,6*)", "47,3 (+21,7*)"],
], [2.2, 1, 1.6, 1.6, 1.6]);
P("~Düşünce zinciri doğruluğu (%). Parantez içinde Türkçeye göre fark (puan). * fark istatistiksel olarak anlamlı (McNemar p < 0,05).~");
SEKIL_EKLE(path.join(SEKIL, "ana_dil.png"), "Düşünce zinciri: dört dilde doğruluk", 540);
MADDE(["**İngilizce altı modelin hepsinde en iyi dil.** Gemma Türkçede yalnızca 4 puan kaybediyor, Phi-3.5 ise 35 puan.",
  "**Çince arada:** beş modelde Türkçeden iyi, altı modelde de İngilizceden kötü.",
  "**Arapça karışık:** Gemma ve Qwen 9B'de Türkçeyle aynı sayılır. Qwen 4B 8,6 puan kaybediyor, çünkü Arapçada hesabı yapmadan kısa kesip sayı yazıyor. Phi-3.5 ise 12,6 puan kazanıyor.",
  "**Model sıralaması dört dilde de aynı.** Yalnız Gemma ile Qwen 9B arasındaki fark İngilizce ve Çincede anlamlı değil.",
  "**Fark konuya bağlı:** En çok sözel ve sayılarda, yani dilin ağır bastığı sorularda. Denklemde güçlü modeller dilden az etkileniyor.",
  "**Doğrulama dört dilde de çalışıyor:** Yüksek güven dediği cevaplar Phi-3.5 dışındaki beş modelde her dilde %92–99 doğru."]);
KUTU("Dürüst yorum (hoca sorarsa)", "İngilizcedeki üstünlüğün bir kısmı Türkçe zorluğundan değil, iki başka şeyden gelebilir: (1) GSM8K ve MATH'in aslı İngilizce, modeller bu soruları eğitimde görmüş olabilir; (2) Türkçe metinlerin bir kısmı çeviri olduğu için çeviri kusurları var (sözel sorularda 24 tanesini düzelttik). Bu yüzden “Türkçe kesin şu kadar kötü” demiyoruz; “küçük modeller Türkçede belirgin biçimde zorlanıyor ve fark zayıf modellerde çok büyük” diyoruz.");

H2("8.4. Aynı deney iki bilgisayarda aynı sonucu veriyor mu?");
P("Arapça deneyi iki modelle (Qwen3.5 4B ve Phi-3.5-mini) iki bilgisayarda da yaptık. Toplam doğruluk en fazla **2 puan** değişti ve fark hiçbir yöntemde anlamlı çıkmadı. Ama tek tek sorularda cevaplar her zaman aynı değil: düşünce zincirinde Qwen 4B soruların %78'inde, Phi-3.5 %55'inde iki bilgisayarda aynı cevabı verdi.",
  "Olası neden: model her adımda milyonlarca ondalıklı işlem yapıyor. Farklı donanım bunları son basamaklarda çok az farklı hesaplayabiliyor. İki aday kelime neredeyse eşitse bu küçük fark seçimi, o da cevabın devamını değiştiriyor. Bu yüzden 2 puandan küçük farklara büyük anlam yüklemiyoruz.");

// =====================================================================================
H1("9. Yazılım: hangi parça ne işe yarıyor?");
TABLO(["Klasör / dosya", "Ne yapar?"], [
  ["cozucu/model_client.py", "Ollama ile konuşur: soruyu gönderir, cevabı alır; bozuk yanıtta modeli yeniden yükleyip tekrar dener."],
  ["cozucu/cevap.py", "Modelin uzun metninden nihai sayıyı çeker, sayı biçimlerini düzeltir, iki cevabı karşılaştırır."],
  ["cozucu/solvers/", "Beş yöntem (her biri ayrı dosya) ve tüm prompt şablonları (dört dilde)."],
  ["cozucu/verifiers/", "Güvenli kod çalıştırma, uzlaşma, yerine koyma ve güven skoru."],
  ["data/", "Soru setlerini kurar (Excel → ana set, İngilizce set), Arapça ve Çinceye çevirir, soru üretici, etiket uyumu aracı."],
  ["eval/partlar.py", "Deneyi parçalara bölüp çalıştırır, kaldığı yerden devam eder, iki bilgisayara bölüşmeyi sağlar."],
  ["eval/analiz.py", "Tüm tabloları, grafikleri, güven aralıklarını, McNemar ve ECE'yi hesaplar; Excel raporu üretir."],
  ["eval/dil_karsilastir.py", "Türkçe sonuçları diğer dillerle soru soru eşleştirip karşılaştırır."],
  ["api/ ve web/", "Web arayüzü: sunucu (FastAPI) ve HTML/CSS/JavaScript sayfası."],
  ["tests/", "398 otomatik test: gerçek model olmadan, sahte bir Ollama ile tüm parçaları sınar."],
], [2.6, 5.4]);
P("**Web arayüzü** (`python -m api.sunucu` → http://127.0.0.1:8000) dört sekmeden oluşuyor:");
MADDE(["**Çöz:** Soru yaz (ya da test setinden getir), model, dil (TR/EN/AR/ZH), sıcaklık ve yöntemi seç. Cevap, güven etiketi, doğrulama akışı (adım adım çözüm → kod → uzlaşma → güven), çözüm adımları ve çalıştırılan kod görünür.",
  "**Karşılaştır:** Aynı soruyu iki model ya da iki yöntemle yan yana çözer.",
  "**Sonuçlar:** Deney tabloları, grafikler, soru soru doğru/yanlış gezgini ve Excel indirme.",
  "**Diller:** Türkçeyi İngilizce, Arapça ya da Çinceyle karşılaştıran grafik ve tablolar."]);
P("Tasarım bilerek sade: siyah, beyaz ve gri. Renk yalnızca doğru/yanlış ve güven bilgisinde var. Açık/koyu tema düğmesi sağ üstte.");
KUTU("Canlı demo önerisi (2–3 dakika)", "1) “fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?” sorusunu PAL + doğrulama ile çözün: iki yol 33 bulur, yüksek güven. 2) Aynı soruyu doğrudan cevapla çözün: yanlış çıkabilir, hiçbir uyarı yok (yöntem farkı). 3) Sonuçlar sekmesinde ısı tablosunu ve güven grafiğini gösterin. 4) Diller sekmesinde İngilizce ve Çince farkını gösterin. Not: ilk soruda model belleğe yüklenirken 30–60 sn sürebilir; demodan önce bir soru çözüp modeli “ısıtın”.");
SEKIL_EKLE(path.join(SEKIL, "web_soru.png"), "Çöz sekmesi: soru, model, dil ve yöntem seçimi", 540);
SEKIL_EKLE(path.join(SEKIL, "web_cevap.png"), "Sonuç kartı: cevap, güven etiketi, doğrulama akışı, adımlar ve kod", 360);

// =====================================================================================
H1("10. Sınırlılıklar (bunları biz söyleyelim)");
MADDE(["Her konuyu tek kişi etiketledi; iki kişinin aynı soruda ne kadar anlaştığı (Cohen kappa) ölçülmedi.",
  "Ana sette yerine koyma testi uygulanamadı; güven yalnızca iki yolun uzlaşmasına dayandı. İki yol aynı yanlışta buluşursa sistem buna da yüksek güven verebiliyor (en çok zayıf modelde: Phi-3.5'te yüksek güvenin %77'si doğru).",
  "Öz-tutarlılık süre nedeniyle 600 soruda ve 3 çözümle çalıştı.",
  "Deney iki farklı bilgisayarda yapıldı; süreler yalnızca aynı bilgisayardaki modeller arasında karşılaştırılabilir.",
  "Türkçe soruların bir kısmı çeviri; dil karşılaştırmasında veri sızıntısı ve çeviri kusuru etkisi ayrılamıyor.",
  "Arapça ve Çince çevirileri ana dili bu diller olan biri denetlemedi; Arapçada 29, Çincede 35 sözel soruda birim adları İngilizce kaldı.",
  "Phi modelleri “yalnızca cevabı yaz” talimatına her zaman uymadı, bu yüzden doğrudan cevap yöntemindeki sonuçları diğerleriyle tam aynı koşulda değil."]);

// =====================================================================================
H1("11. Hocaların sorabileceği sorular ve kısa cevaplar");
const SORU = (s, c) => { govde.push(new Paragraph({ children: runs(`**S: ${s}**`), spacing: { before: 160, after: 60 } })); P(`C: ${c}`); };
SORU("Neden kendi modelinizi eğitmediniz?", "Amaç hazır modelleri ve literatürdeki yöntemleri karşılaştırmaktı; ayrıca 8 GB ekran kartıyla eğitim pratik değil. Literatürdeki yöntemlerin hiçbiri eğitim gerektirmiyor. İnce ayar (LoRA) sonraki çalışma önerimiz.");
SORU("Neden bulut modelleri (ChatGPT gibi) değil de yerel modeller?", "Veri gizliliği, ücretsiz olması ve internet gerektirmemesi. Ayrıca literatür çoğunlukla büyük bulut modellerini incelemiş; küçük yerel modellerin Türkçe başarısı az bilinen bir konu.");
SORU("Doğrulama doğruluğu artırmıyorsa ne işe yarıyor?", "Hangi cevaba güvenebileceğimizi söylüyor. Yüksek güven dediği cevaplar %93–98 doğru, düşük dediği %10–52. Gerçek kullanımda “emin değilim” uyarısı, kullanıcının yanlış cevaba güvenmesini önlüyor.");
SORU("Neden modele “cevabın doğru mu?” diye sormadınız?", "Huang ve ark. (2024) modellerin dış geri bildirim olmadan kendini güvenilir biçimde düzeltemediğini gösterdi. O yüzden kontrolü modelden bağımsız yaptık: kod çalıştırma ve iki bağımsız çözümün karşılaştırılması.");
SORU("PAL literatürde iyiyken sizde neden kötü?", "Literatürde çok büyük modeller ve İngilizce sorular kullanıldı. Bizde güçlü küçük modeller hesabı zaten doğru yapıyor ama Türkçe soruyu koda dökerken hata yapıyor; kod hata oranı Qwen'de %11–14. Zayıf modelde ise PAL 10 puan kazandırdı. Yani PAL'ın faydası modelin gücüne bağlı.");
SORU("Zorluk etiketleri öznel değil mi?", "Öznel bir yanı var; bu yüzden bir kılavuzla etiketledik ve model sonuçlarına bakmadık. Etiketlerin tutarlı olduğunun kanıtı: altı modelin hepsinde doğruluk Kolay'dan Zor'a düzenli düşüyor. İki kişinin uyumunu ölçmemiş olmamız sınırlılık olarak raporda.");
SORU("Sonuçlar tesadüf olabilir mi?", "1.162 soruyla güven aralıkları dar (±2 puan civarı). Model farkları McNemar testiyle sınandı, Türkçede hepsi p < 0,001. Türkçe–İngilizce farkı da altı modelin hepsinde anlamlı.");
SORU("Neden sıcaklık 0?", "Rastgeleliği kaldırmak, yani deneyi olabildiğince tekrarlanabilir yapmak için. Yalnızca öz-tutarlılık farklı çözümler üretmek için 0,7 kullanıyor.");
SORU("Aynı deneyi tekrar yapabilir miyiz?", "Evet. Kod GitHub'da, paket sürümleri sabit (requirements.lock.txt), soru seti parmak iziyle tanımlı, tohum değeri sabit, her kayıtta tüm ayarlar var. Aynı komutlar toplamda çok yakın sonuç verir: iki bilgisayarda denedik, doğruluk en fazla 2 puan değişti. Tek tek cevaplar ise farklı çıkabilir (Bölüm 8.4).");
SORU("Hangi modeli önerirsiniz?", "Doğruluk için Gemma 4 E4B + düşünce zinciri (%89,9, soru başına yaklaşık 7 sn). Güven de isteniyorsa PAL + doğrulama: aynı doğruluk, ek olarak güven etiketi (yaklaşık 11 sn).");
SORU("Neden Arapça ve Çince?", "Türkçedeki kaybın yalnızca “İngilizce değil” diye mi olduğunu görmek için. İkisi de Latin dışı yazı kullanıyor. Sonuç: İngilizce dışındaki dillerin etkisi aynı değil; Çince Türkçeden belirgin iyi, Arapça modele göre değişiyor.");
SORU("İngilizce neden daha iyi?", "Modeller çoğunlukla İngilizce veriyle eğitiliyor. Ama bir kısmı da soruların aslının İngilizce olmasından (eğitimde görülmüş olabilir) ve Türkçe çeviri kusurlarından gelebilir. Fark matematik gösteriminin baskın olduğu denklem/fonksiyonda küçük, dilin ağır olduğu sözel ve sayılarda büyük.");

// =====================================================================================
H1("12. Sunum akışı için kısa plan");
TABLO(["Bölüm", "Kim? (öneri)", "Süre", "Ana mesaj"], [
  ["Giriş ve problem", "", "1,5 dk", "Modeller yanlışı da emin söylüyor; iki araştırma sorumuz"],
  ["Yöntemler ve doğrulama", "", "3 dk", "Beş yöntem; cevabı modele sormadan kontrol"],
  ["Veri ve etiketleme", "", "2 dk", "2.135 aday → 1.162 soru; elle zorluk; iş bölümü"],
  ["Modeller ve deney", "", "2 dk", "6 yerel model, Türkçede 31.488 çözüm, iki bilgisayar, sorunlar"],
  ["Sonuçlar", "", "4 dk", "Gemma en iyi; adım adım düşünmek şart; doğrulama %93–98"],
  ["Dil deneyi", "", "1,5 dk", "İngilizce en iyi, Çince arada, Arapça modele bağlı; sıralama aynı"],
  ["Demo", "", "2 dk", "Aynı soru: PAL + doğrulama vs doğrudan cevap"],
  ["Sonuç ve öneriler", "", "1 dk", "Sınırlılıklar, sonraki adımlar"],
], [2.2, 1.4, 0.9, 3.5]);
P("“Kim?” sütununu aranızda paylaşın. Her bölümün ana mesajını tek cümleyle söyleyebilmeniz yeterli; sayıların hepsini ezberlemeye gerek yok, slaytlarda var.");

// =====================================================================================
const belge = new Document({
  creator: "Ali Kemal Akdeniz, İkbal Gökçe", title: "Projemizi Anlamak", features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 34, bold: true, color: "111111" }, paragraph: { spacing: { before: 120, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 27, bold: true, color: "222222" }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 23, bold: true }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
    { reference: "sira", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: "7F7F7F" })] })] }) },
    children: govde,
  }],
});
const cikti = process.argv[2] || path.join(__dirname, "Proje_Anlatimi.docx");
Packer.toBuffer(belge).then((b) => { fs.writeFileSync(cikti, b); console.log("yazildi:", cikti); });
