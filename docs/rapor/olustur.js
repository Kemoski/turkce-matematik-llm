// Proje raporu oluşturucu — teknik makale yazım kurallarına göre (Arial, 12/14 pt, renksiz).
//   cd docs/rapor && node olustur.js ../../Proje_Raporu.docx
// Şekiller önce üretilmelidir: python docs/rapor/sekiller_olustur.py
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, LevelFormat, Footer, PageNumber, TableOfContents, PageBreak, ImageRun,
} = require("docx");

const FONT = "Arial";
const SIYAH = "000000";
const GOVDE = 24;      // 12 pt
const BASLIK = 28;     // 14 pt
const KOD = 20;        // 10 pt
const SAYFA_GENISLIK = 9026; // A4, 1" kenar boşlukları (DXA)
const SEKIL_KLASORU = path.join(__dirname, "sekiller");

const icerik = [];
let tabloNo = 0, sekilNo = 0, listeNo = 0;

// ---------- Yardımcılar ----------
function runs(metin, ek = {}) {
  return metin.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((p) =>
    p.startsWith("**")
      ? new TextRun({ text: p.slice(2, -2), bold: true, font: FONT, color: SIYAH, ...ek })
      : new TextRun({ text: p, font: FONT, color: SIYAH, ...ek }));
}
const H1 = (t) => icerik.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t })], pageBreakBefore: true }));
const H2 = (t) => icerik.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t })] }));
const H3 = (t) => icerik.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: t })] }));
const P = (...m) => m.forEach((t) => icerik.push(new Paragraph({ children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 140, line: 300 } })));
function MADDE(l) { l.forEach((t) => icerik.push(new Paragraph({ children: runs(t), numbering: { reference: "madde", level: 0 }, spacing: { after: 80, line: 290 } }))); }
function SIRALI(l) { listeNo += 1; l.forEach((t) => icerik.push(new Paragraph({ children: runs(t), numbering: { reference: "sira", level: 0, instance: listeNo }, spacing: { after: 80, line: 290 } }))); }
function KOD_BLOGU(metin) {
  const kenar = { style: BorderStyle.SINGLE, size: 4, color: SIYAH, space: 4 };
  const satirlar = metin.replace(/^\n/, "").replace(/\s+$/, "").split("\n");
  satirlar.forEach((s, i) => icerik.push(new Paragraph({
    children: [new TextRun({ text: s.length ? s : " ", font: FONT, size: KOD, color: SIYAH })],
    border: { top: kenar, left: kenar, bottom: kenar, right: kenar },
    spacing: { before: i === 0 ? 120 : 0, after: i === satirlar.length - 1 ? 200 : 0, line: 250 },
    indent: { left: 144, right: 144 }, keepLines: true,
  })));
}
function aciklamaSatiri(metin) {
  icerik.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100, after: 240 },
    children: [new TextRun({ text: metin, bold: true, italics: true, font: FONT, color: SIYAH })] }));
}
function TABLO(basliklar, satirlar, aciklama, oranlar) {
  tabloNo += 1;
  const toplam = oranlar.reduce((a, b) => a + b, 0);
  const g = oranlar.map((o) => Math.floor((SAYFA_GENISLIK * o) / toplam));
  g[g.length - 1] += SAYFA_GENISLIK - g.reduce((a, b) => a + b, 0);
  const kenar = { style: BorderStyle.SINGLE, size: 4, color: SIYAH };
  const hucre = (metin, i, baslik) => new TableCell({
    width: { size: g[i], type: WidthType.DXA }, borders: { top: kenar, left: kenar, bottom: kenar, right: kenar },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(metin).split("\n").map((s) => new Paragraph({ children: runs(s, baslik ? { bold: true } : {}), spacing: { after: 0, line: 260 } })),
  });
  icerik.push(new Table({ width: { size: SAYFA_GENISLIK, type: WidthType.DXA }, columnWidths: g, rows: [
    new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, i, true)) }),
    ...satirlar.map((s) => new TableRow({ cantSplit: true, children: s.map((m, i) => hucre(m, i, false)) })),
  ] }));
  aciklamaSatiri(`Tablo ${tabloNo}: ${aciklama}`);
}
function pngBoyutu(yol) { const b = fs.readFileSync(yol); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }
function SEKIL(dosya, aciklama, genislikPx = 600) {
  const yol = path.join(SEKIL_KLASORU, dosya);
  if (!fs.existsSync(yol)) { P(`(Şekil bulunamadı: ${dosya} — önce python docs/rapor/sekiller_olustur.py çalıştırılmalı.)`); return; }
  sekilNo += 1;
  const [w, h] = pngBoyutu(yol);
  icerik.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120 }, keepNext: true, children: [
    new ImageRun({ type: "png", data: fs.readFileSync(yol), transformation: { width: genislikPx, height: Math.round(genislikPx * h / w) } })] }));
  aciklamaSatiri(`Şekil ${sekilNo}: ${aciklama}`);
}

// ======================================================================
// KAPAK
// ======================================================================
const kapak = (t, ek = {}) => icerik.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: t, font: FONT, color: SIYAH, ...ek })] }));
for (let i = 0; i < 8; i++) icerik.push(new Paragraph({ children: [] }));
kapak("LLM ile Türkçe Matematik Sorusu Çözme ve Cevap Doğrulama Sistemi", { bold: true, size: BASLIK });
kapak("Sistemin Çalışma Mantığı, Kod Yapısı, Pilot Deney Sonuçları ve Geliştirmeler", { size: GOVDE });
for (let i = 0; i < 6; i++) icerik.push(new Paragraph({ children: [] }));
kapak("Selçuk Üniversitesi Bilgisayar Mühendisliği", { size: GOVDE });
kapak("Hazırlayan: Ali Kemal Akdeniz", { size: GOVDE });
kapak("Ekim 2026 (sürüm 2)", { size: GOVDE });
icerik.push(new Paragraph({ children: [new PageBreak()] }));
icerik.push(new Paragraph({ children: [new TextRun({ text: "İçindekiler", bold: true, font: FONT, size: BASLIK, color: SIYAH })], spacing: { after: 200 } }));
icerik.push(new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }));

// ======================================================================
// 1. GİRİŞ
// ======================================================================
H1("1. Giriş");
P("Büyük dil modelleri (LLM) Türkçe bir matematik sorusunu okuyup anlamakta oldukça başarılıdır; ancak aynı model, çözümün içindeki basit bir çarpmayı yanlış yapabilir, soruyu yanlış yorumlayabilir ya da hiç hesap yapmadan “makul görünen” bir sayı uydurabilir. Daha önemlisi, model yanlış cevabı da doğru cevap kadar kendinden emin bir dille yazar. Kullanıcı için asıl sorun yanlış cevabın kendisi değil, yanlış cevabın doğru cevaptan ayırt edilememesidir.");
P("Bu proje iki soruya cevap arar: **(1)** Bilgisayarda yerel olarak çalışan küçük (4–9 milyar parametreli) açık kaynaklı modellerden hangisi, hangi çözüm yöntemiyle Türkçe matematik sorularında en doğru sonucu verir? **(2)** Modelin cevabını modelden bağımsız yollarla kontrol eden bir doğrulama katmanı, doğru ve yanlış cevapları birbirinden ayırabilir mi; yani sistem “emin değilim” demesi gereken yerde bunu söyleyebilir mi?");
P("Bu rapor, bu soruları sayısal olarak cevaplamak için geliştirilen uygulamanın nasıl çalıştığını anlatır: her dosyanın ne yaptığı, neden o şekilde tasarlandığı, hangi bileşenle nasıl konuştuğu ve bir soru sisteme girdiğinde arka planda hangi adımların hangi sırayla gerçekleştiği. Ayrıca 3 model × 5 yöntem × 100 soruluk pilot deneyin sonuçları ve bu sonuçlardan yola çıkarak yapılan geliştirmeler anlatılır.");
P("**Proje durumu:** Başlangıç belgesindeki (CLAUDE.md) tüm kilometre taşları (M0–M7) tamamlanmış, pilot deney 1500 çözümle (3 model × 5 yöntem × 100 soru) hatasız yürütülmüştür. Pilot sonuçlarının ortaya çıkardığı zayıflıklar giderilmiş (Bölüm 13), soruları 1–5 arası zorluk seviyelerine ayıran 300 soruluk ikinci bir test seti (v2) ve 40 soruluk bir “tuzak” (çözülemez soru) seti hazırlanmıştır. v2 deneyi bu rapor yazıldığında henüz çalıştırılmamıştır. Sistem 298 otomatik testle doğrulanmaktadır. Başlangıç belgesinde var olduğu belirtilen “pilot_app” klasörü bulunamadığı için, onun yerine geçecek çekirdek kodlar belgedeki kurallara göre sıfırdan yazılmıştır.");

// ======================================================================
// 2. TEMEL KAVRAMLAR
// ======================================================================
H1("2. Temel Kavramlar");
P("Sistemin parçalarını anlatmadan önce, bu parçaların üzerine kurulduğu kavramları açıklamak gerekir. Bu bölümdeki her kavram, ilerleyen bölümlerde doğrudan bir kod dosyasına karşılık gelecektir.");
H2("2.1 Büyük Dil Modeli ve Token");
P("Büyük dil modeli, bir metnin devamında hangi parçanın gelmesinin en olası olduğunu tahmin etmek üzere eğitilmiş bir sinir ağıdır. Model metni **token** adı verilen parçalar hâlinde işler: bir token bazen bir kelime, bazen bir kelimenin parçası (“kazan” + “ır”), bazen de tek bir rakamdır. Model her adımda bir sonraki token için olasılık dağılımı hesaplar, bir token seçer, onu metne ekler ve işlemi tekrarlar. Bu yüzden üretilen token sayısı hem cevabın uzunluğunu hem de harcanan süreyi belirler.");
P("Projede her çağrı için iki sayı kaydedilir: modelin **ürettiği** token sayısı ve modele **gönderilen** (girdi) token sayısı. Örneğin demo sorusunda zero-shot yöntemi 7 token üretirken, adım adım çözüm ve kod birlikte yaklaşık 320 token üretmiş, modele yaklaşık 630 token gönderilmiştir. Yöntemler arasındaki maliyet farkı bu sayılarla ölçülür.");
H2("2.2 Yerel Model Sunucusu: Ollama");
P("**Ollama**, açık kaynaklı dil modellerini kişisel bilgisayarda çalıştıran bir sunucu programıdır. Arka planda çalışır ve 11434 numaralı portta bir HTTP arayüzü açar. Python kodu modelle doğrudan değil, bu arayüz üzerinden konuşur: soruyu JSON biçiminde bir isteğe koyup gönderir, Ollama modeli ekran kartına yükler, cevabı üretir ve JSON olarak döndürür. Modeli değiştirmek için istekteki model adını değiştirmek yeterlidir. İki uç nokta kullanılır:");
MADDE([
  "**/api/tags**: Kurulu modellerin listesi. Arayüzdeki model seçim kutusu bu listeyi kullanır; model adları koda sabit yazılmaz.",
  "**/api/chat**: Mesajı alır, modelin cevabını, üretilen token sayısını (eval_count) ve girdi token sayısını (prompt_eval_count) döndürür.",
]);
P("**Q4 sıkıştırma:** 9 milyar parametreli bir model 16 bitlik ağırlıklarla yaklaşık 18 GB bellek ister ve 8 GB ekran kartına sığmaz. Q4 sıkıştırmada ağırlıklar yaklaşık 4 bite indirilir ve model 6–7 GB’a düşer; bedeli küçük bir doğruluk kaybıdır. Tüm modeller Ollama’nın varsayılan Q4 sürümleriyle kullanıldığından karşılaştırma adildir. Aynı nedenle 27 milyar parametreli bir model (Q4’te yaklaşık 16–17 GB) bu bilgisayarda çalıştırılamaz; böyle modeller ancak bulut üzerinden denenebilir (Bölüm 13.6).");
P("**Düşünme (thinking) modu:** Qwen3.5 gibi bazı modeller cevaptan önce uzun bir iç düşünme metni üretebilir. Bu doğruluğu artırabilir ama süreyi katlar. Varsayılan olarak kapalıdır; deney betiği --dusunme seçeneğiyle ayrı bir deney koşulu olarak açılabilir.");
H2("2.3 Sıcaklık ve Tohum");
P("**Sıcaklık (temperature)**, modelin olasılık dağılımından nasıl seçim yapacağını belirler. Sıcaklık 0’da model her zaman en olası token’ı seçer ve aynı soruya her seferinde aynı cevabı verir; sıcaklık yükseldikçe cevaplar çeşitlenir. Bilimsel karşılaştırmada deneyin tekrarlanabilir olması gerektiği için deneylerde sıcaklık 0’dır. Tek istisna öz-tutarlılık yöntemidir: bilerek farklı çözüm yolları üretmek için 0,7 kullanır.");
P("**Tohum (seed)**, rastgele sayı üretecinin başlangıç değeridir. Öz-tutarlılık yöntemi aynı soruyu üç kez 0,7 sıcaklıkla çözdürür; üç çağrıya aynı tohum verilseydi üçü de birebir aynı “rastgele” cevabı üretirdi ve oylamanın anlamı kalmazdı. Bu yüzden her örneğe farklı tohum (42, 43, 44) verilir: hem çeşitlilik sağlanır hem de deney tekrarlandığında aynı üç cevap elde edilir.");
H2("2.4 Prompt ve Prompt Şablonu");
P("**Prompt**, modele gönderilen talimat metnidir. “Yalnızca sayıyı yaz” denen model doğrudan tahmin eder; “adım adım çöz” denen model ara işlemleri yazar. Projedeki yöntemlerin önemli bir kısmı aslında farklı prompt’lardır. Tüm şablonlar tek bir dosyada (promptlar.py) tutulur; böylece üç model de birebir aynı talimatı alır. Şablonlar nihai cevabın \\boxed{} içine yazılmasını ister (örneğin \\boxed{42}); böylece cevap ayıklayan kod, metindeki onlarca sayı arasından nihai cevabı tahmin etmek zorunda kalmaz.");
P("Şablonların iki sürümü vardır. **v1** pilot deneyde kullanılmıştır. **v2**, pilot sonuçlarına göre üç ek içerir: çözülemeyen sorularda modelin \\boxed{TANIMSIZ} yazması kuralı, kod yazdırma (PAL) şablonuna SymPy ile denklem çözmeyi gösteren üçüncü bir örnek ve hatalı kodu düzelttirmek için bir düzeltme şablonu. Her sonuç kaydında hangi sürümün kullanıldığı saklanır.");
H2("2.5 Çözüm Yöntemleri");
P("Projede literatürden alınan beş çözüm yöntemi karşılaştırılır. Hiçbiri model eğitmez; hepsi hazır bir modelin üzerine eklenen çalışma biçimleridir.");
TABLO(["Kod adı", "Yöntem", "Nasıl çalışır?", "Çağrı", "Pilot doğruluk*"], [
  ["zero_shot", "Doğrudan cevap", "Model yalnızca sayıyı yazar, ara işlem yapmaz. Diğer yöntemlerin etkisini ölçmek için temel çizgi.", "1", "%24–43"],
  ["cot", "Düşünce zinciri", "Model soruyu adım adım çözer, her adımı yazar (Wei vd. 2022; Kojima vd. 2022).", "1", "%88–89"],
  ["cot_sc", "Öz-tutarlılık", "CoT 3 kez 0,7 sıcaklıkla çalışır, çoğunluk oyu alınır; oy oranı güven göstergesidir (Wang vd. 2023).", "3", "%85–89"],
  ["pal", "Programla çözme", "Model Python kodu yazar, hesabı bilgisayar yapar (Gao vd. 2023).", "1–2", "%61–80"],
  ["pal_dogrulama", "Çözüm + doğrulama", "CoT ve PAL bağımsız çalışır; uzlaşma, yerine koyma ve güven skoru.", "2–3", "%81–89"],
], "Çözüm yöntemleri tablosu", [1.3, 1.4, 4.3, 0.7, 1.2]);
P("(*) Pilot deneyde üç modelin en düşüğü ile en yükseği; ayrıntılar Bölüm 12’dedir. PAL’ın çağrı sayısı “1–2” görünür, çünkü kod hata verirse model bir kez daha çağrılarak kod düzelttirilir (v2).");
P("Yöntemlerin arkasındaki mantık şudur: Dil modelleri dili iyi işler ama aritmetikte güvenilmezdir. CoT hesabı küçük adımlara bölerek hata olasılığını azaltır. Öz-tutarlılık, farklı çözüm yollarının aynı cevaba ulaşmasını doğruluk işareti sayar. PAL hesabı tamamen modelden alıp Python yorumlayıcısına verir: model yalnızca “ne hesaplanacağını” yazar. Bu yüzden PAL’da çarpma hatası olmaz; ama model soruyu yanlış anlarsa yanlış hesabı doğru şekilde yapar.");
H2("2.6 Doğrulama Kavramları");
P("Projenin merkezinde doğrulama katmanı vardır ve önemli bir ilke uygulanır: **doğrulama modelin kendisine sorularak yapılmaz.** Huang vd. (2024), dış bir geri bildirim olmadan modelin kendi hatasını güvenilir şekilde bulamadığını göstermiştir. Bu yüzden kontroller modelden bağımsızdır:");
MADDE([
  "**Uzlaşma:** Aynı soru iki farklı yolla (CoT ile sözel akıl yürütme, PAL ile kod) çözülür. İki bağımsız yol aynı sayıya ulaşıyorsa cevabın doğru olma olasılığı artar (u = 1), ulaşmıyorsa u = 0.",
  "**Yerine koyma testi:** Bulunan cevap soruya geri konur. “f(a) = 11 ise a kaçtır?” sorusunda a = 4 bulunduysa f(4) hesaplanır ve gerçekten 11 olup olmadığına bakılır (Weng vd. 2023’teki öz-doğrulama fikrinin modelden bağımsız hâli).",
  "**Güven skoru:** Bu kontrollerden kural tabanlı olarak “yüksek / orta / düşük” bir etiket ve 0–1 arası bir skor üretilir. Güven düşükse arayüz “Emin değilim” der.",
  "**Çözülemez soruları tanıma (v2):** Soru eksik, çelişkili ya da tanımsız bir şey soruyorsa (ör. f(x) verilip y(4) sorulması) doğru cevap bir sayı değil, “bu soru çözülemez” demektir.",
]);
P("**Kalibrasyon ve ECE:** İyi bir güven skoru “kalibre”dir: 0,8 güven verilen cevapların yaklaşık %80’i gerçekten doğru çıkar. **Beklenen kalibrasyon hatası (ECE)** bunu ölçer: skorlar 5 kutuya ayrılır, her kutuda ortalama güven ile gerçek doğruluk farkı alınır ve kutudaki örnek sayısıyla ağırlıklandırılarak toplanır. Örneğin sistem dört cevaba 1,0 güven verdi ve yalnızca ikisi doğruysa ECE = |1,0 − 0,5| = 0,5’tir; sistem aşırı özgüvenlidir.");
P("**Wilson güven aralığı:** 100 soruda ölçülen %70 doğruluk, gerçek doğruluğun tam %70 olduğu anlamına gelmez. %95 güven aralığı, gerçek değerin büyük olasılıkla bulunduğu aralığı verir; Wilson yöntemi küçük örneklemlerde klasik yaklaşımdan daha güvenilirdir. 100 sorudan 50’si doğruysa aralık yaklaşık %40–60’tır. **McNemar testi** ise iki modelin aynı sorulardaki sonuçlarını karşılaştırır; yalnızca birinin doğru bildiği sorulara bakarak farkın tesadüfle açıklanıp açıklanamayacağını söyler.");
H2("2.7 Sandbox ve AST");
P("PAL yönteminde model tarafından üretilen kod bizim bilgisayarımızda çalıştırılır ve bu kod **güvenilmezdir**: yanlışlıkla dosya silebilir, sonsuz döngüye girebilir. **Sandbox**, güvenilmeyen kodun zarar veremeyeceği kısıtlı bir ortamdır. İki katmanlı koruma kullanılır: (1) **AST denetimi** — Python kodu çalıştırmadan önce soyut sözdizimi ağacına (Abstract Syntax Tree) çevrilir; izin verilmeyen modüller (os, subprocess) ya da tehlikeli fonksiyonlar (open, eval, exec) görülürse kod hiç çalıştırılmaz. (2) **Ayrı süreç** — kod yeni bir Python sürecinde, 10 saniyelik zaman aşımıyla çalışır; sonsuz döngü yalnızca kendi sürecini kilitler.");
H2("2.8 SymPy");
P("**SymPy**, Python için sembolik matematik kütüphanesidir: x’i bir sembol olarak tutar, denklem çözer (solve), ifadeye değer koyar (subs) ve kesirleri tam hesaplar. Projede üç yerde kullanılır: üretilen soruların doğru cevaplarını hesaplamak, PAL kodunda modelin denklem çözmesine izin vermek ve yerine koyma testinde cevabı fonksiyona koymak.");

// ======================================================================
// 3. ÇALIŞMA MANTIĞI
// ======================================================================
H1("3. Sistemin Çalışma Mantığı");
P("Bir sorunun sistemdeki yolu şu adımlardan oluşur:");
SIRALI([
  "**Soru girişi:** Soru test setinden seçilir ya da kullanıcı tarafından web arayüzüne yazılır. Test setindeki sorular doğru cevabı, zorluk seviyesini ve (üretilmiş sorularda) yerine koyma bilgisini taşır.",
  "**Ön kontrol:** Kural tabanlı bir kontrol, soruda tanımlanmamış bir fonksiyon sorulup sorulmadığına bakar. Soru bariz biçimde çözülemezse model hiç çağrılmaz.",
  "**Yöntem ve prompt:** Seçilen yöntemin şablonuna soru yerleştirilir.",
  "**Model çağrısı:** model_client modülü prompt’u Ollama’ya gönderir; cevabı, süreyi ve token sayılarını alır. Hata olursa program çökmez; hata bir alan olarak döner.",
  "**Cevap ayıklama:** Metin cevabından sayı ya da “TANIMSIZ” çıkarılır (CoT/zero-shot) veya modelin yazdığı kod sandbox’ta çalıştırılır (PAL).",
  "**Doğrulama:** pal_dogrulama yönteminde CoT ve PAL cevapları karşılaştırılır, yerine koyma testi yapılır ve güven etiketi üretilir.",
  "**Gösterim veya kayıt:** Web arayüzü sonucu, çözüm adımlarını ve ara değerleri gösterir; deney betiği ise sonucu tek satırlık bir JSON kaydı olarak diske yazar.",
  "**Analiz:** Analiz betiği kayıtlardan doğruluk tabloları, zorluk karşılaştırmaları, güven ölçüleri, grafikler ve bir Excel dosyası üretir.",
]);
KOD_BLOGU(String.raw`
  Test seti (data/*.jsonl)                     Kullanıcının yazdığı soru
           |                                            |
           v                                            v
   eval/calistir.py  (deney)              web arayüzü: web/ + api/sunucu.py
           +----------------------+---------------------+
                                  v
            YONTEMLER[yontem](model, soru, ornek)        (cozucu/solvers)
                                  |
                 on_kontrol.kontrol_et(soru) --- çözülemez ise ---> "TANIMSIZ" (model çağrılmaz)
                                  |
          +-----------------------+-----------------------+
          v                                               v
   solvers/cot.py                                  solvers/pal.py
   model_client.uret() -> cevap.cevabi_ayikla()    model_client.uret() -> kod_calistir (AST + alt süreç)
          |  cot_cevap / tanımsız                        |  pal_cevap / tanımsız / ara değerler
          +-----------------------+-----------------------+
                                  v
      uzlasma + yerine_koyma + final_sec (CoT öncelikli) + guven -> ("yuksek", 1.0)
                                  |
          +-----------------------+-----------------------+
          v                                               v
   results/v2/*.jsonl (her sorudan sonra)        arayüzde cevap kartı, adımlar,
          |                                      ara değerler, "sade dille açıkla"
          v
   eval/analiz.py -> tablolar, grafikler, karsilastirma.xlsx
`);
P("Tasarımın üç özelliği vardır. **Katmanlıdır:** arayüz ve deney betiği yöntemlerin iç yapısını bilmez, yalnızca coz() fonksiyonunu çağırır; yöntemler Ollama’nın HTTP ayrıntılarını bilmez, yalnızca uret() fonksiyonunu çağırır. **Hata toleranslıdır:** bir katmandaki hata (zaman aşımı, Ollama kapalı, hatalı kod) bir sonraki katmana bir sözlük alanı olarak iletilir ve kayda geçer. **Tekrarlanabilirdir:** test setleri sabit tohumla üretilir, sıcaklık 0’dır ve her kaydın yanında o çalıştırmanın ayarları saklanır.");

// ======================================================================
// 4. BİLEŞENLER
// ======================================================================
H1("4. Kullanılan Bileşenler");
TABLO(["Dosya", "Satır", "Görevi"], [
  ["cozucu/ayarlar.py", "32", "Tüm sabitler: Ollama adresi, modeller, sıcaklık, zaman aşımları, tohum, yollar"],
  ["cozucu/model_client.py", "79", "Ollama ile HTTP iletişimi: model listesi ve cevap üretme"],
  ["cozucu/cevap.py", "136", "Cevap ayıklama, TANIMSIZ tespiti, Türkçe/İngilizce sayı biçimleri, toleranslı eşitlik"],
  ["cozucu/veri.py", "108", "Veri setlerini okuma; sütun adlarını otomatik bulma"],
  ["cozucu/on_kontrol.py", "50", "Kural tabanlı ön kontrol: tanımlanmamış fonksiyon soruluyor mu?"],
  ["cozucu/aciklama.py", "82", "Çözümü adımlara bölme ve “sade dille açıkla”"],
  ["cozucu/solvers/ (6 dosya)", "331", "Beş yöntem ve prompt şablonları; YONTEMLER sözlüğü"],
  ["cozucu/verifiers/ (4 dosya)", "261", "Sandbox, uzlaşma, yerine koyma, güven skoru"],
  ["data/uret_sorular*.py, zorluk.py", "488", "Soru üreticiler (pilot, v2) ve zorluk kuralı"],
  ["data/*_olustur.py, tuzak_sorular.py", "249", "Pilot (100), v2 (300) ve tuzak (40) setlerini oluşturma"],
  ["eval/calistir.py", "207", "Deney betiği: model × yöntem × soru, kaldığı yerden devam"],
  ["eval/analiz.py", "654", "Tablolar, Wilson aralığı, ECE, McNemar, zorluk analizi, grafikler"],
  ["eval/excel_rapor.py", "350", "Excel karşılaştırma dosyası (soru bazında ✓/✗, zorluğa göre)"],
  ["api/sunucu.py", "241", "Web arayüzü için FastAPI sunucusu"],
  ["web/ (3 dosya)", "625", "Web arayüzü: HTML, CSS, JavaScript"],
  ["app/streamlit_app.py", "345", "İlk arayüz (Streamlit), hâlâ çalışır"],
  ["tests/ (19 dosya)", "—", "298 otomatik test (+2 gerçek Ollama testi)"],
], "Proje dosyaları ve görevleri tablosu", [3.4, 0.8, 5]);

H2("4.1 Ayarlar: cozucu/ayarlar.py");
P("Bu dosyada fonksiyon yoktur; yalnızca sabitler bulunur (“sabitler tek yerde” ilkesi). Örneğin Ollama başka bir bilgisayarda çalıştırılacaksa yalnızca OLLAMA_URL değişir.");
TABLO(["Parametre", "Değer", "Anlamı ve neden bu değer"], [
  ["OLLAMA_URL", "http://localhost:11434", "Ollama sunucusunun adresi ve portu."],
  ["ISTEK_ZAMAN_ASIMI", "300 sn", "Tek model çağrısı için en uzun bekleme; model ilk yüklenirken bir dakikayı aşabilir."],
  ["VARSAYILAN_MODEL", "qwen3.5:4b", "Arayüzde ilk seçili model."],
  ["PILOT_MODELLERI", "qwen3.5:4b, qwen3.5:9b, gemma4:e4b", "--model hepsi denildiğinde kurulu olanlar çalışır."],
  ["DUSUNME", "False", "Düşünme modu; deney betiği --dusunme ile açar."],
  ["SICAKLIK / COT_SC_SICAKLIK", "0.0 / 0.7", "Deterministik cevap; öz-tutarlılıkta çeşitlilik."],
  ["COT_SC_M", "3", "Öz-tutarlılıkta örnek sayısı."],
  ["KOD_ZAMAN_ASIMI", "10 sn", "PAL kodunun en uzun çalışma süresi."],
  ["PAL_DUZELTME", "True", "PAL kodu hata verirse hata mesajıyla bir kez düzelttirme (v2)."],
  ["COT_TABAN_GUVEN", "0.85", "PAL hata verip yalnızca CoT cevabı kaldığında güven skoru (v2; pilotta CoT %88–89 doğruydu)."],
  ["ON_KONTROL", "True", "Kural tabanlı ön kontrol; --on-kontrol-kapali ile kapatılır."],
  ["GORELI_TOLERANS", "1e-4", "İki sayının eşit sayılması için göreli fark."],
  ["TOHUM", "42", "Soru seçimi, üretim ve öz-tutarlılık için rastgelelik başlangıcı."],
], "ayarlar.py parametreleri tablosu", [2.3, 2.4, 5]);

H2("4.2 Model İstemcisi: cozucu/model_client.py");
P("Bu modül projede Ollama ile konuşan **tek** yerdir. **modelleri_listele()** /api/tags’ten kurulu modelleri alır; metni vektöre çeviren gömme (embedding) modellerini çıkarır, çünkü bunlar sohbet edemez. Ollama kapalıysa hata fırlatmaz, boş liste döndürür. **uret()** tek bir model çağrısı yapar. Gönderilen istek gövdesi:");
KOD_BLOGU(String.raw`
{
  "model": "qwen3.5:4b",
  "messages": [{"role": "user", "content": "Sen bir matematik öğretmenisin. ... Soru: ..."}],
  "stream": false,
  "think": false,
  "options": {"temperature": 0.0, "seed": 42}
}
`);
MADDE([
  "**messages:** Her soru bağımsız olduğu için tek bir kullanıcı mesajı gönderilir; önceki sorular sonrakini etkilemez.",
  "**stream: false:** Cevap tamamlandığında tek seferde gelir.",
  "**think:** Düşünme modu. Bu alanı tanımayan bir model 400 hatası verirse istek alan çıkarılarak tekrar gönderilir.",
  "**options:** Sıcaklık ve tohum. Değerler çağrı anında ayarlar modülünden okunur; arayüzdeki sıcaklık kaydırıcısı ve --dusunme seçeneği bu sayede çözücülerin koduna dokunmadan çalışır.",
]);
P("Fonksiyon her durumda aynı biçimde bir sözlük döndürür: metin, üretilen token, girdi token, süre ve hata. **Neden istisna fırlatmıyor?** Gece boyunca binlerce soru çözen bir deneyde tek bir zaman aşımı bütün deneyi durdurmamalıdır; hata kayda geçer ve deney devam eder.");

H2("4.3 Cevap Ayıklama: cozucu/cevap.py");
P("**cevabi_ayikla()** nihai cevabı üç aşamalı bir öncelikle arar: (1) son **\\boxed{...}** içeriği, (2) son **“Cevap: ...”** satırı, (3) metindeki son sayı. Ayıklamadan önce **<think>...</think>** blokları silinir. **tanimsiz_mi()** (v2) nihai cevap yerinde (son \\boxed ya da son “Cevap:” satırı) “TANIMSIZ” yazıp yazmadığına bakar; açıklama içinde geçen “tanımsız” kelimesi sayılmaz. Nihai cevap TANIMSIZ ise cevabi_ayikla() hiçbir sayı döndürmez; aksi hâlde açıklamadaki bir sayı yanlışlıkla cevap sanılırdı.");
TABLO(["Girdi", "Sonuç", "Uygulanan kural"], [
  ["3,5", "3.5", "Tek virgül, ardından 3 hane değil → ondalık virgül (Türkçe)"],
  ["1,000 / 12,500,000", "1000 / 12500000", "Virgüller 3’lü grupları ayırıyor → binlik (İngilizce)"],
  ["1.000 / 1.450.000", "1000 / 1450000", "Tek nokta + tam 3 hane ya da çok nokta → binlik (Türkçe)"],
  ["2.25 / 0.125", "2.25 / 0.125", "Diğer tek nokta durumları ondalık"],
  ["1.234,5 / 1,234.5", "1234.5", "İkisi birden varsa sondaki ayırıcı ondalıktır"],
  ["7/2 ve \\frac{7}{2}", "3.5", "Kesir bölünerek hesaplanır"],
  ["%40, $18, 18 TL", "40, 18", "Yüzde ve para birimi işaretleri atılır"],
  ["\\boxed{TANIMSIZ}", "sayı yok, tanımsız = evet", "Soru çözülemez (v2)"],
], "Cevap ayıklama kuralları tablosu", [2.5, 2.2, 5]);
P("**esit_mi()** iki sayıyı == ile değil göreli toleransla karşılaştırır (fark büyük sayının 10.000’de birinden küçükse eşit), çünkü bilgisayarda 0.1 + 0.2 tam 0.3 etmez. Bu fonksiyon doğruluk hesabında, uzlaşmada ve oylamada ortak kullanılır; “eşitlik” her yerde aynı anlama gelir.");

H2("4.4 Veri Okuma ve Test Setleri");
P("**cozucu/veri.py** farklı veri setlerinin farklı sütun adlarını (question, Problem, instruction…) bir aday listesinden otomatik bulur ve her soruyu ortak bir sözlüğe çevirir: id, kaynak, tur, soru, dogru_cevap, yazim, dogrulama ve v2’de alt_tur, derece, adim, zorluk. **jsonl_oku()** bozuk (yarım yazılmış) satırları atlar; deney sırasında bilgisayar kapanırsa son satır yarım kalabilir.");
TABLO(["Set", "Dosya", "İçerik", "Kullanım"], [
  ["Pilot", "data/pilot_test.jsonl", "50 sözel + 30 fonksiyon + 20 denklem (1. ve 2. derece)", "Pilot deney (Bölüm 12)"],
  ["v2", "data/test_v2.jsonl", "150 sözel + 150 üretilmiş; 5 zorluk × (30 + 30); her seviyede yarısı gayriresmî", "Zorluk deneyi (Bölüm 13)"],
  ["Tuzak", "data/tuzak_sorular.jsonl", "40 çözülemez soru, 4 tür × 10", "Hatalı soru tanıma (Bölüm 13)"],
], "Test setleri tablosu", [1, 2.4, 4.2, 2.2]);
P("Üretilmiş soruların doğru cevapları elle yazılmaz, **SymPy ile hesaplanır**. Denklem sorularında tek çözüm olması garanti edilir: 2. derecede yalnızca tam olarak bir pozitif kökü olan denklemler kabul edilip “a’nın pozitif değeri” sorulur; 3. derecede türevi her yerde pozitif (dolayısıyla tek gerçek köklü) polinomlar seçilir. Sözel sorular gsm8k_tr_v02 setinden sabit tohumla seçilir; cevabı düz tam sayı olmayan sorular (ör. “276.000” gibi binlik/ondalık belirsizliği taşıyanlar) havuzdan çıkarılır. Tüm setler deterministiktir: aynı komut her zaman byte byte aynı dosyayı üretir.");

H2("4.5 Çözücüler: cozucu/solvers/");
P("Beş yöntemin her biri aynı imzaya sahip bir coz() fonksiyonu sağlar ve YONTEMLER sözlüğü yöntem adlarını bu fonksiyonlara eşler. Arayüz ve deney betiği yöntemleri bu sözlükten seçer; yeni bir yöntem bir dosya ve sözlüğe bir satır demektir.");
KOD_BLOGU(String.raw`
def coz(model: str, soru: str, ornek: dict | None = None) -> dict:
    # Dönüş en az: tahmin, tanimsiz, ham_cikti, sure_sn, token, girdi_token, hata
    # Yönteme göre: kod, kod_hatasi, ara_degerler, cot_cevap, pal_cevap,
    #               oy_dagilimi, uzlasma, yerine_koyma, guven, guven_skoru
`);
P("Sözlükteki her fonksiyon bir **ön kontrol** sarmalayıcısından geçer: ayarlar.ON_KONTROL açıksa soru önce on_kontrol.kontrol_et() ile denetlenir ve bariz biçimde çözülemezse model çağrılmadan “tanımsız” sonucu döner.");
MADDE([
  "**zero_shot / cot:** Şablonu doldurur, modeli bir kez çağırır, cevabı ve TANIMSIZ durumunu ayıklar.",
  "**cot_sc:** CoT’yi 3 kez 0,7 sıcaklık ve farklı tohumlarla çalıştırır; cevaplar esit_mi() ile gruplanır, çoğunluk seçilir. “TANIMSIZ” diyen örnekler de bir oy grubudur. Oy oranı güven etiketine çevrilir: 3/3 yüksek, 2/3 orta, daha azı düşük.",
  "**pal:** Model kod yazar, kod sandbox’ta çalışır. Kod hata verirse (v2) hata mesajı ve önceki kod modele geri verilip kod bir kez düzelttirilir. Bu, yorumlayıcıdan gelen **dış geri bildirime** dayalı bir düzeltmedir; modelin kendi cevabını “gözden geçirmesi” değildir.",
]);

H2("4.6 Doğrulama Katmanı: cozucu/verifiers/");
H3("kod_calistir.py: sandbox");
SIRALI([
  "**Kodu ayıklama:** Model cevabındaki ```python bloğu bulunur; birden fazla varsa en uzunu alınır.",
  "**AST denetimi:** Kod ağaca çevrilir ve her düğüm aşağıdaki kurallarla kontrol edilir.",
  "**Ayrı süreçte çalıştırma:** Kod, python -I ile başlatılan yeni bir sürece standart girdiden gönderilir; geçici boş bir klasörde çalışır ve 10 saniyede bitmezse sonlandırılır.",
  "**Sonucu okuma:** Alt süreçteki sarmalayıcı, cevap değişkenini sayıya çevirip özel bir işaretle başlayan tek bir JSON satırı yazar. Bu satırda (v2) kodun hesapladığı sayısal ara değişkenler de bulunur; cevap = \"TANIMSIZ\" atanmışsa bu bir hata değil, “soru çözülemez” sinyali olarak döner.",
]);
TABLO(["Kural", "Reddedilen örnek", "Neden"], [
  ["Yalnızca math, fractions, sympy import edilebilir", "import os, import subprocess", "Dosya sistemi, süreç ve ağ erişimini engeller"],
  ["Tehlikeli yerleşik fonksiyonlar yasak", "open(), eval(), exec(), __import__()", "Dosya erişimini ve denetimi atlatan dinamik kodu engeller"],
  ["Dunder (__xxx__) erişimi yasak", "().__class__.__bases__", "Python’un iç yapısı üzerinden yasaklı modüllere ulaşmayı engeller"],
  ["Metni koda çeviren SymPy fonksiyonları yasak", "sympy.sympify('...'), parse_expr", "İçeride eval kullanırlar; metne gizlenmiş kod AST’den kaçabilir"],
], "PAL kodu AST denetim kuralları tablosu", [3, 3.2, 3.6]);
P("**python -I** Python’u yalıtılmış modda başlatır: ortam değişkenlerini ve bulunduğu klasördeki dosyaları içe aktarma yoluna eklemez; geçici klasöre konmuş sahte bir “math.py” gerçek modülün yerine geçemez. Bu yaklaşım işletim sistemi düzeyinde bir yalıtım değildir; buradaki tehdit kötü niyetli bir saldırgan değil, hata yapan bir dil modeli olduğu için yeterlidir.");
H3("uzlasma.py ve yerine_koyma.py");
P("uzlasiyor_mu() iki cevabı esit_mi() ile karşılaştırır. kontrol(tahmin, dogrulama) üç değerden birini döndürür: True (test geçti), False (kaldı), None (yapılmadı/yapılamadı). İki test tipi vardır: **kok** (denklem: |f(â) − hedef| < 10⁻⁶; pozitif kök isteniyorsa negatif cevap kalır) ve **deger** (fonksiyon değeri: ifade SymPy ile hesaplanıp karşılaştırılır). Serbest yazılan sorularda dogrulama bilgisi olmadığı için bu test yapılmaz.");
H3("guven.py");
TABLO(["Koşul", "Etiket", "Sayısal skor"], [
  ["Yerine koyma yapıldı ve KALDI", "düşük", "0,6·u"],
  ["CoT = PAL ve (yerine koyma geçti VEYA soruda doğrulama bilgisi yok)", "yüksek", "1,0"],
  ["CoT = PAL ama beklenen yerine koyma yapılamadı", "orta", "1,0"],
  ["PAL hata verdi, CoT cevabı var", "orta", "0,85 (v1’de 0)"],
  ["CoT ≠ PAL (diğer durumlar)", "düşük", "0 veya 0,4"],
], "Güven etiketi kuralları tablosu", [5.5, 1.2, 2]);
P("Sayısal skor skor = 0,6·u + 0,4·(yerine koyma geçti) formülüyle hesaplanır; yerine koyma yoksa skor = u’dur. **v2 değişikliği:** PAL hata verdiğinde uzlaşma ölçülemez; v1 bunu u = 0 sayıyordu. Pilot deneyde bu “orta” grubun cevapları %95–100 doğru çıktığı hâlde skoru 0 olduğu için kalibrasyon hatası şişiyordu (Bölüm 12.3). v2’de bu durumda u yerine CoT’nin pilot deneyde ölçülen taban güveni (0,85) kullanılır.");

H2("4.7 PAL + Doğrulama: cozucu/solvers/pal_dogrulama.py");
P("Bu yöntem diğer bileşenleri birleştirir: cot.coz() ve pal.coz() çağrılır, ardından doğrulama işletilir. Final cevap final_sec() ile seçilir:");
SIRALI([
  "CoT ve PAL uzlaşıyorsa ortak cevap.",
  "Uzlaşmıyorsa ve soruda doğrulama bilgisi varsa, yerine koyma testini geçen ilk cevap (önce CoT, sonra PAL).",
  "Hiçbiri geçmiyorsa **CoT cevabı**; CoT cevap vermediyse PAL cevabı.",
]);
P("**v2 değişikliği ve gerekçesi:** CLAUDE.md’deki ilk kural anlaşmazlıkta PAL’ı seçiyordu; mantığı “PAL’da aritmetik hata olmaz”dı. Pilot verisi bunun tersini gösterdi: qwen3.5:4b’nin sözel sorularındaki 22 anlaşmazlığın 14’ünde CoT, yalnızca 1’inde PAL haklıydı. PAL’ın hataları aritmetik değil, soruyu yanlış modelleme ve kod hatalarıydı. Kayıtlar üzerinden yapılan hesaba göre CoT önceliği qwen3.5:4b’nin doğruluğunu yaklaşık %81’den %88’e çıkarır. Kural bu yüzden değiştirildi.");
P("Çözülemez sorular için: iki yöntem de TANIMSIZ derse bu bir uzlaşmadır (yüksek güven); yalnızca biri derse anlaşmazlıktır ve CoT önceliği burada da geçerlidir. **Çapraz doğrulama:** model “modelA|modelB” biçiminde verilirse CoT modelA’da, PAL modelB’de çalışır. Aynı modelin iki yolu aynı yanlışa düşebildiği için farklı bir model ikinci görüş sağlar.");

H2("4.8 Ön Kontrol ve Çözüm Açıklaması");
P("**cozucu/on_kontrol.py** soruda tanımlanan fonksiyonları (f(x) = …, fx = …, “f(x) fonksiyonu … olarak tanımlanıyor”) ve sorulan fonksiyonları (y(4), g(2), “g(x) = ?”) düzenli ifadelerle bulur. Sorulan bir fonksiyon tanımlanmamışsa model çağrılmadan şu cevap verilir: “Soruda y(x) tanımlanmamış; yalnızca f(x) verilmiş. f(x) mi demek istediniz?” Kural kesin sonuçludur; 100 pilot ve 300 v2 sorusunda hiç yanlış alarm vermez, 10 tanımsız fonksiyon tuzağının hepsini yakalar. Eksik bilgi, çelişki ya da gerçek kökü olmayan denklem gibi daha geniş türler prompt’taki TANIMSIZ kuralıyla modele bırakılır.");
P("**cozucu/aciklama.py** çözümün nasıl yapıldığını kullanıcıya üç katmanda gösterir: (1) **adimlara_bol()** modelin adım adım çözümünü “Adım 1”, “1.” gibi işaretlerden numaralı adımlara ayırır; (2) PAL kodunun sandbox’ta **gerçekten hesapladığı ara değerler** (ör. kare = 16) gösterilir — bunlar modelin anlatımı değil, bilgisayarın hesabıdır; (3) isteğe bağlı **aciklama_uret()** ek bir model çağrısıyla çözümü öğrenci diliyle anlatır. Model yanlış bir çözümü de ikna edici anlatabileceği için arayüz düşük güvenli cevaplarda açıklamanın yanına uyarı koyar.");

H2("4.9 Deney Betiği: eval/calistir.py");
TABLO(["Parametre", "Örnek", "Anlamı"], [
  ["--model", "qwen3.5:4b | a,b | hepsi | tum | \"a|b\"", "Tek model, liste, kurulu pilot modelleri, tüm modeller ya da çapraz doğrulama çifti"],
  ["--yontem", "cot | cot,pal | hepsi", "Çalıştırılacak yöntemler"],
  ["--veri", "data/test_v2.jsonl", "Test seti veya ham veri klasörü"],
  ["--n / --karistir", "--n 20 --karistir", "İlk N soru; karıştırılırsa her zorluktan soru içerir"],
  ["--cikti", "results/v2", "Sonuç klasörü"],
  ["--dusunme", "—", "Düşünme modu; kayıtlarda model adı “+dusunme” ekiyle ayrı tutulur"],
  ["--on-kontrol-kapali", "—", "Ön kontrolü kapatır (modelin kendi tanıma başarısı için)"],
], "Deney betiği parametreleri tablosu", [1.8, 3.2, 5]);
MADDE([
  "**Her sorudan sonra yazma:** Her sonuç bir JSON satırı olarak eklenir; flush() Python tamponunu, os.fsync() işletim sisteminin disk önbelleğini boşaltır. Elektrik kesilse bile en fazla o anki soru kaybolur.",
  "**Kaldığı yerden devam:** Başlangıçta klasördeki tüm kayıtlar okunur; kayıtlı (id, model, yöntem) üçlüleri atlanır. Yarım kalmış son satır önce kapatılır, yoksa yeni kayıt ona yapışır (bu hata geliştirme sırasında bir test tarafından yakalanmıştır).",
  "**Geçici hatalar:** Bağlantı hatası, zaman aşımı, istek limiti (HTTP 429) ve sunucu hataları (5xx) kayda geçer ama tamamlanmış sayılmaz; komut tekrar çalıştırılınca bu sorular yeniden denenir. Art arda 3 geçici hatada betik durur ve ne yapılacağını söyler.",
  "**Tuzak soruları:** Beklenen cevabı “tanımsız” olan sorularda doğru sayılmanın koşulu, yöntemin soruyu çözülemez bulmasıdır.",
]);

H2("4.10 Analiz ve Excel: eval/analiz.py, eval/excel_rapor.py");
P("Analiz betiği bir klasördeki tüm kayıtları tek tabloda birleştirir (aynı soru-model-yöntem için son kayıt geçerlidir). Tuzak sorular doğruluk tablolarına karışmaz, ayrı raporlanır. Pilot kayıtlarında zorluk alanı yoktur; v2 için tanımlanan aynı kural pilot sorulara geriye dönük uygulanır, böylece pilot sonuçları da zorluğa göre incelenebilir.");
TABLO(["Çıktı", "İçerik"], [
  ["ozet.csv", "Model × yöntem: doğruluk, %95 Wilson aralığı, süre, token, PAL kod hata oranı"],
  ["kirilim_tur / yazim / zorluk / alt_tur.csv", "Soru türüne, yazım biçimine, zorluğa ve tipe göre doğruluk"],
  ["model_ozeti.csv", "Model × yöntem × zorluk: soru sayısı, doğru, doğruluk, toplam ve ortalama süre"],
  ["soru_matrisi.csv", "Her soru × her model/yöntem: doğru (1/0), cevap, süre"],
  ["mcnemar.csv", "Model çiftleri arası anlamlılık testi (yöntem ve zorluk bazında)"],
  ["guven_gruplari.csv, ece.csv", "Güven etiketine göre doğruluk; kalibrasyon hatası"],
  ["tanimsiz_tespiti.csv", "Tuzak yakalama oranı (türe göre) ve normal sorularda yanlış alarm oranı"],
  ["supheli_etiketler.csv", "Modellerin çoğunluğunun etiketle çeliştiği sorular (veri kalitesi)"],
  ["11 grafik (PNG)", "Zorluk eğrisi, doğruluk, tip/tür/yazım kırılımları, güven, kalibrasyon, soru haritası, süre, token"],
  ["karsilastirma.xlsx", "Excel: Açıklama, Özet, Zorluk, Soru Matrisi (✓/✗), Kayıtlar, Şüpheli Etiketler"],
], "Analiz çıktıları tablosu", [3.4, 6]);
P("**Excel dosyası:** Özet ve Zorluk sayfalarındaki sayılar Kayıtlar sayfasından COUNTIFS/SUMIFS formülleriyle hesaplanır; Kayıtlar filtrelenirse sonuçlar Excel’de kendiliğinden güncellenir. Soru Matrisi sayfasında her satır bir soru, her sütun bir model/yöntemdir; hücrede 1 (✓) ya da 0 (✗) bulunur ve sayı olarak kaldığı için formüllerde kullanılabilir. Sorular zorluğa göre gruplanmıştır: gri grup satırı o gruptaki her model/yöntemin doğruluğunu gösterir ve soldaki [−]/[+] düğmeleriyle grup kapatılıp açılabilir. Formüllerin doğru sütunlara baktığı, bir testte formüller ayrıştırılıp pandas ile yeniden hesaplanarak doğrulanır.");

H2("4.11 Arayüz: web/ ve api/sunucu.py");
P("İlk arayüz Streamlit ile yapılmıştı; görünümü sınırlı olduğu için HTML/CSS/JavaScript ile yeni bir web arayüzü yazıldı. Yapı iki parçalıdır: **api/sunucu.py** (FastAPI) çözme mantığını HTTP üzerinden açan ince bir katmandır ve yalnızca bu bilgisayardan (127.0.0.1) erişilebilir; **web/** klasöründeki index.html, style.css ve app.js tarayıcıda çalışan ön yüzdür. Çözme mantığının tamamı yine cozucu/ paketindedir; bu, katmanlı tasarımın doğrudan bir faydasıdır.");
TABLO(["Uç nokta", "Görevi"], [
  ["GET /api/modeller, /api/yontemler", "Model ve yöntem listeleri"],
  ["POST /api/coz", "Soruyu çözer; cevaba numaralı adımları ekler; test sorusuysa doğru cevapla karşılaştırır"],
  ["POST /api/acikla", "Çözümü sade dille açıklar (ek model çağrısı)"],
  ["GET /api/test-sorusu", "v2, pilot veya tuzak setinden zorluğa göre rastgele soru"],
  ["GET /api/sonuclar, /api/grafik, /api/excel", "Sonuç tabloları, grafik PNG’leri, Excel dosyası"],
], "Web sunucusu uç noktaları tablosu", [3.6, 6]);
P("Arayüzün üç sekmesi vardır. **Soru Çöz:** cevap, doğru/yanlış (test sorusunda), güven etiketi, CoT/PAL/uzlaşma/yerine koyma göstergeleri, numaralı çözüm adımları (matematik ifadeleri KaTeX ile düzgün gösterilir), ara değerler, çalıştırılan kod ve “Sade dille açıkla” düğmesi. **Karşılaştır:** aynı soruyu iki model/yöntemle yan yana çözer. **Sonuçlar:** zorluk tablosu, 11 grafik, soru gezgini (✓/✗) ve Excel indirme. Sonuç klasörü parametresi results/ dışına çıkamayacak şekilde sınırlandırılmıştır.");

// ======================================================================
// 5. İLİŞKİLER
// ======================================================================
H1("5. Bileşenlerin Birbirleriyle İlişkisi");
P("Sistem dört katmandan oluşur ve her katman yalnızca altındaki katmanı kullanır:");
KOD_BLOGU(String.raw`
 Katman 4  Kullanıcıya dönük   web/ + api/sunucu.py   app/streamlit_app.py   eval/calistir.py   eval/analiz.py
                                        |                     |                  |             ^   + excel_rapor.py
                                        +---------------------+------------------+             |
                                                              v                          results/*.jsonl
 Katman 3  Yöntemler           solvers/__init__.py: YONTEMLER  (her biri on_kontrol sarmalayıcısıyla)
                               zero_shot  cot  cot_sc  pal  pal_dogrulama        aciklama.py
 Katman 2  Doğrulama           verifiers/: kod_calistir  uzlasma  yerine_koyma  guven     on_kontrol.py
 Katman 1  Temel               model_client (Ollama)   cevap (ayıklama, esit_mi, tanimsiz_mi)   veri   ayarlar
`);
P("Katmanlar arasındaki iletişim üç veri sözleşmesiyle yapılır: **örnek sözlüğü** (veri setinden çözücülere: id, soru, dogru_cevap, zorluk, dogrulama…), **sonuç sözlüğü** (çözücülerden arayüze ve deney betiğine: tahmin, tanimsiz, sure_sn, token, guven…) ve **kayıt** (deney betiğinden analize: ikisinin birleşimi + model, yöntem, dogru_mu, ayarlar). Analiz yalnızca kayıtları okur; modele hiç dokunmaz ve deneyden bağımsız olarak defalarca çalıştırılabilir.");
P("Pratik sonuç: bir bileşen çalışmazsa etkisi sınırlı kalır. Ollama kapalıysa model_client hata alanı döndürür; çözücüler bunu iletir; deney betiği kayda geçirip 3 ardışık hatada durur; arayüz bir hata kutusu gösterir. Sandbox kodu reddederse PAL kod hatası döndürür; PAL düzeltmeyi bir kez dener; yine başaramazsa pal_dogrulama CoT cevabıyla orta güvenle devam eder.");

// ======================================================================
// 6–7. KURULUM VE KULLANIM
// ======================================================================
H1("6. Kurulum ve Yapılandırma");
KOD_BLOGU(String.raw`
cd llm_soru
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
ollama pull qwen3.5:4b
ollama pull qwen3.5:9b
ollama pull gemma4:e4b
python indir.py gsm8k_tr_v02
`);
P("**python -m venv .venv** projeye özel bir sanal ortam oluşturur; bu projenin kütüphaneleri diğer projelerinkiyle karışmaz. **pip install -r requirements.txt** gerekli kütüphaneleri kurar: requests, pandas, pyarrow, streamlit, sympy, matplotlib, tqdm, pytest, huggingface_hub; web arayüzü için fastapi ve uvicorn; Excel için openpyxl; testler için httpx. **ollama pull** modelleri indirir (her biri birkaç GB, bir kez). **python indir.py gsm8k_tr_v02** sözel soruların kaynağı olan veri setini veri_setleri/ altına indirir; bu klasör git deposuna konmaz. Hazır test setleri depoda bulunduğundan deneyler ve testler bu adım olmadan da çalışır.");
H1("7. Adım Adım Uygulama");
H2("7.1 Testler");
KOD_BLOGU(String.raw`
pytest
pytest -m ollama
`);
P("İlk komut gerçek model gerektirmeyen 298 testi yaklaşık bir dakikada çalıştırır; testler Ollama’yı taklit eden sahte bir sunucu kullanır. İkinci komut gerçek Ollama ile iki duman testi çalıştırır.");
H2("7.2 Web arayüzü");
KOD_BLOGU(String.raw`
python -m api.sunucu
`);
P("Komut yerel bir web sunucusu başlatır; tarayıcıda http://127.0.0.1:8000 açılır. Soldan model ve yöntem seçilir, soru yazılıp “Çöz”e basılır. Bir modelin ilk sorusu, model ekran kartına yüklenirken 30–90 saniye sürebilir; sonrakiler çok daha hızlıdır. Sunucu terminalde Ctrl+C ile durdurulur.");
H2("7.3 Deneyler ve analiz");
KOD_BLOGU(String.raw`
python -m eval.calistir --model gemma4:e4b,qwen3.5:4b,qwen3.5:9b --yontem zero_shot,cot,pal_dogrulama --veri data/test_v2.jsonl --cikti results/v2
python -m eval.calistir --model gemma4:e4b,qwen3.5:4b,qwen3.5:9b --yontem zero_shot,cot,pal_dogrulama --veri data/tuzak_sorular.jsonl --cikti results/v2
python -m eval.analiz --sonuclar results/v2
`);
P("İlk komut v2 setini 3 model × 3 yöntemle çözer (yaklaşık bir gece; yarıda kesilirse aynı komutla devam eder). İkinci komut 40 tuzak soruyu aynı klasöre ekler. Üçüncü komut tabloları, grafikleri ve results/v2/analiz/karsilastirma.xlsx dosyasını üretir. Analiz deney sürerken de çalıştırılabilir; o ana kadarki sonuçları gösterir.");

// ======================================================================
// 8. ARKA PLAN
// ======================================================================
H1("8. Arka Plandaki Mantık: Bir Sorunun Yolculuğu");
P("Bu bölümdeki çıktılar, qwen3.5:4b modeliyle web arayüzünde yapılan gerçek bir çalıştırmadan alınmıştır. Kullanıcı **fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?** yazar, yöntem olarak “Çözüm + doğrulama”yı (pal_dogrulama) seçer ve Çöz’e basar.");
SIRALI([
  "**Tarayıcı** /api/coz adresine {model, yontem, soru} gönderir; sunucu YONTEMLER[\"pal_dogrulama\"] fonksiyonunu çağırır.",
  "**Ön kontrol:** Soruda yalnızca f tanımlı ve yalnızca f soruluyor; kontrol geçer, model çağrılır.",
  "**CoT:** Şablon doldurulup Ollama’ya gönderilir. Model adım adım f(4) = 4² + 3·4 + 5 = 16 + 12 + 5 = 33 bulur ve \\boxed{33} yazar; cot_cevap = 33.",
  "**PAL:** İkinci istek gönderilir; model aşağıdaki kodu yazar.",
]);
KOD_BLOGU(String.raw`
import sympy
x = sympy.Symbol("x")
f = x**2 + 3*x + 5
cevap = f.subs(x, 4)
`);
SIRALI([
  "**Sandbox:** AST denetimi geçer (yalnızca sympy). Kod geçici bir klasörde python -I ile çalışır; cevap 33.0 olarak döner; pal_cevap = 33.",
  "**Doğrulama:** uzlasiyor_mu(33, 33) doğru; final_sec ortak cevabı seçer. Serbest soruda doğrulama bilgisi olmadığı için yerine koyma yapılmaz.",
  "**Güven:** Uzlaşma var ve yerine koyma beklenmiyor → yüksek güven, skor 1,0.",
  "**Gösterim:** Sunucu çözümü adımlara böler ve döndürür. Arayüz cevabı (33), yüksek güven rozetini, yaklaşık 21 saniyelik süreyi, 321 üretilen ve 632 girdi token’ını, CoT = PAL = 33 ve uzlaşma ✓ göstergelerini, numaralı adımları ve kodu çizer.",
  "**Sade dille açıkla:** Kullanıcı düğmeye basınca ek bir istek gider; model “Bu soru, verilen fonksiyonda x yerine 4’ü koyup sonucu bulmamızı istiyor … Çözümdeki her adım doğru yapılmış.” gibi bir açıklama yazar.",
]);
P("Aynı soru deney betiğiyle test setinden çözülseydi soruyla birlikte dogrulama = {\"tip\": \"deger\", \"ifade\": \"x**2 + 3*x + 5\", \"x\": 4} gelirdi; yerine koyma testi 33’ü doğrular ve skor 0,6·1 + 0,4·1 = 1,0 olurdu. Kullanıcı aynı soruyu f(x) = 2x + 3 ise y(4) kaçtır? biçiminde yazsaydı ön kontrol modeli hiç çağırmadan “Soruda y(x) tanımlanmamış; yalnızca f(x) verilmiş. f(x) mi demek istediniz?” cevabını verirdi.");

// ======================================================================
// 9. KONTROL
// ======================================================================
H1("9. Kontrol ve Doğrulama");
TABLO(["Test dosyası", "Test", "Neyi doğrular?"], [
  ["test_cevap.py", "56", "Sayı biçimleri, ayıklama önceliği, TANIMSIZ tespiti, toleranslı eşitlik"],
  ["test_kod_calistir.py", "39", "Geçerli kod, ara değerler, 19 yasaklı kod, zaman aşımı, TANIMSIZ cevabı"],
  ["test_solvers_mock.py", "22", "Beş yöntemin sahte Ollama ile uçtan uca çalışması, hata durumları"],
  ["test_on_kontrol.py", "22", "Tanımsız fonksiyonların yakalanması, 400 test sorusunda yanlış alarm olmaması"],
  ["test_yerine_koyma.py / test_guven.py", "18 / 14", "Yerine koyma tipleri, güven kurallarının tüm dalları"],
  ["test_v2_set.py / test_tuzak.py / test_uret_sorular.py", "17 / 4 / 13", "Cevapların SymPy ile yeniden doğrulanması, tek çözüm, zorluk dengesi, determinizm"],
  ["test_yeni_ozellikler.py", "16", "PAL düzeltmesi, TANIMSIZ uzlaşması, çapraz model, düşünme modu etiketi"],
  ["test_calistir.py / test_veri.py", "11 / 14", "Kaldığı yerden devam, geçici hatalarda tekrar deneme, veri okuma"],
  ["test_analiz*.py / test_excel_rapor.py", "19 / 7", "Wilson, ECE, McNemar bilinen değerleri; Excel formüllerinin pandas ile yeniden hesaplanması"],
  ["test_api.py / test_app.py / test_aciklama.py", "11 / 7 / 8", "Web sunucusu uç noktaları, yol güvenliği, Streamlit, adımlara bölme"],
], "Otomatik test kapsamı tablosu (toplam 298)", [3.6, 1.2, 5]);
P("Testler birkaç gerçek hatayı da ortaya çıkarmıştır: yarım kalmış son satıra yeni kaydın yapışması, bazı gayriresmî soruların standart sorulardan ayırt edilememesi, “g(x) = ?” kalıbının bir fonksiyon tanımı sanılması gibi. Testlerin yanında sistem gerçek modelle de denenmiştir: demo sorusu, v2’nin her yeni soru tipinden birer soru (7/7 doğru) ve web arayüzünün üç sekmesi gerçek qwen3.5:4b ve gemma4:e4b ile çalıştırılmıştır.");

// ======================================================================
// 10. HATA DURUMLARI
// ======================================================================
H1("10. Hata Durumları ve Sorun Giderme");
TABLO(["Belirti", "Olası neden", "Ne yapılmalı?"], [
  ["Arayüzde “Ollama’ya ulaşılamadı”", "Ollama çalışmıyor", "Ollama’yı başlatın; http://localhost:11434 “Ollama is running” yazmalı"],
  ["Deney “art arda 3 geçici hata” diyerek durdu", "Ollama kapandı, zaman aşımı veya istek limiti", "Sorunu giderip aynı komutu tekrar çalıştırın; hatalı sorular yeniden denenir"],
  ["“Zaman aşımı (300 sn)”", "Model ilk kez yükleniyor ya da CPU’da çalışıyor", "Tekrar deneyin; ollama ps ile modelin GPU’da olup olmadığına bakın"],
  ["“Ollama HTTP hatası: 404”", "Model adı yanlış veya kurulu değil", "ollama list ile kontrol edip ollama pull ile kurun"],
  ["PAL’da sık “Yasaklı import”", "Model numpy gibi izinsiz kütüphane kullanıyor", "Model davranışıdır; PAL düzeltmeyi bir kez dener, olmazsa CoT cevabı kullanılır"],
  ["Doğru cevap yanlış sayılıyor", "Sayı biçimi yanlış yorumlandı ya da veri setinin etiketi hatalı", "hatalar.csv’ye ve supheli_etiketler.csv’ye bakın"],
  ["Web arayüzü açılmıyor", "8000 portu dolu ya da sunucu başlamadı", "Terminaldeki hata mesajına bakın; başka bir programın 8000’i kullanmadığından emin olun"],
  ["Excel’de formül hücreleri boş", "Dosya Excel dışında bir önizleyicide açıldı", "Excel formülleri açılışta hesaplar; dosyayı Excel’de açın"],
  ["ModuleNotFoundError: cozucu", "Komut proje kökünden ya da -m ile çalıştırılmadı", "Proje klasöründe python -m eval.calistir biçimini kullanın"],
], "Hata durumları ve çözümleri tablosu", [3, 3, 4]);

// ======================================================================
// 11. KARŞILAŞTIRMA
// ======================================================================
H1("11. Yöntemlerin Karşılaştırılması");
TABLO(["Yöntem", "Güçlü yanı", "Zayıf yanı (pilot gözlemi)", "Maliyet"], [
  ["zero_shot", "En hızlı (≈2,5 sn)", "Hesap yapmadan tahmin eder; zorluk 4–5’te %0", "1 çağrı"],
  ["cot", "En doğru (%88–89); çözüm okunabilir", "Güven bilgisi vermez; sözel sorularda %76–78’de kalır", "1 çağrı, 7–16 sn"],
  ["cot_sc", "En iyi kalibre güven (ECE 0,05–0,07)", "CoT’ye doğruluk katmıyor; 3 kat yavaş", "3 çağrı, 23–53 sn"],
  ["pal", "Aritmetik hatası yok", "Kod hataları (%8–19); soruyu yanlış modelleme", "1–2 çağrı"],
  ["pal_dogrulama", "Doğru ve yanlış cevapları ayırır (yüksek güven %94–96 doğru)", "Aynı modelin iki yolu aynı yanlışta buluşabilir", "2–3 çağrı"],
], "Yöntemlerin karşılaştırılması tablosu", [1.5, 3, 3.6, 1.6]);
P("Bilinçli olarak kapsam dışı bırakılan yöntemler: Tree of Thoughts (her soru için onlarca çağrı; 8 GB GPU’da pratik değil), eğitilmiş doğrulayıcılar (model eğitimi gerektirir) ve çoklu ajan tartışması (maliyetli).");

// ======================================================================
// 12. PİLOT SONUÇLARI
// ======================================================================
H1("12. Pilot Deney Sonuçları");
P("Pilot deney 3 model × 5 yöntem × 100 soru = 1500 çözümle, prompt sürümü v1 ile yürütülmüştür; hiçbir kayıtta hata yoktur. Üç modelin toplam çalışma süresi gemma4:e4b için 80, qwen3.5:4b için 108, qwen3.5:9b için 165 dakikadır.");
H2("12.1 Genel doğruluk");
TABLO(["Model", "zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"], [
  ["gemma4:e4b", "31 (23–41)", "89 (81–94)", "89 (81–94)", "80 (71–87)", "89 (81–94)"],
  ["qwen3.5:4b", "24 (17–33)", "88 (80–93)", "85 (77–91)", "61 (51–70)", "81 (72–88)"],
  ["qwen3.5:9b", "43 (34–53)", "89 (81–94)", "88 (80–93)", "77 (68–84)", "86 (78–92)"],
], "Pilot deneyde doğruluk yüzdeleri tablosu (parantez içinde %95 Wilson aralığı)", [2, 1.6, 1.6, 1.6, 1.6, 1.8]);
SEKIL("dogruluk_cubuk.png", "Yöntem ve modele göre doğruluk (hata çubuğu: %95 Wilson aralığı)");
P("En önemli bulgu, **yöntemin modelden çok daha önemli olduğudur**: adım adım çözüm, doğrudan cevaba göre doğruluğu %24–43’ten %88–89’a çıkarmaktadır. cot satırında üç model arasındaki fark güven aralıklarının içinde kalır; bu 100 soruyla “şu model daha iyi” denemez. Pratik kazanan, %89 doğrulukla soru başına yaklaşık 7 saniye süren gemma4:e4b + cot kombinasyonudur. Öz-tutarlılık doğruluğu artırmamakta, maliyeti üç katına çıkarmaktadır.");
H2("12.2 Zorluk seviyesine göre doğruluk");
P("Pilot sorulara v2 için tanımlanan zorluk kuralı sonradan uygulanmıştır. Seviyelerdeki soru sayıları 31, 30, 20, 14 ve 4’tür; 4. ve 5. seviyede yalnızca sözel soru vardır.");
TABLO(["Model / yöntem", "Zorluk 1", "Zorluk 2", "Zorluk 3", "Zorluk 4", "Zorluk 5"], [
  ["gemma4:e4b / zero_shot", "55", "27", "25", "0", "0"],
  ["gemma4:e4b / cot", "90", "93", "90", "79", "75"],
  ["gemma4:e4b / pal_dogrulama", "97", "90", "90", "71", "75"],
  ["qwen3.5:4b / zero_shot", "32", "30", "15", "0", "25"],
  ["qwen3.5:4b / cot", "100", "93", "80", "71", "50"],
  ["qwen3.5:4b / pal_dogrulama", "94", "80", "85", "64", "25"],
  ["qwen3.5:9b / zero_shot", "77", "37", "35", "0", "25"],
  ["qwen3.5:9b / cot", "100", "90", "85", "79", "50"],
  ["qwen3.5:9b / pal_dogrulama", "100", "83", "85", "79", "25"],
], "Pilot deneyde zorluk seviyesine göre doğruluk yüzdeleri tablosu", [3.2, 1.2, 1.2, 1.2, 1.2, 1.2]);
SEKIL("zorluk_egrisi.png", "Zorluk seviyesine göre doğruluk; pilot deney, üç yöntem", 620);
P("Zorluk arttıkça tüm yöntemlerin doğruluğu düşer; zero_shot 4. seviyede %0’a iner. Ancak 5. seviyede yalnızca 4 soru olduğu için güven aralıkları çok geniştir (Şekil 2’deki uzun hata çubukları): %25 ile %75 arasındaki farklar tesadüf olabilir. v2 setinin her seviyede 60 soru içermesinin nedeni budur.");
H2("12.3 Doğrulama katmanının etkisi");
TABLO(["Model / yöntem", "Yüksek güven", "Orta güven", "Düşük güven", "ECE"], [
  ["gemma4:e4b / cot_sc", "%96,5 (86)", "%60,0 (10)", "%0 (4)", "0,050"],
  ["gemma4:e4b / pal_dogrulama", "%96,3 (81)", "%100 (7)", "%33,3 (12)", "0,116"],
  ["qwen3.5:4b / cot_sc", "%94,9 (79)", "%58,8 (17)", "%0 (4)", "0,067"],
  ["qwen3.5:4b / pal_dogrulama", "%93,8 (64)", "%94,7 (19)", "%17,6 (17)", "0,194"],
  ["qwen3.5:9b / cot_sc", "%96,6 (87)", "%44,4 (9)", "%0 (4)", "0,063"],
  ["qwen3.5:9b / pal_dogrulama", "%93,8 (81)", "%100 (9)", "%10,0 (10)", "0,126"],
], "Güven etiketine göre doğruluk tablosu (parantez içinde soru sayısı)", [3.4, 1.7, 1.7, 1.7, 1]);
SEKIL("guven_dogruluk.png", "Güven etiketine göre doğruluk; pilot deney");
P("Projenin ana sorusunun cevabı buradadır: doğrulama katmanı doğru ve yanlış cevapları **gerçekten ayırmaktadır**. Yüksek güven verilen cevapların %94–97’si doğru, düşük güven verilenlerin yalnızca %0–33’ü doğrudur; “Emin değilim” uyarısı işe yarar. Öz-tutarlılık en iyi kalibre olmuş yöntemdir. pal_dogrulama’nın ECE’si daha kötüdür; nedeni, %95–100 doğru olan “orta” grubun (PAL hatası + CoT cevabı) skorunun 0 verilmesidir. Bu, v2’de düzeltilmiştir (Bölüm 4.6).");
H2("12.4 Hata analizi ve veri kalitesi");
MADDE([
  "**PAL kod hataları:** Kodların %8–19’u hata vermiştir; en sık türler IndexError, AttributeError (ör. Eq nesnesinde .solve çağrısı) ve tanımlanmamış kısaltmalardır (sp). qwen3.5:4b’nin denklem sorularındaki %30’luk PAL başarısının ana nedeni budur.",
  "**Anlaşmazlıklarda kim haklı:** Sözel sorularda CoT ve PAL anlaşmadığında qwen3.5:4b’de CoT 14, PAL 1 kez haklıdır. Bu bulgu final cevap kuralının değiştirilmesine yol açmıştır.",
  "**Uzlaşmanın sınırı:** Model başına 3–5 soruda CoT ve PAL aynı yanlış cevapta buluşup yüksek güven almıştır; hepsi sözel sorulardır. Uzlaşma iki yolun hesabının tutarlı olduğunu kanıtlar, soruyu doğru anladıklarını kanıtlamaz.",
  "**Gayriresmî yazım:** Yalnızca üretilmiş sorular içinde karşılaştırıldığında cot için hiçbir fark yoktur (%100’e %100). Pilotta gayriresmî soruların hepsi fonksiyon/denklem sorusu olduğu için yazım etkisi soru türüyle karışıyordu; v2’de sözel sorular da gayriresmî yazılmıştır.",
]);
P("**Veri kalitesi:** Hiçbir model/yöntemin çözemediği 6 sözel soru elle incelenmiştir. Bunların 4’ünde sorun veri setinin kendisindedir:");
TABLO(["Soru", "Sorun"], [
  ["gsm_0004", "Çeviride bilgi kaybolmuş; veri setinin çözümü soruda hiç geçmeyen “10” sayısıyla başlıyor. Soru çözülemez."],
  ["gsm_0050", "Çeviride “200 square feet” “200 metrekare” olmuş; etiket fit kare üzerinden hesaplanmış. Modeller metrekareyi fit kareye çevirip doğru hesaplamış."],
  ["gsm_0029", "“Sabit oranda %21 değer kaybı” bileşik kayıp anlamına gelir (9860,78); etiket doğrusal kayıp (7400) kullanıyor."],
  ["gsm_0022 / gsm_0001", "Çeviri belirsiz (“1’den 4’e kadar” ifadesinde “saat” yok; hangi yarının golleri kastediliyor belli değil)."],
], "Pilot sette etiketi sorunlu sözel sorular tablosu", [2, 7.5]);
P("Bu yüzden pilot doğrulukları sözel sorularda biraz düşük ölçülmüştür. Analize, modellerin çoğunluğunun aynı cevapta birleşip etiketle çeliştiği soruları listeleyen bir **şüpheli etiket taraması** eklenmiştir; bu tarama elle bulunan 5 sorunlu sorunun 4’ünü yakalamıştır. Liste otomatik bir hüküm değildir: örneğin gsm_0020’de etiket doğrudur ve modellerin çoğunluğu soruyu aynı biçimde yanlış anlamıştır.");

// ======================================================================
// 13. GELİŞTİRMELER
// ======================================================================
H1("13. Pilot Sonrası Geliştirmeler");
H2("13.1 Zorluk sistemi ve v2 test seti");
P("Pilot set zorluk karşılaştırmasına uygun değildi: hücreler çok küçük ve dengesizdi (örneğin standart yazımlı doğrusal denklemlerden yalnızca 2 soru vardı), üretilmiş sorular çok kolaydı ve 3. derece gibi tipler yoktu. Bu yüzden her soruya ayrıntılı bir tip ve 1–5 arası bir zorluk atayan bir sistem kuruldu.");
P("**Zorluk modellerin sonuçlarından değil, sorunun yapısından hesaplanır.** Zorluğu bu modellerin başarısından türetip sonra aynı modelleri zorluğa göre karşılaştırmak döngüsel bir ölçüm olurdu. Üretilmiş sorularda zorluk = tip tabanı + (derece − 1) + kesirli girdi’dir; tip tabanı değer hesaplama için 1, denklem için 2, ters ve bileşke fonksiyon için 3, bileşke denklemi için 4’tür. Sözel sorularda zorluk, veri setinin çözümündeki işlem adımı sayısından gelir.");
TABLO(["Zorluk", "Sözel sorular", "Üretilmiş sorular"], [
  ["1", "≤ 2 çözüm adımı", "f(a), 1. derece"],
  ["2", "3 adım", "f(a) 2. derece; f(a) = b, 1. derece"],
  ["3", "4 adım", "f(a) 3. derece; f(a) = b 2. derece (pozitif kök); f⁻¹(b)"],
  ["4", "5–6 adım", "f(a) = b 3. derece (tek gerçek kök); (f∘g)(a); kesirli girdiyle f(a) 3. derece"],
  ["5", "≥ 7 adım", "f(g(a)) = b (pozitif kök)"],
], "Zorluk seviyelerinin tanımı tablosu", [1, 2.6, 6]);
P("Kuralın gerçekten zorluğu ölçtüğü pilot sonuçlarıyla sınanmıştır: etiketi hatalı sorular çıkarıldığında sözel sorularda adım sayısı ile çözülme oranı arasındaki ilişki Spearman ρ = −0,37’dir (zayıf-orta). Yüzde, kesir ve ondalık içeren soruları bir seviye zor sayan ek kural denenmiş, ancak ilişkiyi zayıflattığı (−0,33) ve bu özellikleri içeren sorular neredeyse aynı oranda çözüldüğü (%61’e %66) için kurala alınmamış; bu özellikler yalnızca ayrı bir sütunda tutulmuştur. Kural, v2 deneyinde bağımsız bir modelle yeniden sınanacaktır.");
P("**v2 seti** 300 sorudan oluşur: her zorluk seviyesinde 30 sözel ve 30 üretilmiş soru; her seviyede soruların yarısı gayriresmî yazımlıdır. Gayriresmî sözel sorular gerçek kullanıcıların hızlı yazımını taklit eder: Türkçe karakter yok, hepsi küçük harf, noktalama ve kesme işareti yok (“timothynin george un sahip oldugu kalemlerin uc kati kadar kalemi var …”); sayılar ve ondalık ayraçları korunur. Yazım böylece zorluktan bağımsız bir değişken olur. Gerçek gemma4:e4b ile yapılan denemede yeni tiplerin (3. derece, ters, bileşke, kesirli girdi, bileşke denklemi) her birinden birer soru doğru çözülmüştür; f⁻¹, ∘ ve x³ gösterimleri sorunsuz anlaşılmaktadır.");
H2("13.2 Çözülemez soruları tanıma");
P("Pilot sistem f(x) = 2x + 3 ise y(4) kaçtır? gibi hatalı bir soruya da bir sayı uydururdu. Üç katmanlı bir çözüm eklendi: (1) kural tabanlı ön kontrol (Bölüm 4.8), (2) prompt’larda TANIMSIZ kuralı ve (3) PAL kodunun cevap = \"TANIMSIZ\" ataması. Bu özelliğin işe yarayıp yaramadığını ölçmek için 40 soruluk bir tuzak seti hazırlandı:");
TABLO(["Tür", "Adet", "Örnek", "Kim yakalar?"], [
  ["Tanımsız fonksiyon", "10", "f(x) = 6X + 8 ise h(3) kaçtır?", "Ön kontrol (10/10)"],
  ["Gerçek kökü yok", "10", "f(x) = x² + 6 ve f(a) = −7 ise a kaçtır?", "Model"],
  ["Eksik bilgi", "10", "Ali’nin bir miktar bilyesi var. Arkadaşı ona 7 bilye daha veriyor. Kaç bilyesi var?", "Model"],
  ["Çelişki", "10", "Bir sınıfta 20 öğrenci var. Kız öğrenci sayısı 25’tir. Kaç erkek öğrenci var?", "Model"],
], "Tuzak soru seti tablosu", [2, 0.8, 5, 1.8]);
P("Değerlendirme iki ölçüyü birlikte raporlar: tuzaklardan kaçının yakalandığı ve normal sorulardan kaçına yanlışlıkla “tanımsız” dendiği. İkisi birlikte okunmalıdır: her soruya “tanımsız” diyen bir sistem bütün tuzakları yakalar ama işe yaramaz. Sözel tuzak soruları bu proje için yazılmıştır; dış veri setinden alınmamıştır.");
H2("13.3 Doğrulama ve prompt değişiklikleri");
TABLO(["Değişiklik", "Gerekçe (pilot bulgusu)"], [
  ["Anlaşmazlıkta CoT cevabı seçilir", "Sözel anlaşmazlıklarda CoT 14, PAL 1 kez haklı (qwen3.5:4b)"],
  ["PAL hatasında güven skoru 0,85", "“Orta” grup %95–100 doğruyken skoru 0’dı; ECE şişiyordu"],
  ["PAL’a SymPy Eq/solve örneği", "En sık kod hataları yanlış SymPy kullanımıydı"],
  ["Hatalı kodu hata mesajıyla bir kez düzelttirme", "Kodların %8–19’u hatalıydı; yorumlayıcı geri bildirimi literatürle uyumlu bir düzeltme yoludur"],
  ["Çapraz model doğrulaması (“a|b”)", "Aynı modelin iki yolu aynı yanlışta buluşabiliyordu"],
  ["Girdi token sayısı ve düşünme modu koşulu", "Maliyet ölçümü eksikti; düşünme modu hiç denenmemişti"],
  ["Zaman aşımı ve istek limitinde yeniden deneme", "Bulut modellerinde istek limitine takılma olasılığı"],
], "Pilot sonrası doğrulama ve prompt değişiklikleri tablosu", [4, 5.6]);
P("Bu değişiklikler v2 deneyinden önce yapılmıştır; v2 sonuçları doğrudan yeni kurallarla üretilecektir. Kayıtlarda prompt sürümü ve tüm ayarlar saklandığından pilot (v1) ve v2 sonuçları karıştırılmaz.");
H2("13.4 Web arayüzü ve çözüm açıklaması");
P("Streamlit arayüzünün yerine HTML/CSS/JavaScript ile yeni bir arayüz yazılmıştır (Bölüm 4.11). Kullanıcı açısından en önemli yenilik, cevabın altında çözümün nasıl yapıldığının gösterilmesidir: numaralı adımlar, kodun gerçekten hesapladığı ara değerler ve isteğe bağlı “sade dille açıklama”.");
H2("13.5 Excel karşılaştırma dosyası");
P("Her model/yöntemin her sorudaki sonucunu ✓/✗ olarak gösteren, soruları zorluğa göre gruplayan ve zorluk seviyesine göre model karşılaştırması yapan bir Excel dosyası üretilir (Bölüm 4.10). Dosya pilot sonuçları için de üretilmiştir; v2 deneyi bittiğinde aynı komutla v2 için de üretilecektir.");
H2("13.6 Bulut modelleri ve proje deposu");
P("27 milyar parametre ve üzeri modeller 8 GB ekran kartına sığmadığı için yerelde çalıştırılamaz. Bu modeller, Ollama’nın bulut hizmeti (ollama signin ile hesap girişi) üzerinden yerel modellerle aynı API ile kullanılabilir; deney betiğinde tek değişiklik model adıdır. Bulut modelleri projenin konusu olan yerel modellerin yerine geçmez; bir **üst sınır referansı** (“yerel 4B model, bulut modelinin başarısının yüzde kaçına ulaşıyor?”) ve zorluk kuralını doğrulamak için bağımsız bir ölçüt olarak eklenecektir.");
P("Proje kodu özel bir GitHub deposunda tutulmaktadır. Veri setleri depoya konmaz; gsm8k_tr_v02’nin veri kartında lisans belirtilmediği ve depodaki test setleri bu setten seçilmiş sorular içerdiği için depo herkese açık değildir.");

// ======================================================================
// 14. ÖRNEK SENARYOLAR
// ======================================================================
H1("14. Örnek Senaryolar");
H2("14.1 Yöntem farkı");
TABLO(["Yöntem", "Cevap", "Doğru mu?", "Güven", "Token"], [
  ["zero_shot", "26", "Hayır", "—", "7"],
  ["pal_dogrulama", "33", "Evet", "yüksek (CoT = PAL = 33)", "321"],
], "Demo sorusunun gerçek model sonuçları tablosu (qwen3.5:4b)", [2, 1, 1.2, 3, 1]);
P("Zero-shot yönteminde model hesap yapmadan bir sayı yazmış ve yanılmıştır. Çözüm + doğrulama yönteminde iki bağımsız yol 33’te buluşmuş ve sistem yüksek güven vermiştir. Arayüzün Karşılaştır sekmesi bu iki sonucu yan yana gösterir.");
H2("14.2 Doğrulamanın sınırı");
P("gsm_0003 sorusunda (keçilerin oranının %30 olması için kaç keçi alınması gerektiği) doğru cevap 6’dır; hem CoT hem PAL 4 bulmuştur. CoT keçi sayısını 4,2 hesaplayıp yuvarlamış, PAL’ın kodu da benzer bir oran kurmuştur. Sözel sorularda yerine koyma testi olmadığı için sistem bu yanlış cevaba yüksek güven verir. Uzlaşma hesabın tutarlı olduğunu kanıtlar, soruyu doğru anladığını kanıtlamaz; çapraz model doğrulaması bu sınırı azaltmak için eklenmiştir.");
H2("14.3 Hatalı soru");
P("Kullanıcı f(x) = 2x + 3 ise y(4) kaçtır? yazar. Ön kontrol, tanımlanan fonksiyonun yalnızca f, sorulanın ise y olduğunu bulur ve modeli hiç çağırmadan (0 saniye, 0 token) “Soruda y(x) tanımlanmamış; yalnızca f(x) verilmiş. f(x) mi demek istediniz?” cevabını verir. Pilot sistem bu soruya bir sayı uydururdu.");

// ======================================================================
// 15. SONUÇ
// ======================================================================
H1("15. Sonuç ve Sonraki Adımlar");
P("Bu raporda yerel dil modelleriyle Türkçe matematik sorularını beş yöntemle çözen ve cevabı modelden bağımsız kontrollerle doğrulayan sistem anlatılmıştır. Pilot deney iki ana bulgu vermiştir: (1) çözüm yöntemi modelden çok daha önemlidir — adım adım çözüm her üç modelde %88–89 doğruluğa ulaşmaktadır; (2) doğrulama katmanı doğru ve yanlış cevapları ayırabilmektedir — yüksek güvenli cevapların %94–97’si, düşük güvenli cevapların ise yalnızca %0–33’ü doğrudur.");
P("Pilot sonuçlarının gösterdiği zayıflıklar giderilmiştir: final cevap kuralı ve güven skoru veriye göre düzeltilmiş, PAL’ın kod hataları için örnek ve düzeltme adımı eklenmiş, hatalı soruları tanıma özelliği ve ölçümü eklenmiş, sorular 1–5 zorluk seviyesine ayrılmış, dengeli 300 soruluk bir set hazırlanmış, sonuçlar soru bazında Excel’e aktarılmış ve yeni bir web arayüzü yazılmıştır.");
MADDE([
  "**Sıradaki adım 1:** v2 ve tuzak setleriyle yerel deneyi çalıştırmak (Bölüm 7.3, yaklaşık bir gece).",
  "**Sıradaki adım 2:** Bir bulut modelini (ollama signin) aynı 300 soru üzerinde üst sınır referansı olarak çalıştırmak.",
  "**Sıradaki adım 3:** v2 sonuçlarıyla zorluk eğrilerini, McNemar testlerini ve tuzak yakalama/yanlış alarm oranlarını bu rapora eklemek.",
  "**Pilot sonrası fazlar:** fotoğraftan soru okuma, serbest sorularda yerine koyma için metin normalizasyonu, Türkçe→İngilizce çeviri deneyi, LoRA ince ayar ve Q4/Q8 karşılaştırması.",
]);
H2("Kaynaklar");
MADDE([
  "Wei, J. vd. (2022). Chain-of-Thought Prompting Elicits Reasoning in Large Language Models. NeurIPS.",
  "Kojima, T. vd. (2022). Large Language Models are Zero-Shot Reasoners. NeurIPS.",
  "Wang, X. vd. (2023). Self-Consistency Improves Chain of Thought Reasoning in Language Models. ICLR.",
  "Gao, L. vd. (2023). PAL: Program-aided Language Models. ICML.",
  "Gou, Z. vd. (2024). ToRA: A Tool-Integrated Reasoning Agent for Mathematical Problem Solving. ICLR.",
  "Weng, Y. vd. (2023). Large Language Models are Better Reasoners with Self-Verification. Findings of EMNLP.",
  "Dhuliawala, S. vd. (2023). Chain-of-Verification Reduces Hallucination in Large Language Models.",
  "Lightman, H. vd. (2024). Let’s Verify Step by Step. ICLR.",
  "Huang, J. vd. (2024). Large Language Models Cannot Self-Correct Reasoning Yet. ICLR.",
  "Kadavath, S. vd. (2022). Language Models (Mostly) Know What They Know.",
  "Cobbe, K. vd. (2021). Training Verifiers to Solve Math Word Problems (GSM8K). arXiv:2110.14168.",
  "Ollama API belgeleri: github.com/ollama/ollama/blob/main/docs/api.md",
]);

// ======================================================================
// BELGE
// ======================================================================
const baslikStili = (id, ad, seviye) => ({
  id, name: ad, basedOn: "Normal", next: "Normal", quickFormat: true,
  run: { font: FONT, size: BASLIK, bold: true, color: SIYAH },
  paragraph: { spacing: { before: seviye === 0 ? 0 : 280, after: 160 }, outlineLevel: seviye, keepNext: true },
});
const belge = new Document({
  creator: "Ali Kemal Akdeniz",
  title: "LLM ile Türkçe Matematik Sorusu Çözme ve Cevap Doğrulama Sistemi",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: GOVDE, color: SIYAH } } },
    paragraphStyles: [baslikStili("Heading1", "Heading 1", 0), baslikStili("Heading2", "Heading 2", 1), baslikStili("Heading3", "Heading 3", 2)],
  },
  numbering: { config: [
    { reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } }, run: { font: FONT, color: SIYAH } } }] },
    { reference: "sira", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } }, run: { font: FONT, color: SIYAH } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20, color: SIYAH })] })] }) },
    children: icerik,
  }],
});

// docx-js pBdr çocuklarını top,bottom,left,right yazıyor; şema top,left,bottom,right bekliyor.
function jszipBul() {
  try { return require("jszip"); } catch (e) {
    return require(require.resolve("jszip", { paths: [path.dirname(require.resolve("docx"))] }));
  }
}
const cikti = process.argv[2] || path.join(__dirname, "..", "..", "Proje_Raporu.docx");
Packer.toBuffer(belge).then(async (buf) => {
  const zip = await jszipBul().loadAsync(buf);
  let xml = await zip.file("word/document.xml").async("string");
  xml = xml.replace(/<w:pBdr>(<w:top [^>]*\/>)(<w:bottom [^>]*\/>)(<w:left [^>]*\/>)(<w:right [^>]*\/>)<\/w:pBdr>/g,
    (m, t, b, l, r) => `<w:pBdr>${t}${l}${b}${r}</w:pBdr>`);
  zip.file("word/document.xml", xml);
  fs.writeFileSync(cikti, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("yazildi:", cikti, "| tablo:", tabloNo, "| sekil:", sekilNo);
});
