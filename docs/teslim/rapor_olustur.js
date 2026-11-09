// Bitirme projesi raporu — Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği
// "Proje Raporu Yazım Kılavuzu" (2023) kurallarına göre.
//   cd docs/teslim && node rapor_olustur.js
// Önce şekiller: python docs/rapor/sekiller_olustur.py && python docs/teslim/akis_semasi.py
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType,
  BorderStyle, LevelFormat, Header, Footer, PageNumber, NumberFormat, TableOfContents, ImageRun,
  TabStopType, VerticalAlign, HeadingLevel,
} = require("docx");

// ---------- Kılavuz sabitleri ----------
const FONT = "Times New Roman";
const PUNTO = 24;          // 12 pt (yarım punto)
const KUCUK = 20;          // 10 pt: şekil/çizelge açıklaması, çizelge içi, özet/abstract
const SATIR_15 = 360;      // 1.5 satır aralığı
const SATIR_10 = 240;      // 1.0 satır aralığı
const GIRINTI = 709;       // 1.25 cm paragraf girintisi
const SOL = 1984, SAG = 1417, UST = 1417, ALT = 1417;   // 3.5 cm / 2.5 cm
const GENISLIK = 11906 - SOL - SAG;                     // 8505 DXA metin genişliği
const SEKIL_DIR = path.join(__dirname, "sekiller");
const RAPOR_SEKIL_DIR = path.join(__dirname, "..", "rapor", "sekiller");

// ---------- Proje bilgileri ----------
const BASLIK = "YEREL BÜYÜK DİL MODELLERİ İLE TÜRKÇE MATEMATİK SORULARININ ÇÖZÜMÜ VE CEVAP DOĞRULAMA SİSTEMİ";
const BASLIK_EN = "SOLVING TURKISH MATHEMATICS QUESTIONS WITH LOCAL LARGE LANGUAGE MODELS AND AN ANSWER VERIFICATION SYSTEM";
const OGRENCILER = [["Ali Kemal", "AKDENİZ", "233301065"], ["İkbal", "GÖKÇE", "233301038"]];
const OGRENCI_ADLARI = OGRENCILER.map(([a, s]) => `${a} ${s}`);
const DANISMAN = "Unvanı Adı SOYADI";
const AY_YIL = "EKİM-2026";
const SAYFA_SAYISI = process.env.SAYFA_SAYISI || "…";
const BASLIK_KUCUK = "Yerel Büyük Dil Modelleri ile Türkçe Matematik Sorularının Çözümü ve Cevap Doğrulama Sistemi";

// ---------- Metin yardımcıları ----------
// **kalın**, ~italik~ işaretlemesi
function runs(metin, ek = {}) {
  return String(metin).split(/(\*\*[^*]+\*\*|~[^~]+~)/).filter(Boolean).map((p) => {
    if (p.startsWith("**")) return new TextRun({ text: p.slice(2, -2), bold: true, font: FONT, ...ek });
    if (p.startsWith("~")) return new TextRun({ text: p.slice(1, -1), italics: true, font: FONT, ...ek });
    return new TextRun({ text: p, font: FONT, ...ek });
  });
}
const bos = (satir = SATIR_15) => new Paragraph({ children: [], spacing: { line: satir, before: 0, after: 0 } });

const govde = [];  // ana metin (Bölüm 1 → Özgeçmiş)
let bolum = 0, sekilNo = 0, cizelgeNo = 0, denklemNo = 0, listeNo = 0, altBolum = 0, ucuncu = 0;

function P(...metinler) {
  metinler.forEach((m) => govde.push(new Paragraph({
    children: runs(m), alignment: AlignmentType.JUSTIFIED,
    spacing: { line: SATIR_15, before: 0, after: 0 }, indent: { firstLine: GIRINTI },
  })));
}
function H1(metin) {  // birinci derece: büyük harf, sayfa başı
  bolum += 1; sekilNo = 0; cizelgeNo = 0; denklemNo = 0; altBolum = 0; ucuncu = 0;
  govde.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: govde.length > 0,
    children: [new TextRun({ text: `${bolum}. ${metin}` })] }));
}
function H1_NUMARASIZ(metin) {  // KAYNAKLAR, EKLER, ÖZGEÇMİŞ
  govde.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: metin })] }));
}
function H2(metin) {  // ikinci derece: her kelimenin ilk harfi büyük
  altBolum += 1; ucuncu = 0;
  govde.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: `${bolum}.${altBolum}. ${metin}` })] }));
}
function H3(metin) {  // üçüncü derece: yalnız ilk kelimenin ilk harfi büyük
  ucuncu += 1;
  govde.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: `${bolum}.${altBolum}.${ucuncu}. ${metin}` })] }));
}
function MADDE(liste) {
  liste.forEach((m) => govde.push(new Paragraph({ children: runs(m), alignment: AlignmentType.JUSTIFIED,
    numbering: { reference: "madde", level: 0 }, spacing: { line: SATIR_15, before: 0, after: 0 } })));
}
function SIRALI(liste) {
  listeNo += 1;
  liste.forEach((m) => govde.push(new Paragraph({ children: runs(m), alignment: AlignmentType.JUSTIFIED,
    numbering: { reference: "sira", level: 0, instance: listeNo }, spacing: { line: SATIR_15, before: 0, after: 0 } })));
}
// Denklem: sola dayalı, numara sağa dayalı parantez içinde; önce ve sonra 1.5 satır boşluk
function DENKLEM(ifade) {
  denklemNo += 1;
  govde.push(bos());
  govde.push(new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: GENISLIK }],
    spacing: { line: SATIR_15, before: 0, after: 0 },
    children: [...runs(ifade), new TextRun({ text: `\t(${bolum}.${denklemNo})`, font: FONT })] }));
  govde.push(bos());
}
function aciklama(tur, no, metin) {  // 10 pt, 1.0 satır, ortalı, sonda nokta yok
  return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: SATIR_10, before: 0, after: 0 }, keepNext: tur === "Çizelge",
    children: [new TextRun({ text: `${tur} ${bolum}.${no}. `, bold: true, font: FONT, size: KUCUK }),
      new TextRun({ text: metin, font: FONT, size: KUCUK })] });
}
// Çizelge: açıklama üstte; açıklamadan önce ve çizelgeden sonra 1.5 satır boşluk; içerik 10 pt, 1.0 satır
function CIZELGE(metin, basliklar, satirlar, oranlar, dipnot) {
  cizelgeNo += 1;
  const toplam = oranlar.reduce((a, b) => a + b, 0);
  const g = oranlar.map((o) => Math.floor((GENISLIK * o) / toplam));
  g[g.length - 1] += GENISLIK - g.reduce((a, b) => a + b, 0);
  const kenar = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const hucre = (m, i, baslik) => new TableCell({
    width: { size: g[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    borders: { top: kenar, left: kenar, bottom: kenar, right: kenar }, margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: String(m).split("\n").map((s) => new Paragraph({ spacing: { line: SATIR_10, before: 0, after: 0 },
      alignment: baslik ? AlignmentType.CENTER : AlignmentType.LEFT, children: runs(s, { size: KUCUK, bold: baslik || undefined }) })),
  });
  govde.push(bos());
  govde.push(aciklama("Çizelge", cizelgeNo, metin));
  govde.push(new Table({ alignment: AlignmentType.CENTER, width: { size: GENISLIK, type: WidthType.DXA }, columnWidths: g,
    rows: [new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, i, true)) }),
      ...satirlar.map((s) => new TableRow({ cantSplit: true, children: s.map((m, i) => hucre(m, i, false)) }))] }));
  if (dipnot) govde.push(new Paragraph({ spacing: { line: SATIR_10, before: 0, after: 0 }, children: runs(dipnot, { size: KUCUK }) }));
  govde.push(bos());
}
function pngBoyutu(yol) { const b = fs.readFileSync(yol); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }
// Şekil: önce 1.5 satır boşluk; şekil ile açıklama arasında 1.0 satır; açıklamadan sonra 1.5 satır
function SEKIL(yol, metin, genislikPx = 560) {
  if (!fs.existsSync(yol)) throw new Error(`Şekil yok: ${yol}`);
  sekilNo += 1;
  const [w, h] = pngBoyutu(yol);
  govde.push(bos());
  govde.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { line: SATIR_10, before: 0, after: 0 },
    children: [new ImageRun({ type: "png", data: fs.readFileSync(yol), transformation: { width: genislikPx, height: Math.round(genislikPx * h / w) } })] }));
  govde.push(new Paragraph({ children: [], keepNext: true, spacing: { line: SATIR_10, before: 0, after: 0 } }));
  govde.push(aciklama("Şekil", sekilNo, metin));
  govde.push(bos());
}
function KOD(metin, yazi = FONT, boyut = KUCUK) {  // ekler için 10 pt, 1.0 satır
  metin.replace(/^\n/, "").replace(/\s+$/, "").split("\n").forEach((s) => govde.push(new Paragraph({
    spacing: { line: SATIR_10, before: 0, after: 0 }, indent: { left: 284 },
    children: [new TextRun({ text: s || " ", font: yazi, size: boyut })] })));
}

// ======================================================================
// ÖZEL SAYFALAR
// ======================================================================
const ozelBaslik = (m) => new Paragraph({ style: "OzelBaslik", children: [new TextRun({ text: m })] });
const ortali = (m, ek = {}, satir = SATIR_10, after = 0) => new Paragraph({ alignment: AlignmentType.CENTER,
  spacing: { line: satir, before: 0, after }, children: runs(m, ek) });

// Dış kapak (Ek-1)
const kenarK = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const logo = fs.readFileSync(path.join(__dirname, "selcuk_tf_logo.png"));
const kapakKutusu = () => new Table({ alignment: AlignmentType.CENTER, width: { size: GENISLIK, type: WidthType.DXA }, columnWidths: [GENISLIK],
  rows: [new TableRow({ children: [new TableCell({ width: { size: GENISLIK, type: WidthType.DXA },
    borders: { top: kenarK, left: kenarK, bottom: kenarK, right: kenarK }, margins: { top: 400, bottom: 400, left: 300, right: 300 },
    children: [ortali(BASLIK, { bold: true }, SATIR_15, 480),
      ...OGRENCI_ADLARI.map((a) => ortali(a, { bold: true }, SATIR_15)), bos(), ortali("BİTİRME PROJESİ", { bold: true }, SATIR_15)] })] })] });
const disKapak = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new ImageRun({ type: "png", data: logo, transformation: { width: 200, height: 105 } })] }),
  ...["T.C.", "SELÇUK ÜNİVERSİTESİ", "TEKNOLOJİ FAKÜLTESİ", "BİLGİSAYAR MÜHENDİSLİĞİ BÖLÜMÜ"].map((m) => ortali(m, { bold: true }, SATIR_15)),
  bos(), bos(), kapakKutusu(), bos(), bos(), bos(),
  ortali(AY_YIL, { bold: true }, SATIR_15), ortali("KONYA", { bold: true }, SATIR_15), bos(), bos(),
  ortali("Her Hakkı Saklıdır", {}, SATIR_15),
];
// İç kapak: 1.5 satır, 12 pt, ortalı, büyük harf
const icKapak = [
  ...["T.C.", "SELÇUK ÜNİVERSİTESİ", "TEKNOLOJİ FAKÜLTESİ", "BİLGİSAYAR MÜHENDİSLİĞİ BÖLÜMÜ"].map((m) => ortali(m, { bold: true }, SATIR_15)),
  ...Array(5).fill(0).map(() => bos()),
  ortali(BASLIK, { bold: true }, SATIR_15), bos(), bos(),
  ...OGRENCI_ADLARI.map((a) => ortali(a.toLocaleUpperCase("tr-TR"), { bold: true }, SATIR_15)), bos(), bos(),
  ortali("BİTİRME PROJESİ", { bold: true }, SATIR_15), bos(),
  ortali(`DANIŞMAN: ${DANISMAN.toLocaleUpperCase("tr-TR")}`, {}, SATIR_15),
  ...Array(5).fill(0).map(() => bos()),
  ortali(AY_YIL, { bold: true }, SATIR_15), ortali("KONYA", { bold: true }, SATIR_15),
];
// Kabul ve onay (Ek-2): 1.0 satır, 12 pt
const onaySatiri = (rol) => [
  new Paragraph({ spacing: { line: SATIR_10, before: 240, after: 0 }, children: runs(`**${rol}**`) }),
  new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: GENISLIK }], spacing: { line: SATIR_10 }, children: runs(`Unvanı Adı SOYADI\t…………………..`) }),
];
const onay = [
  ortali("BİTİRME PROJESİ KABUL VE ONAYI", { bold: true }, SATIR_10, 480),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10, after: 480 }, indent: { firstLine: GIRINTI }, children: runs(
    `${OGRENCI_ADLARI.join(" ve ")} tarafından hazırlanan “${BASLIK_KUCUK}” adlı bitirme proje çalışması …/…/…… tarihinde aşağıdaki jüri üyeleri tarafından oy birliği/oy çokluğu ile Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği Bölümünde bitirme projesi olarak kabul edilmiştir.`) }),
  new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: GENISLIK }], spacing: { line: SATIR_10 }, children: runs("**Jüri Üyeleri**\t**İmza**") }),
  ...onaySatiri("Başkan"), ...onaySatiri("Danışman"), ...onaySatiri("Üye"),
  bos(SATIR_10), bos(SATIR_10),
  new Paragraph({ spacing: { line: SATIR_10, before: 240 }, children: runs("Yukarıdaki sonucu onaylarım.") }),
  ...["Prof. Dr. Şakir TAŞDEMİR", "Bilgisayar Mühendisliği", "Bölüm Başkanı"].map((m) =>
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_10 }, children: runs(m) })),
];
// Proje bildirimi (Ek-3)
const imzaBlok = () => OGRENCI_ADLARI.flatMap((a) => [
  new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_10, before: 360 }, children: runs("İmza") }),
  new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_10 }, children: runs(a) }),
]);
const bildirim = [
  ozelBaslik("PROJE BİLDİRİMİ"),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10, after: 480 }, indent: { firstLine: GIRINTI }, children: runs(
    "Bu projedeki bütün bilgilerin etik davranış ve akademik kurallar çerçevesinde elde edildiğini ve proje yazım kurallarına uygun olarak hazırlanan bu çalışmada bize ait olmayan her türlü ifade ve bilginin kaynağına eksiksiz atıf yapıldığını bildiririz.") }),
  ortali("DECLARATION PAGE", { bold: true }, SATIR_10, 240),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10, after: 240 }, indent: { firstLine: GIRINTI }, children: runs(
    "We hereby declare that all information in this document has been obtained and presented in accordance with academic rules and ethical conduct. We also declare that, as required by these rules and conduct, we have fully cited and referenced all materials and results that are not original to this work.") }),
  ...imzaBlok(),
  new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_10, before: 240 }, children: runs("Tarih: …/…/……") }),
];
// Özet / Abstract (Ek-4, Ek-5): 10 pt, 1.0 satır
const OZET = "Bu çalışmada, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı büyük dil modelleriyle Türkçe matematik sorularını çözen ve üretilen cevabın doğruluğunu modelden bağımsız yöntemlerle denetleyen bir sistem geliştirilmiştir. Üç model (qwen3.5:4b, qwen3.5:9b ve gemma4:e4b) beş çözüm yöntemiyle karşılaştırılmıştır: doğrudan cevap, düşünce zinciri, öz-tutarlılık, programla çözme ve programla çözmenin doğrulama katmanıyla birleştirilmesi. Doğrulama katmanı, modelin yazdığı kodu güvenli bir ortamda çalıştırmakta, iki bağımsız çözümün uzlaşmasını ve bulunan cevabın soruya geri konmasını kontrol etmekte ve bir güven skoru üretmektedir. 100 soruluk pilot deneyde (1,500 çözüm) düşünce zinciri yöntemi doğruluğu %24–43’ten %88–89’a çıkarmıştır. Doğrulama katmanının yüksek güven verdiği cevapların %94–96’sı, düşük güven verdiği cevapların ise %10–33’ü doğrudur. Bu sonuçlar, yöntem seçiminin model seçiminden daha etkili olduğunu ve modelden bağımsız doğrulamanın güvenilir cevapları ayırt edebildiğini göstermektedir. Pilot bulgularına göre doğrulama kuralları iyileştirilmiş, sorular beş zorluk seviyesine ayrılmış, çözülemeyen soruları tanıyan bir modül ve web arayüzü eklenmiştir. Raporda ayrıca literatürdeki çözüm ve doğrulama yöntemleri matematiksel tanımları, kullanıldıkları modeller, veri kümeleri ve bildirilen sonuçlarıyla incelenmiş ve pilot bulgular bu sonuçlarla karşılaştırılmıştır.";
const ANAHTAR = "Anahtar Kelimeler: Büyük dil modelleri, cevap doğrulama, düşünce zinciri, güven kalibrasyonu, matematiksel akıl yürütme, program destekli çözüm, Türkçe";
const ABSTRACT = "In this study, a system that solves Turkish mathematics questions with open-source large language models running locally on a personal computer and verifies the produced answers with model-independent methods has been developed. Three models (qwen3.5:4b, qwen3.5:9b and gemma4:e4b) were compared with five solution methods: direct answering, chain of thought, self-consistency, program-aided solving and program-aided solving combined with a verification layer. The verification layer executes the code written by the model in a secure environment, checks the agreement of two independent solutions and substitutes the answer back into the question, and produces a confidence score. In the 100-question pilot experiment (1,500 solutions), chain of thought increased accuracy from 24–43% to 88–89%. Of the answers labelled high confidence by the verification layer, 94–96% were correct, while only 10–33% of low-confidence answers were correct. These results show that the choice of method matters more than the choice of model and that model-independent verification can distinguish reliable answers. Based on the pilot findings, the verification rules were improved, the questions were divided into five difficulty levels, and a module that recognises unsolvable questions and a web interface were added. The report also reviews solution and verification methods in the literature together with their mathematical definitions, the models and datasets they were evaluated on and the reported results, and compares the pilot findings with these results.";
const KEYWORDS = "Keywords: Answer verification, chain of thought, confidence calibration, large language models, mathematical reasoning, program-aided solving, Turkish";
function ozetSayfasi(baslik, satirlar, metin, anahtar) {
  const k = (m, ek = {}) => ortali(m, { size: KUCUK, ...ek }, SATIR_10);
  return [
    ozelBaslik(baslik),
    ...satirlar.map((s, i) => k(s, i < 2 ? { bold: true } : {})),
    bos(SATIR_10),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10 }, indent: { firstLine: GIRINTI }, children: runs(metin, { size: KUCUK }) }),
    bos(SATIR_10),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10 }, children: runs(`**${anahtar.split(":")[0]}:**${anahtar.split(":").slice(1).join(":")}`, { size: KUCUK }) }),
  ];
}
const ozet = ozetSayfasi("ÖZET", ["BİTİRME PROJESİ", BASLIK, ...OGRENCI_ADLARI.map((a) => a.toLocaleUpperCase("tr-TR")),
  "Selçuk Üniversitesi Teknoloji Fakültesi", "Bilgisayar Mühendisliği Bölümü", `Danışman: ${DANISMAN}`,
  `2026, ${SAYFA_SAYISI} Sayfa`, "Jüri", `Danışman ${DANISMAN}`, "Diğer Üyenin Unvanı Adı SOYADI", "Diğer Üyenin Unvanı Adı SOYADI"], OZET, ANAHTAR);
const abstract = ozetSayfasi("ABSTRACT", ["PROJECT", BASLIK_EN, ...OGRENCI_ADLARI.map((a) => a.toLocaleUpperCase("tr-TR")),
  "THE FACULTY OF TECHNOLOGY", "SELÇUK UNIVERSITY", "COMPUTER ENGINEERING", `Advisor: ${DANISMAN}`,
  `2026, ${SAYFA_SAYISI} Pages`, "Jury", `Advisor ${DANISMAN}`, "Diğer Üyenin Unvanı Adı SOYADI", "Diğer Üyenin Unvanı Adı SOYADI"], ABSTRACT, KEYWORDS);
// Önsöz (en çok bir sayfa)
const onsoz = [
  ozelBaslik("ÖNSÖZ"),
  ...[
    "Büyük dil modelleri, son yıllarda metin anlama ve üretme konusunda büyük bir ilerleme göstermiştir. Ancak bu modellerin matematik sorularında yaptığı hatalar, verdikleri cevaplara ne ölçüde güvenilebileceği sorusunu gündeme getirmektedir. Bu bitirme projesi, bu soruyu Türkçe matematik soruları ve kişisel bir bilgisayarda çalışabilen küçük modeller üzerinden sayısal olarak incelemek amacıyla hazırlanmıştır.",
    "Proje boyunca geliştirilen yazılım, test setleri ve deney sonuçları, sonraki çalışmaların aynı koşullarda tekrarlanabilmesi için bir yazılım deposunda ve bu raporun eklerinde belgelenmiştir. Çalışma herhangi bir kurum ya da proje tarafından desteklenmemiştir.",
    `Proje süresince bilgi ve deneyimiyle bize yol gösteren danışmanımız ${DANISMAN}’na teşekkür ederiz.`,
  ].map((m) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_15 }, indent: { firstLine: GIRINTI }, children: runs(m) })),
  bos(),
  ...OGRENCI_ADLARI.map((a) => new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_15 }, children: runs(a) })),
  new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: SATIR_15 }, children: runs(`KONYA-2026`) }),
];
// İçindekiler (Ek-6): başlık büyük harf, 12 pt, koyu, ortalı; 1.0 satır
const icindekiler = [
  ozelBaslik("İÇİNDEKİLER"),
  new TableOfContents("İÇİNDEKİLER", { hyperlink: true, headingStyleRange: "1-3", useAppliedParagraphOutlineLevel: true }),
];
// Simgeler ve kısaltmalar: alfabetik, iki nokta hizalı, 1.0 satır
const KISALTMALAR = [
  ["API", "Uygulama programlama arayüzü (Application Programming Interface)"],
  ["AST", "Soyut sözdizimi ağacı (Abstract Syntax Tree)"],
  ["CoT", "Düşünce zinciri (Chain-of-Thought)"],
  ["CoT-SC", "Öz-tutarlılık ile düşünce zinciri (Self-Consistency)"],
  ["CoVe", "Doğrulama zinciri (Chain-of-Verification)"],
  ["ECE", "Beklenen kalibrasyon hatası (Expected Calibration Error)"],
  ["GB", "Gigabayt"],
  ["GPU", "Grafik işlem birimi (Graphics Processing Unit)"],
  ["GSM8K", "İlkokul düzeyi matematik problemleri veri kümesi (Grade School Math 8K)"],
  ["HTTP", "Köprü metni aktarım protokolü (Hypertext Transfer Protocol)"],
  ["JSON", "JavaScript nesne gösterimi (JavaScript Object Notation)"],
  ["JSONL", "Her satırı bir JSON nesnesi olan dosya biçimi (JSON Lines)"],
  ["LLM", "Büyük dil modeli (Large Language Model)"],
  ["MATH", "Lise ve yarışma düzeyi matematik problemleri veri kümesi"],
  ["ORM", "Sonuç ödül modeli (Outcome Reward Model)"],
  ["PAL", "Program destekli dil modeli (Program-Aided Language Model)"],
  ["PRM", "Süreç ödül modeli (Process Reward Model)"],
  ["Q4", "4 bitlik ağırlık sıkıştırma (quantization)"],
  ["SVAMP", "Basit aritmetik problemlerinde sağlamlık veri kümesi (Simple Variations on Arithmetic Math word Problems)"],
  ["ToRA", "Araç destekli akıl yürütme ajanı (Tool-Integrated Reasoning Agent)"],
  ["ToT", "Düşünce ağacı (Tree of Thoughts)"],
  ["VRAM", "Ekran kartı belleği (Video Random Access Memory)"],
];
const SIMGELER = [
  ["m", "Öz-tutarlılıkta örneklenen çözüm yolu sayısı"], ["r", "Akıl yürütme yolu (cevaptan önce yazılan ara adımlar)"],
  ["x, y, ŷ", "Soru, modelin cevabı ve seçilen final cevap"], ["θ, φ", "Modelin ve doğrulayıcının öğrenilmiş parametreleri"],
  ["τ", "Sıcaklık parametresi"], ["𝟙(A)", "Gösterge fonksiyonu (A doğruysa 1, yanlışsa 0)"], ["⊕", "Metinleri art arda ekleme"],
  ["n", "Soru sayısı"], ["p̂", "Ölçülen doğruluk oranı"], ["u", "Uzlaşma göstergesi (1: iki çözüm aynı, 0: farklı)"],
  ["z", "Standart normal dağılımın kritik değeri (%95 için 1.96)"],
];
const simgeSatiri = ([a, b]) => new Paragraph({ spacing: { line: SATIR_10, after: 60 }, tabStops: [{ type: TabStopType.LEFT, position: 1134 }, { type: TabStopType.LEFT, position: 1418 }],
  indent: { left: 1418, hanging: 1418 }, children: runs(`${a}\t:\t${b}`) });
const simgeler = [
  ozelBaslik("SİMGELER VE KISALTMALAR"),
  new Paragraph({ spacing: { line: SATIR_10, after: 120 }, children: runs("**Simgeler**") }), ...SIMGELER.map(simgeSatiri),
  new Paragraph({ spacing: { line: SATIR_10, before: 240, after: 120 }, children: runs("**Kısaltmalar**") }), ...KISALTMALAR.map(simgeSatiri),
];

// ======================================================================
// 1. GİRİŞ
// ======================================================================
H1("GİRİŞ");
P("Büyük dil modelleri (LLM), çok büyük metin derlemleri üzerinde eğitilmiş ve bir metnin devamını tahmin ederek cevap üreten yapay sinir ağlarıdır. Bu modeller soru cevaplama, özetleme ve kod üretme gibi görevlerde yaygın olarak kullanılmaktadır. Matematik soruları ise bu modeller için özel bir güçlük taşır: model, bir sorunun anlamını doğru kavrasa bile ara işlemlerden birinde hesap hatası yapabilir, soruyu yanlış modelleyebilir ya da hiç hesap yapmadan makul görünen bir sayı yazabilir. Üstelik model yanlış cevabı da doğru cevap kadar kendinden emin bir dille sunar. Bu nedenle kullanıcı açısından asıl sorun yalnızca yanlış cevap değil, yanlış cevabın doğru cevaptan ayırt edilememesidir.");
P("Matematiksel akıl yürütme üzerine yapılan çalışmaların büyük bölümü İngilizce sorular ve bulut üzerinde çalışan çok büyük modeller üzerinde yürütülmüştür. Türkçe sorular ve kişisel bir bilgisayarda çalışabilen küçük modeller için hangi çözüm yönteminin ne kadar başarılı olduğu ve cevapların doğruluğunun nasıl denetlenebileceği yeterince incelenmemiştir. Yerel çalışan modeller veri gizliliği, maliyet ve internet bağlantısı gerektirmemesi açısından önemli avantajlar sağladığından, bu modellerin Türkçe matematik sorularındaki davranışının ölçülmesi pratik bir değer taşımaktadır.");
P("Bu projenin amacı, 8 GB ekran kartı belleğine sahip bir dizüstü bilgisayarda yerel olarak çalışan 4–9 milyar parametreli açık kaynaklı modellerle Türkçe matematik sorularını çözen ve üretilen cevabın doğruluğunu modelden bağımsız yöntemlerle denetleyen bir sistem geliştirmektir. Çalışma iki araştırma sorusuna sayısal bir cevap aramaktadır: (1) Hangi model ve çözüm yöntemi kombinasyonu Türkçe matematik sorularında en doğru sonucu vermektedir? (2) Modelden bağımsız bir doğrulama katmanı doğru ve yanlış cevapları birbirinden ayırabilmekte ve “emin değilim” demesi gereken durumları tanıyabilmekte midir?");
P("Çalışmanın özgün yönleri şunlardır: literatürdeki beş çözüm yöntemi aynı Türkçe test seti ve aynı koşullarda karşılaştırılmıştır; doğrulama, modelin kendisine sorulmadan kod çalıştırma, iki bağımsız çözümün uzlaşması ve cevabın soruya geri konması ile yapılmaktadır; sorular model sonuçlarından bağımsız bir kuralla beş zorluk seviyesine ayrılmıştır; standart ve gayriresmî yazılmış sorular ayrı ayrı değerlendirilmiştir ve sistemin eksik ya da çelişkili soruları tanıma yeteneği ölçülmektedir.");
P("Raporun ikinci bölümünde dil modellerinin matematiksel temelleri, literatürdeki matematik veri kümeleri, çözüm ve doğrulama yöntemleri formülleri ve örnekleriyle incelenmekte; çalışmaların bildirdiği sonuçlar karşılaştırılmakta ve bu projede kullanılan yöntemlerin seçim gerekçeleri açıklanmaktadır. Üçüncü bölümde kullanılan donanım, modeller, veri kümeleri, çözüm yöntemleri, doğrulama katmanı ve değerlendirme ölçütleri açıklanmaktadır. Dördüncü bölümde pilot deneyin bulguları sunulmakta ve Bölüm 4.8’de literatürle karşılaştırılarak tartışılmaktadır. Beşinci bölümde sonuçlar özetlenmekte ve sonraki çalışmalar için öneriler verilmektedir.");

// ======================================================================
// 2. KAYNAK ARAŞTIRMASI
// ======================================================================
H1("KAYNAK ARAŞTIRMASI");
P("Bu bölümde büyük dil modelleriyle matematik sorusu çözme ve üretilen cevabı doğrulama üzerine yapılmış çalışmalar incelenmektedir. Yöntemlerin yalnızca ne yaptığını değil nasıl çalıştığını göstermek amacıyla her yöntem dört adımda ele alınmıştır: yöntemin temel fikri, formüllerle tanımı, bir fonksiyon ya da denklem sorusu üzerinde sayısal örnek ve özgün çalışmada hangi model ve veri kümesiyle hangi sonucun bildirildiği. Örneklerde sıkça “f(x) = x² + 3x + 5 ise f(4) kaçtır?” sorusu kullanılmıştır; bu sorunun doğru cevabı 4² + 3·4 + 5 = 16 + 12 + 5 = 33’tür. Bölümün sonunda incelenen çalışmaların sonuçları toplu olarak karşılaştırılmış ve bu projede hangi yöntemlerin neden seçildiği açıklanmıştır.");

H2("Dil Modellerinin Matematiksel Temelleri");
H3("Dil modeli bir olasılık modelidir");
P("Bir dil modeli metni ~token~ adı verilen küçük parçalara (kelime ya da kelime parçası) ayırarak işler. Model, kendisine verilen metne bakarak bir sonraki token’ın ne olacağını tahmin eder; ancak bu tahmin tek bir kesin cevap değil, sözlükteki her token için bir olasılıktır. Örneğin “4’ün karesi” metninden sonra “16” token’ına yüksek, “17” token’ına düşük olasılık verilir. Uzun bir cevap ise bu tahminin tekrar tekrar yapılmasıyla, yani her yeni token’ın öncekilere eklenip bir sonrakinin tahmin edilmesiyle üretilir (Wei ve ark., 2022). Bu işlem Eşitlik 2.1 ile ifade edilir:");
DENKLEM("p_θ(y | x) = ∏ₜ₌₁ᵀ p_θ(yₜ | x, y₁, …, yₜ₋₁)");
P("Burada x modele verilen soru, y = (y₁, …, y_T) modelin ürettiği T token’lık cevap, θ ise modelin eğitim sırasında öğrendiği milyarlarca parametrenin tamamıdır. ∏ sembolü çarpım anlamına gelir: bütün cevabın olasılığı, her token’ın kendisinden öncekilere bağlı olasılıklarının çarpımıdır. Bu yapının önemli bir sonucu vardır: model bir kez yanlış bir token yazdığında (örneğin 3·4 = 15) sonraki bütün token’lar bu yanlış bilgiye dayanarak üretilir.");
H3("Olasılıkların hesaplanması ve sıcaklık");
P("Model her adımda sözlükteki her token j için z_j adı verilen ham bir puan (~logit~) üretir. Toplamları 1 olan olasılıklar softmax fonksiyonuyla elde edilir (Eşitlik 2.2). Burada |V| sözlükteki token sayısı, τ (tau) ise sıcaklık (~temperature~) parametresidir:");
DENKLEM("p(j) = exp(z_j / τ) / Σₖ₌₁^|V| exp(z_k / τ)");
P("Sıcaklığın etkisini bir örnekle görmek için modelin bir sonraki token için üç aday düşündüğü varsayılsın: “33”, “29” ve “35”; ham puanları sırasıyla 2.0, 1.0 ve 0.1 olsun. Çizelge 2.1 farklı sıcaklıklarda softmax sonucunu göstermektedir. τ küçüldükçe olasılık en yüksek puanlı adayda toplanır; τ büyüdükçe dağılım düzleşir ve düşük puanlı adayların da seçilme şansı artar.");
CIZELGE("Sıcaklık parametresinin softmax olasılıklarına etkisi", ["Sıcaklık (τ)", "p(“33”)", "p(“29”)", "p(“35”)", "Yorum"], [
  ["0.5", "0.864", "0.117", "0.019", "Keskin: neredeyse her zaman “33”"],
  ["1.0", "0.659", "0.242", "0.099", "Dengeli"],
  ["2.0", "0.502", "0.304", "0.194", "Düz: çeşitli adaylar seçilebilir"],
], [1.1, 0.9, 0.9, 0.9, 2.6]);
P("Olasılıklar hesaplandıktan sonra token iki şekilde seçilebilir. Açgözlü kod çözmede (~greedy decoding~) her adımda en yüksek olasılıklı token seçilir (Eşitlik 2.3); bu yöntem aynı girdi için her zaman aynı cevabı üretir ve τ = 0 ayarına karşılık gelir. Örneklemede (~sampling~) ise token olasılığıyla orantılı olarak rastgele seçilir; örneğin τ = 1’de “29” token’ı her 100 denemenin yaklaşık 24’ünde seçilir. Bu projede deneylerin tekrarlanabilir olması için sıcaklık 0 alınmış, farklı çözüm yollarına ihtiyaç duyan öz-tutarlılık yönteminde ise 0.7 kullanılmıştır (Bölüm 3.3).");
DENKLEM("yₜ = arg maxⱼ p(j)");
H3("Yönlendirme ve az örnekli öğrenme");
P("Büyük dil modelleri yeniden eğitilmeden, yalnızca girdinin değiştirilmesiyle farklı görevlere uyarlanabilir. Az örnekli yönlendirmede (~few-shot prompting~) modele önce k adet çözülmüş örnek (x₁, y₁), …, (x_k, y_k), ardından yeni soru x verilir. Model bu örneklerdeki kalıbı fark ederek yeni soruyu aynı biçimde cevaplar; parametreler (θ) değişmez. Örnek verilmeden yalnızca talimatla yapılan yönlendirmeye ise sıfır örnekli (~zero-shot~) yönlendirme denir. Bu bölümde incelenen çözüm yöntemlerinin çoğu, prompt’un içeriğini ya da çıktının üretilme ve kullanılma biçimini değiştirerek çalışır.");

H2("Matematik Problemi Veri Kümeleri");
P("Matematiksel akıl yürütme üzerine yapılan çalışmalar, sonuçlarını büyük ölçüde ortak veri kümeleri üzerinde raporlamaktadır. Bu veri kümelerinin bilinmesi, literatürdeki sonuçların hangi tür sorular için geçerli olduğunu anlamak açısından önemlidir. Çizelge 2.2’de bu bölümde adı geçen başlıca veri kümeleri ve bu projedeki kullanımları özetlenmiştir.");
CIZELGE("Literatürde kullanılan başlıca matematik veri kümeleri", ["Veri kümesi", "Kaynak", "Büyüklük", "İçerik", "Bu projede"], [
  ["GSM8K", "Cobbe ve ark., 2021", "≈8,500 (1,319 test)", "İlkokul düzeyi, 2–8 adımlı sözel problemler", "Türkçe sürümü kullanıldı"],
  ["gsm8k_tr-v0.2", "Anonymous, 2026a", "1,317 test", "GSM8K’nin insan denetimli Türkçe çevirisi", "Sözel soruların kaynağı"],
  ["MATH", "Hendrycks ve ark., 2021", "12,500", "Lise ve yarışma düzeyi; 7 konu, 5 zorluk seviyesi", "Denklem sorusu kaynaklarından biri"],
  ["SVAMP", "Patel ve ark., 2021", "1,000", "Küçük değişikliklerle sağlamlık sınaması yapılan basit problemler", "Kullanılmadı"],
  ["MultiArith", "Roy ve Roth, 2015", "600", "Çok adımlı basit aritmetik problemleri", "Kullanılmadı"],
  ["AQuA", "Ling ve ark., 2017", "≈100,000 (254 test)", "Beş şıklı cebir problemleri", "Kullanılmadı"],
], [1.15, 1.35, 1.1, 2.3, 1.4]);
P("Bu veri kümelerinin neredeyse tamamı İngilizcedir ve literatürdeki sonuçlar çoğunlukla bulut üzerinde çalışan, yüz milyarlarca parametreli modellerle elde edilmiştir. Türkçe sorular için kullanılabilecek kaynaklar ise genellikle İngilizce kümelerin çevirisidir; çeviri sırasında birim, sayı biçimi ya da anlam kaybı oluşabilmektedir (Bölüm 4.5). Bu durum, literatürdeki yöntemlerin Türkçe sorular ve küçük yerel modeller için ayrıca sınanması gerektiğini göstermektedir.");

H2("Matematik Sorusu Çözme Yöntemleri");
P("Bu bölümdeki yöntemlerin çoğu modelin parametrelerini değiştirmez; yalnızca modelden nasıl çıktı istendiğini ve bu çıktının nasıl kullanıldığını değiştirir. Şekil 2.1, yöntemlerin dördünün yapısını karşılaştırmalı olarak göstermektedir: girdiden doğrudan cevap üretme, düşünce zinciri, birden fazla düşünce zinciri üzerinden oylama ve düşünce ağacı (Yao ve ark., 2023a).");
SEKIL(path.join(SEKIL_DIR, "lit_tot.png"), "Doğrudan cevap (IO), düşünce zinciri (CoT), öz-tutarlılık (CoT-SC) ve düşünce ağacı (ToT) yaklaşımlarının yapısı (Yao ve ark., 2023a; MIT lisanslı resmi kod deposundan alınmıştır)", 540);
H3("Düşünce zinciri");
P("**Temel fikir.** Bir insan “f(4) kaçtır?” sorusunu çözerken önce 4’ün karesini, sonra 3·4’ü hesaplar ve en son toplar. Düşünce zinciri (~chain-of-thought~, CoT) yöntemi modelin de cevabı doğrudan söylemek yerine bu ara adımları yazmasını sağlar. Bunun için prompt’taki örneklere yalnızca soru ve cevap değil, cevaba giden ara adımlar da eklenir; model bu kalıbı taklit ederek yeni soruda da önce adımlarını yazar (Wei ve ark., 2022).");
P("**Matematiksel tanım.** Düşünce zincirinde prompt’taki (P) her örnek soru, ara adımlar ve cevaptan oluşan bir üçlüdür. Model yeni soru için önce bir akıl yürütme yolu r, ardından bu yola dayanarak cevap y üretir. Olasılık kuralı gereği bu iki aşamalı üretim Eşitlik 2.4 ile yazılır:");
DENKLEM("p_θ(r, y | P, x) = p_θ(r | P, x) · p_θ(y | P, x, r)");
P("Birinci çarpan modelin hangi ara adımları yazacağını, ikinci çarpan ise bu adımlar verildiğinde hangi cevaba ulaşacağını belirler. Cevap token’ları üretilirken r de girdinin bir parçası olduğu için model, “16 + 12 + 5” gibi kendi yazdığı ara sonuçları okuyarak cevabı oluşturur.");
P("**Örnek.** Prompt’a “Soru: g(x) = 2x + 1 ise g(3) kaçtır? Çözüm: x yerine 3 yazılır. 2·3 = 6, 6 + 1 = 7. Cevap: 7” örneği konulmuş olsun. Yeni soru verildiğinde model aynı kalıpla “x yerine 4 yazılır. 4² = 16, 3·4 = 12, 16 + 12 + 5 = 33. Cevap: 33” üretir. Standart yönlendirmede ise model hiçbir ara adım yazmadan sayıyı tek bir tahminle bulmak zorunda kalır.");
P("**Bildirilen sonuçlar ve sınırlılıklar.** 540 milyar parametreli PaLM modeline yalnızca sekiz düşünce zinciri örneği verildiğinde GSM8K veri kümesinde dönemin en iyi sonucu elde edilmiş ve ince ayar yapılmış, doğrulayıcı kullanan GPT-3 bile geride bırakılmıştır (Wei ve ark., 2022). Aynı modelin GSM8K doğruluğu standart yönlendirmede %17.9 iken düşünce zinciriyle %58.1’e yükselmiştir (Kojima ve ark., 2022). Wei ve ark. (2022) bu yeteneğin yalnızca yeterince büyük modellerde ortaya çıktığını, küçük modellerde ara adımların akıcı görünse de mantıksız olabildiğini bildirmiştir. Ayrıca Eşitlik 2.4’teki yapı gereği yanlış bir ara adım doğrudan cevaba taşınır.");
H3("Sıfır örnekli düşünce zinciri");
P("**Temel fikir.** Düşünce zinciri her görev için özenle hazırlanmış örnekler gerektirir. Kojima ve ark. (2022) hiç örnek vermeden sorunun sonuna yalnızca “~Let’s think step by step~” (adım adım düşünelim) ifadesini eklemenin de modelin ara adımlar yazmasını sağladığını göstermiştir.");
P("**Matematiksel tanım.** Yöntem iki aşamalıdır (Eşitlik 2.5). Birinci aşamada soru x’in sonuna tetikleyici cümle κ₁ eklenir ve model bir akıl yürütme r üretir. İkinci aşamada soru, tetikleyici ve akıl yürütme art arda eklenir (⊕), sonuna “Dolayısıyla cevap (rakamla)” gibi bir cevap çıkarma cümlesi κ₂ konur ve model final cevabı yazar. İkinci aşamanın amacı uzun bir metnin içinden cevabı temiz biçimde çekmektir. Bu projede aynı amaç, modelden cevabı \\boxed{} içine yazmasının istenmesiyle tek aşamada sağlanmıştır (Bölüm 3.3).");
DENKLEM("r ∼ p_θ(· | x ⊕ κ₁),    ŷ ∼ p_θ(· | x ⊕ κ₁ ⊕ r ⊕ κ₂)");
P("**Bildirilen sonuçlar ve sınırlılıklar.** InstructGPT modelinde MultiArith doğruluğu %17.7’den %78.7’ye, GSM8K doğruluğu %10.4’ten %40.7’ye çıkmıştır (Kojima ve ark., 2022). Yöntem az örnekli düşünce zincirinin gerisinde kalır ve kullanılan tetikleyici cümleye duyarlıdır. Hiçbir örnek hazırlığı gerektirmediği için bir sistemin başlangıç performansını ölçmekte kullanışlıdır; bu projedeki cot yöntemi bu yaklaşımın Türkçe uyarlamasıdır.");
H3("Öz-tutarlılık");
P("**Temel fikir.** Düşünce zinciri açgözlü kod çözmeyle tek bir akıl yürütme yolu üretir; bu yolda bir hata varsa cevap yanlış olur. Öz-tutarlılık (~self-consistency~) aynı soruyu sıfırdan büyük bir sıcaklıkla birden fazla kez çözdürür ve en çok tekrar eden cevabı seçer. Dayandığı sezgi şudur: bir problemin birçok farklı doğru çözüm yolu vardır ve hepsi aynı cevaba çıkar; yanlış yollar ise genellikle farklı yanlış cevaplara dağılır (Wang ve ark., 2023).");
P("**Matematiksel tanım.** Bir cevabın olasılığı, o cevaba götüren tüm akıl yürütme yollarının olasılıklarının toplamıdır; yani r üzerinden marjinalleştirme yapılır. Olası tüm yolları saymak imkânsız olduğundan bu toplam, modelden örneklenen m adet yol ile yaklaşık olarak hesaplanır (Eşitlik 2.6). Final cevap en çok oy alan cevaptır ve oy oranı doğal bir güven ölçüsü verir (Eşitlik 2.7). Burada 𝟙(A), A doğruysa 1, yanlışsa 0 değerini alan gösterge fonksiyonudur.");
DENKLEM("p(a | x) = Σ_r p_θ(r, a | x) ≈ (1/m) Σᵢ₌₁ᵐ 𝟙(aᵢ = a)");
DENKLEM("â = arg maxₐ Σᵢ₌₁ᵐ 𝟙(aᵢ = a),    güven = (1/m) Σᵢ₌₁ᵐ 𝟙(aᵢ = â)");
P("**Örnek.** f(4) sorusu τ = 0.7 ile m = 5 kez çözdürülsün (Çizelge 2.3). 33 cevabı 3 oy, 29 ve 35 cevapları birer oy almıştır. Eşitlik 2.7’ye göre â = 33 seçilir ve güven 3/5 = 0.6 olur. Yanlış cevapların her biri farklı bir hatadan kaynaklandığı için oyları bölünmüştür.");
CIZELGE("Öz-tutarlılık yönteminde beş örnek çözüm ve oylama", ["Yol", "Akıl yürütme (özet)", "Cevap"], [
  ["1", "4² = 16, 3·4 = 12, 16 + 12 + 5", "33"],
  ["2", "16 + 12 = 28, 28 + 5", "33"],
  ["3", "4² = 16, 3·4 = 8 (hata), 16 + 8 + 5", "29"],
  ["4", "x(x + 3) + 5 = 4·7 + 5", "33"],
  ["5", "x² yerine 2x (hata): 8 + 12 + 5 = 25, sonra +10 (hata)", "35"],
], [0.6, 4.4, 0.8]);
P("**Neden işe yarar?** Her çözüm yolunun birbirinden bağımsız olarak p olasılığıyla doğru olduğu basit bir model kurulsun. m yol içinde doğru cevabın salt çoğunluğu alma olasılığı binom dağılımıyla Eşitlik 2.8’deki gibi hesaplanır. p = 0.6 için tek çözümle başarı 0.60 iken m = 5’te 0.683’e, m = 9’da 0.733’e ve m = 15’te 0.787’ye çıkar. Buna karşılık m = 3’te olasılık yalnızca 0.648’dir; yani az sayıda örnekle beklenen kazanç küçüktür. Gerçek çözüm yolları tam olarak bağımsız olmadığından bu hesap yalnızca yöntemin sezgisini göstermektedir.");
DENKLEM("P(çoğunluk doğru) = Σ_{k > m/2} C(m, k) · pᵏ · (1 − p)ᵐ⁻ᵏ");
P("**Bildirilen sonuçlar ve sınırlılıklar.** Wang ve ark. (2023) dört farklı modelde soru başına 40 yol örneklemiş ve yöntem, düşünce zincirine göre GSM8K’de %17.9, SVAMP’ta %11.0, AQuA’da %12.2, StrategyQA’da %6.4 ve ARC-challenge’da %3.9 mutlak kazanç sağlamıştır. Model olasılıklarıyla ağırlıklandırılmış oylamanın basit çoğunluk oylamasına yakın sonuç verdiği görülmüştür. Yöntemin bedeli m kat hesaplamadır; ayrıca oylama için cevabın sayı ya da şık gibi karşılaştırılabilir biçimde olması gerekir.");
H3("Programla çözme (PAL)");
P("**Temel fikir.** Dil modelleri sayıları da token olarak işler; “16 + 12 + 5” işlemini bir hesap makinesi gibi değil, gördüğü örneklere dayanarak bir sonraki token’ı tahmin ederek yapar. Bu nedenle plan doğru olsa bile hesap yanlış çıkabilir. Program destekli dil modeli (~Program-Aided Language Model~, PAL) bu iki işi ayırır: model problemi okuyup çözüm adımlarını bir Python programı olarak yazar, hesabı ise Python yorumlayıcısı yapar (Gao ve ark., 2023).");
P("**Matematiksel tanım.** Prompt’taki örneklerde (P_kod) her sorunun çözümü kod olarak verilir. Model yeni soru için bir program z üretir ve cevap bu programın çalıştırılmasıyla elde edilir (Eşitlik 2.9). Exec(z) adımı deterministiktir: aynı program her zaman aynı sonucu verir. Hatanın kaynağını iki parçaya ayırmak faydalıdır (Eşitlik 2.10): düşünce zincirinde her iki çarpan da modele bağlıdır; PAL’de ise ikinci çarpan, program doğru yazıldığı sürece pratikte 1’e eşittir.");
DENKLEM("z ∼ p_θ(· | P_kod, x),    ŷ = Exec(z)");
DENKLEM("P(doğru cevap) = P(doğru plan) · P(doğru hesap | doğru plan)");
P("**Örnek.** “fx fonksiyonu x^2 + 3X + 5’tir, f(4) kaçtır?” sorusu için model “def f(x): return x**2 + 3*x + 5” ve “cevap = f(4)” programını üretir; yorumlayıcı 33 sonucunu verir. Bu örnekte modelin görevi yalnızca gayriresmî yazımı (“fx”, “3X”, “^”) doğru bir Python ifadesine çevirmektir. Şekil 2.2 özgün çalışmadaki örneği göstermektedir: düşünce zinciri adımları doğru kursa da hesapta hata yaparken PAL aynı adımları değişkenlere atayarak doğru sonuca ulaşmaktadır.");
SEKIL(path.join(SEKIL_DIR, "lit_pal.png"), "Düşünce zinciri ile programla çözmenin karşılaştırılması (Gao ve ark., 2023; Apache 2.0 lisanslı resmi kod deposundan alınmıştır)", 500);
P("**Bildirilen sonuçlar ve sınırlılıklar.** PAL, Codex modeliyle GSM8K’de az örnekli ayarda dönemin en iyi sonucunu elde etmiş ve düşünce zinciri kullanan PaLM-540B’yi mutlak %15 farkla geçmiştir; yöntem matematiksel, sembolik ve algoritmik toplam 13 görevde sınanmıştır (Gao ve ark., 2023). Benzer şekilde ReAct çalışması da modelin dış araçlarla etkileşime girmesinin yalnızca iç bilgiye dayanan akıl yürütmeye göre halüsinasyonu azalttığını göstermiştir (Yao ve ark., 2023b). PAL’in sınırlılığı planın kendisinin hatalı olabilmesidir: model formülü yanlış koda dökerse yorumlayıcı yanlış sonucu kusursuz biçimde hesaplar.");
H3("Araç destekli akıl yürütme (ToRA)");
P("**Temel fikir.** PAL tüm çözümü tek seferde kod olarak yazar. ToRA (~Tool-Integrated Reasoning Agent~) ise doğal dil açıklaması ile kod yazmayı dönüşümlü yapar: model önce ne yapacağını açıklar, sonra bu adım için kod yazar, kodun çıktısını okur ve buna göre devam eder (Gou ve ark., 2024).");
P("**Matematiksel tanım.** Bir çözüm, adımları biriktiren bir yörünge τ olarak üretilir. i’inci turda model o ana kadarki yörüngeye bakarak bir açıklama rᵢ ve bir program aᵢ üretir; program bir araçla (örneğin Python ve SymPy) çalıştırılır, çıktı oᵢ elde edilir ve üç parça yörüngeye eklenir (Eşitlik 2.11). Döngü model final cevabı yazana kadar sürer. ToRA modelleri yalnızca prompt ile değil eğitimle elde edilmiştir: güçlü bir modelle üretilen ve doğru cevaba ulaşan araç kullanım yörüngeleri toplanmış, açık kaynaklı modeller bu yörüngeleri taklit edecek şekilde ince ayardan geçirilmiştir.");
DENKLEM("(rᵢ, aᵢ) ∼ p_θ(· | x, τᵢ₋₁),    oᵢ = E(aᵢ),    τᵢ = τᵢ₋₁ ⊕ rᵢ ⊕ aᵢ ⊕ oᵢ");
P("**Örnek.** “f(x) = x² + 3x + 5 ve f(a) = 15 ise a’nın alabileceği değerler nelerdir?” sorusunda model önce “f(a) = 15 denklemini SymPy ile çözelim” açıklamasını, ardından “solve(a**2 + 3*a + 5 - 15, a)” kodunu yazar. Araç “[-5, 2]” çıktısını döndürür ve model “a = −5 veya a = 2” yazarak bitirir. Model a² + 3a − 10 = 0 denklemini çarpanlarına ayırmayı kendisi yapmak zorunda kalmamıştır. Şekil 2.3 özgün çalışmada üç akıl yürütme biçimini karşılaştırmaktadır.");
SEKIL(path.join(SEKIL_DIR, "lit_tora.png"), "Doğal dil tabanlı (a), program tabanlı (b) ve araç destekli (c) akıl yürütme biçimleri (Gou ve ark., 2024; MIT lisanslı resmi kod deposundan alınmıştır)", 520);
P("**Bildirilen sonuçlar ve sınırlılıklar.** ToRA modelleri 10 matematik veri kümesinde açık kaynaklı modelleri ortalama %13–19 mutlak farkla geçmiştir. ToRA-7B, yarışma düzeyindeki MATH veri kümesinde %44.6 doğruluğa ulaşarak dönemin en iyi açık kaynaklı modeli WizardMath-70B’yi %22 mutlak farkla geride bırakmış; ToRA-Code-34B ise MATH’te %50’yi aşan ilk açık kaynaklı model olmuştur (Gou ve ark., 2024). Yöntemin bedeli eğitim verisi hazırlama ve ince ayar maliyetidir.");
H3("Kolaydan zora yönlendirme ve düşünce ağacı");
P("**Kolaydan zora yönlendirme** (~least-to-most prompting~) soruyu önce daha kolay alt sorulara ayırır, sonra alt soruları sırayla çözer ve her alt sorunun cevabını bir sonrakine girdi olarak aktarır (Zhou ve ark., 2023). Örneğin “f(x) = 2x + 1 ve g(x) = x² ise g(f(3)) kaçtır?” sorusu q₁ = “f(3) kaçtır?” ve q₂ = “g(f(3)) kaçtır?” alt sorularına ayrılır; önce f(3) = 7, ardından g(7) = 49 bulunur. Yöntem, prompt’ta görülenden daha zor problemlere genelleme yapabilmiş; code-davinci-002 modeli SCAN veri kümesini yalnızca 14 örnekle en az %99 doğrulukla çözerken düşünce zinciriyle doğruluk %16’da kalmıştır (Zhou ve ark., 2023). Başarı ayrıştırma aşamasına bağlıdır: yanlış ya da eksik alt sorular üretilirse ikinci aşama doğru sonuca ulaşamaz.");
P("**Düşünce ağacı** (~Tree of Thoughts~, ToT) problemi bir arama problemi olarak ele alır: her ara adım bir ağaçtaki düğüm gibidir; model her düğümden k farklı devam önerir, bu önerileri yine kendisi “kesin / muhtemel / imkânsız” şeklinde puanlar, umut vadeden dallarda ilerler ve umutsuz dalları bırakır (Yao ve ark., 2023a). Genişlik öncelikli aramada her adımda en yüksek puanlı b durum tutulur. Dört sayı ve dört işlemle 24’e ulaşılması gereken 24 Oyunu’nda düşünce zinciri kullanan GPT-4 görevlerin yalnızca %4’ünü çözebilirken düşünce ağacı %74 başarıya ulaşmıştır. Bedeli, her adımda k aday üretip her birini ayrıca değerlendirmek gerektiğinden tek bir soru için onlarca model çağrısıdır; bu nedenle arama gerektirmeyen fonksiyon değeri sorularında maliyetine değecek bir kazanç sağlamaz.");
H3("Çözüm yöntemlerinin karşılaştırılması");
P("İncelenen yöntemler Çizelge 2.4’te ek eğitim gereksinimi, hesabı kimin yaptığı ve kaç model çağrısı gerektirdiği açısından karşılaştırılmıştır. Çizelgede m örnek sayısını, n alt soru sayısını, d arama derinliğini, b ışın genişliğini ve k aday düşünce sayısını göstermektedir.");
CIZELGE("Matematik sorusu çözme yöntemlerinin karşılaştırılması", ["Yöntem", "Ek eğitim", "Hesabı kim yapar?", "Model çağrısı", "Temel eşitlik"], [
  ["Düşünce zinciri (Wei ve ark., 2022)", "Yok", "Model", "1", "2.4"],
  ["Sıfır örnekli CoT (Kojima ve ark., 2022)", "Yok", "Model", "1–2", "2.5"],
  ["Öz-tutarlılık (Wang ve ark., 2023)", "Yok", "Model", "m", "2.6–2.7"],
  ["Kolaydan zora (Zhou ve ark., 2023)", "Yok", "Model", "1 + n", "—"],
  ["Düşünce ağacı (Yao ve ark., 2023a)", "Yok", "Model", "≈ d · b · k", "—"],
  ["PAL (Gao ve ark., 2023)", "Yok", "Python yorumlayıcı", "1 (+ kod çalıştırma)", "2.9–2.10"],
  ["ToRA (Gou ve ark., 2024)", "Var", "Model + SymPy", "Tur sayısı kadar", "2.11"],
], [2.6, 0.9, 1.5, 1.4, 1]);

H2("Cevap Doğrulama Yöntemleri");
P("Çözüm yöntemleri doğru cevaba ulaşma olasılığını artırsa da hatayı tamamen ortadan kaldırmaz. Doğrulama yöntemleri üretilmiş bir çözüme bakıp “bu doğru mu?” sorusunu cevaplar. Bu fikrin temelinde, bir çözümü kontrol etmenin genellikle onu sıfırdan üretmekten daha kolay olduğu düşüncesi yatar (Cobbe ve ark., 2021). Bu bölüm ek eğitim gerektiren yöntemlerden yalnızca prompt ya da kod ile uygulanabilen yöntemlere doğru ilerlemektedir.");
H3("En iyi-N seçimi ve eğitilmiş doğrulayıcılar");
P("Bir model soruyu tek denemede %30 olasılıkla doğru çözüyorsa, on denemede içlerinde en az bir doğru çözüm bulunma olasılığı çok daha yüksektir. Denemeler bağımsız ve her biri p olasılıkla doğruysa N aday içinde en az bir doğru çözüm bulunma olasılığı Eşitlik 2.12’deki gibidir; p = 0.3 için N = 5’te 0.832, N = 10’da 0.972’dir. Sorun bu doğru çözümü diğerleri arasından seçebilmektir. Cobbe ve ark. (2021) bu seçim için ayrı bir doğrulayıcı model V_φ eğitmeyi önermiştir; final cevap en yüksek puanı alan adaydır. Doğrulayıcının eğitim etiketleri, çözücünün ürettiği çözümlerin final cevabı gerçek cevapla karşılaştırılarak otomatik üretilir.");
DENKLEM("P(en az bir doğru) = 1 − (1 − p)ᴺ,    ŷ = arg maxᵢ V_φ(x, yᵢ)");
P("Örneğin çözücü dört aday üretsin (29, 33, 33, 35) ve doğrulayıcı bunlara 0.12, 0.91, 0.85 ve 0.05 puan versin; ikinci aday seçilir ve final cevap 33 olur. Bu yaklaşım GSM8K’de başarıyı belirgin şekilde artırmış ve veri arttıkça ince ayardan daha verimli ölçeklenmiştir: 6 milyar parametreli bir GPT-3 modeliyle yapılan doğrulama, ince ayar yapılmış 175 milyar parametreli bir modeli az farkla geçmiştir (Cobbe ve ark., 2021). Sınırlılık, etiketin yalnızca final cevaba bakılarak üretilmesidir: yanlış adımlarla tesadüfen doğru cevaba ulaşan bir çözüm de doğru etiketi alır.");
H3("Sonuç ve süreç ödül modelleri");
P("Bir öğretmen sınav kâğıdını yalnızca son cevaba bakarak ya da her satırı ayrı ayrı kontrol ederek değerlendirebilir. Sonuç ödül modeli (~Outcome Reward Model~, ORM) birinci yolu izler ve çözüm için tek bir puan üretir. Süreç ödül modeli (~Process Reward Model~, PRM) ise çözümü adımlara ayırır ve her adım için “bu adım doğru mu?” olasılığını tahmin eder; çözümün puanı adım olasılıklarının çarpımıdır (Eşitlik 2.13) (Lightman ve ark., 2024).");
DENKLEM("s_PRM = ∏ₜ₌₁ᵀ p_φ(t’inci adım doğru | x, adım₁, …, adımₜ)");
P("Dört adımlı bir çözümde (“x yerine 4 yaz”, “4² = 16”, “3·4 = 8”, “16 + 8 + 5 = 29”) PRM adımlara 0.99, 0.97, 0.35 ve 0.95 olasılık versin. Çözümün puanı 0.99 · 0.97 · 0.35 · 0.95 ≈ 0.32 olur: tek bir şüpheli adım bütün çözümün puanını düşürür ve PRM hatanın üçüncü adımda olduğunu da gösterir. Uesato ve ark. (2022), 70 milyar parametreli bir model üzerinde GSM8K’de yaptıkları çalışmada final cevap hatasını %16.8’den %12.7’ye, final cevabı doğru olduğu hâlde akıl yürütmesinde hata bulunan çözümlerin oranını (iz hatası) ise %14.0’dan %3.4’e düşürmüş; akıl yürütme hatalarını azaltmak için adım düzeyinde geri bildirim gerektiğini göstermiştir. Lightman ve ark. (2024), GPT-4 tabanlı modellerle süreç denetiminin MATH veri kümesinde sonuç denetimini belirgin şekilde geride bıraktığını ve MATH test kümesinin temsili bir alt kümesinde problemlerin %78’inin çözüldüğünü bildirmiştir. Bu çalışmada toplanan 800,000 adım etiketi PRM800K adıyla yayımlanmıştır (Şekil 2.4).");
SEKIL(path.join(SEKIL_DIR, "lit_prm.png"), "PRM800K veri kümesinin toplandığı adım düzeyinde etiketleme arayüzü (Lightman ve ark., 2024; MIT lisanslı resmi kod deposundan alınmıştır)", 540);
P("PRM’nin sınırlılığı, her adımın insanlar tarafından ayrı ayrı etiketlenmesinin sonuç etiketlerine göre çok daha pahalı olmasıdır. Ayrıca hem ORM hem de PRM ayrı bir modelin eğitilmesini gerektirir.");
H3("Öz-doğrulama");
P("Bir denklemi çözdükten sonra bulunan değer denkleme geri konarak kontrol edilir. Weng ve ark. (2023) dil modellerinin de bunu yapabildiğini göstermiştir: model önce soruyu ileri yönde çözerek K aday cevap üretir; geriye doğru doğrulama aşamasında her aday cevap koşul olarak soruya eklenir, sorudaki bir bilgi f ise X ile gizlenir. Model bu yeni soruyu J kez çözer ve her seferinde bir X̂ tahmini üretir. Adayın puanı, tahminlerin kaçının gizlenen gerçek değere eşit olduğudur (Eşitlik 2.14). Şekil 2.5 özgün çalışmadaki örneği göstermektedir.");
DENKLEM("Skor(c_k) = Σⱼ₌₁ᴶ 𝟙(X̂ⱼ = f),    ĉ = arg max_k Skor(c_k)");
SEKIL(path.join(SEKIL_DIR, "lit_oz_dogrulama.png"), "Öz-doğrulama yönteminde ileri akıl yürütme ve geriye doğru doğrulama aşamaları (Weng ve ark., 2023; Apache 2.0 lisanslı resmi kod deposundan alınmıştır)", 520);
P("f(4) sorusunda adaylar 33 ve 29 olsun; gizlenecek bilgi 4’tür. 33 için kurulan “f(X) = 33 ise X kaçtır?” sorusu x² + 3x − 28 = 0 denklemine ve X = 4 ya da X = −7 köklerine götürür; 4 gizlenen değerle eşleştiği için aday kabul edilir. 29 için kurulan x² + 3x − 24 = 0 denkleminin kökleri tam sayı değildir ve 4’e eşit çıkmaz. Örnek, ikinci dereceden denklemlerde geri çözümün birden fazla kök verebileceğini ve kontrolün “kökler arasında 4 var mı?” şeklinde yapılması gerektiğini de göstermektedir. Yöntem ek eğitim gerektirmeden GSM8K’de doğruluğu %60.8’den %65.1’e, SingleEq’te %91.01’den %93.40’a yükseltmiştir (Weng ve ark., 2023). Sınırlılığı geri çözümü de aynı modelin yapmasıdır: model her iki yönde de aynı hatayı yapabilir.");
H3("Doğrulama zinciri");
P("Uzun bir cevabın bütününü kontrol etmek zordur; cevaptaki iddiaları ayrı küçük sorular hâlinde kontrol etmek ise daha kolaydır. Doğrulama zinciri (~Chain-of-Verification~, CoVe) dört adımdan oluşur: model önce temel bir cevap üretir, ardından bu cevabı denetleyecek doğrulama sorularını planlar, bu soruları ayrı ayrı cevaplar ve son olarak tutarsızlıkları dikkate alarak düzeltilmiş bir final cevap yazar (Dhuliawala ve ark., 2023). Doğrulama soruları temel cevap görülmeden ayrı çağrılarda cevaplandığında (ayrıştırılmış varyant) modelin kendi önceki hatasını kopyalaması azalmaktadır. Şekil 2.6 bu adımları bir denklem sorusu üzerinde göstermektedir: “a = 5” taslak cevabı için sorulan “f(5) = 2·5 + 3 kaç eder?” sorusunun cevabı 13’tür; 13 ≠ 11 olduğu için tutarsızlık bulunur ve model denklemi yeniden kurarak a = 4 sonucuna ulaşır.");
SEKIL(path.join(SEKIL_DIR, "lit_cove.png"), "Doğrulama zincirinin dört adımı, bir fonksiyon sorusu üzerinde (Dhuliawala ve ark., 2023 temel alınarak çizilmiştir)", 540);
P("CoVe, Llama 65B modeliyle liste soruları, kapalı kitap soru cevaplama ve uzun metin üretimi görevlerinde halüsinasyonu azaltmış; modellerin basit doğrulama sorularını özgün sorudan daha yüksek doğrulukla cevaplayabildiği görülmüştür (Dhuliawala ve ark., 2023). Sınırlılığı, doğrulama sorularının da yine modelin kendi bilgisiyle cevaplanmasıdır; yazarlar doğrulama adımına dış araçlar eklenmesini doğal bir uzantı olarak önermektedir.");
H3("Kod çalıştırarak doğrulama");
P("Önceki doğrulama yöntemlerinin hepsinde kontrolü yine bir model yapar. Huang ve ark. (2024), GPT-3.5 ve GPT-4 gibi modellerle yaptıkları deneylerde dış bir geri bildirim olmadan dil modellerinin akıl yürütme hatalarını kendi kendine düzeltmekte zorlandığını, hatta bazı durumlarda düzeltme denemesinden sonra performansın düştüğünü göstermiştir. Matematikte ise modelden bağımsız bir dış kontrol mekanizması vardır: kodu çalıştırmak. PAL ve ToRA yaklaşımlarında üretilen kod aynı zamanda bir doğrulama aracı olarak kullanılabilir (Gao ve ark., 2023; Gou ve ark., 2024).");
P("Bu amaçla iki basit kontrol tanımlanabilir (Eşitlik 2.15). Uzlaşma kontrolünde model aynı soruyu hem doğal dille hem de kodla çözer; u göstergesi iki cevap aynıysa 1, farklıysa 0 değerini alır. İki bağımsız yöntemin aynı yanlış cevaba ulaşma olasılığı, tek bir yöntemin yanlış olma olasılığından genellikle çok daha düşüktür. Yerine koyma kontrolünde ise “f(a) = b ise a nedir?” türündeki sorularda bulunan â değeri fonksiyona geri konur ve fark çok küçük bir eşik ε’dan küçükse cevap kabul edilir. Bu, öz-doğrulama fikrinin modele değil yorumlayıcıya yaptırılan hâlidir.");
DENKLEM("u = 𝟙(ŷ_CoT = ŷ_PAL),    yerine koyma: |f(â) − b| < ε");
P("f(a) = 11 sorusunda model doğal dille 5, kodla 4 bulsun. u = 0 olur ve tutarsızlık anlaşılır. Yerine koyma kontrolünde f(5) = 13 ve |13 − 11| = 2 > ε olduğu için 5 reddedilir; f(4) = 11 olduğu için 4 kabul edilir. Bu kontrollerde hiçbir model yargısı kullanılmamıştır. Sınırlılık, kodun yalnızca hesabı denetlemesidir: model soruyu yanlış anlarsa (örneğin f(x) yerine f(x + 1) kurarsa) kod da yanlış soruyu çözer. Bu projenin doğrulama katmanı bu iki kontrole dayanmaktadır (Bölüm 3.4).");
H3("Tutarlılık ve çoklu model tabanlı doğrulama");
P("**SelfCheckGPT** modelin iç olasılıklarına ya da bir veri tabanına erişmeden yalnızca model çıktılarıyla çalışır: model bir bilgiyi gerçekten biliyorsa aynı soruya verdiği farklı cevaplar tutarlıdır, uydurduğu bir bilgide ise cevaplar birbirinden ayrışır (Manakul ve ark., 2023). Ana cevaptaki her cümle için ek örneklerin bu cümleyi destekleyip desteklemediği sorulur ve desteklenmeme oranı cümlenin şüphe puanı olarak kullanılır. Örneğin ana cevaptaki “3·4 = 8” cümlesi, dört ek örnekten üçünde 12 olarak hesaplanıyorsa şüphe puanı 0.75 olur. Yöntem, model bir yanlışı her örnekte tutarlı biçimde tekrarlıyorsa bunu yakalayamaz.");
P("**Çoklu ajan tartışmasında** birden fazla model örneği önce soruya bağımsız cevaplar üretir; sonraki her turda her ajan diğerlerinin cevaplarını ve gerekçelerini okuyarak kendi cevabını günceller ve birkaç tur sonunda ajanlar genellikle ortak bir cevapta buluşur (Du ve ark., 2024). Öz-tutarlılıktan farkı ajanların birbirinin gerekçesini görebilmesidir. Yaklaşım matematiksel akıl yürütmeyi ve olgusal doğruluğu geliştirmiş; bedeli ise ajan sayısı ile tur sayısının çarpımı kadar model çağrısıdır.");
P("**Hakem olarak dil modeli** yaklaşımında güçlü bir modele iki cevap gösterilip hangisinin daha iyi olduğu sorulur. GPT-4 gibi güçlü hakemlerin insan tercihleriyle %80’in üzerinde uyuştuğu, ancak cevapların sunulma sırasına (konum önyargısı) ve uzunluğuna karşı önyargılı olduğu ve matematik gibi karmaşık yargılarda hata yapabildiği gösterilmiştir (Zheng ve ark., 2023). Konum önyargısına karşı değerlendirme cevapların sırası değiştirilerek iki kez yapılmaktadır.");

H2("Güven Skoru ve Kalibrasyon");
P("Bir sistemin “emin değilim” diyebilmesi için güven skorunun anlamlı olması gerekir: sistem “%90 eminim” dediği soruların gerçekten yaklaşık %90’ını doğru cevaplamalıdır. Bu özelliğe kalibrasyon denir. Kadavath ve ark. (2022), 52 milyar parametreye kadar çeşitli boyutlardaki modellerden önce bir cevap önermesini, ardından bu cevabın doğru olup olmadığını “(A) Doğru / (B) Yanlış” seçenekleriyle değerlendirmesini istemiştir. Modelin “(A)” seçeneğine verdiği olasılık, cevabın doğru olma olasılığının bir tahmini olarak kullanılır (Eşitlik 2.16). Bu tahmin büyük modellerde umut verici kalibrasyon göstermiş, model aynı soruya kendi ürettiği başka cevapları da görebildiğinde iyileşmiş; ancak yeni görevlerde bozulabildiği de görülmüştür.");
DENKLEM("P(True) = p_θ(“(A)” | x, ŷ, “Önerilen cevap doğru mu?”)");
P("Kalibrasyonu ölçmek için en yaygın ölçüt beklenen kalibrasyon hatasıdır (~Expected Calibration Error~, ECE): tahminler güven değerlerine göre gruplara ayrılır ve her grubun ortalama güveni ile gerçek doğruluğu arasındaki fark, grubun büyüklüğüyle ağırlıklandırılarak toplanır (Guo ve ark., 2017). Bu projede kullanılan hesaplama biçimi Bölüm 3.5’te Eşitlik 3.4 ile verilmiştir. Bir diğer ölçüt olan Brier skoru, her tahminin güveni gᵢ ile gerçek sonucu cᵢ (doğru: 1, yanlış: 0) arasındaki karesel farkların ortalamasıdır (Eşitlik 2.17). Her iki ölçüt de 0’a yaklaştıkça güven skorları daha güvenilir demektir.");
DENKLEM("Brier = (1/n) Σᵢ₌₁ⁿ (gᵢ − cᵢ)²");
P("Örneğin “%75 eminim” denen 40 sorudan yalnızca 24’ü (%60) doğruysa sistem bu grupta kendine fazla güvenmektedir ve bu fark ECE’ye 0.40 · |0.75 − 0.60| = 0.06 katkı yapar. Bir matematik sorusu çözme sisteminde güven skoru birden fazla sinyalin birleşimiyle oluşturulabilir: öz-tutarlılık oy oranı (Eşitlik 2.7), doğal dil ve kod çözümünün uzlaşması (Eşitlik 2.15) ve P(True) tahmini (Eşitlik 2.16). Kalibrasyon yeni görevlerde bozulabildiği için kullanılan sistemin kalibrasyonu ayrıca ölçülmelidir (Kadavath ve ark., 2022).");

H2("Literatürde Bildirilen Sonuçların Karşılaştırılması");
P("İncelenen çalışmaların hangi model ve veri kümesi üzerinde hangi sonucu bildirdiği Çizelge 2.5’te toplu olarak verilmiştir. Çizelgede görüldüğü gibi sonuçların büyük çoğunluğu İngilizce sorularda ve yüz milyarlarca parametreli ya da bulut üzerinde çalışan modellerle elde edilmiştir; 4–9 milyar parametreli yerel modeller ve Türkçe sorular için doğrudan karşılaştırılabilir bir sonuç bulunmamaktadır.");
CIZELGE("İncelenen çalışmalarda kullanılan modeller, veri kümeleri ve bildirilen sonuçlar", ["Çalışma", "Yöntem", "Model", "Veri kümesi", "Bildirilen sonuç"], [
  ["Wei ve ark., 2022", "Düşünce zinciri (8 örnek)", "PaLM 540B", "GSM8K", "Dönemin en iyi sonucu; doğrulayıcılı GPT-3’ü geçti"],
  ["Kojima ve ark., 2022", "Sıfır örnekli CoT", "InstructGPT; PaLM 540B", "MultiArith, GSM8K", "MultiArith %17.7→78.7; GSM8K %10.4→40.7; PaLM GSM8K %17.9→58.1"],
  ["Wang ve ark., 2023", "Öz-tutarlılık (40 yol)", "PaLM 540B, GPT-3 dahil 4 model", "GSM8K, SVAMP, AQuA, StrategyQA, ARC-c", "CoT’ye göre +17.9, +11.0, +12.2, +6.4, +3.9 puan"],
  ["Gao ve ark., 2023", "PAL", "Codex", "GSM8K ve 12 görev", "CoT kullanan PaLM-540B’yi +15 puan geçti"],
  ["Gou ve ark., 2024", "ToRA (ince ayar)", "ToRA-7B, ToRA-Code-34B", "MATH ve 9 küme", "MATH %44.6 (7B), >%50 (34B); açık modellere göre +13–19 puan"],
  ["Zhou ve ark., 2023", "Kolaydan zora", "code-davinci-002", "SCAN", "≥%99 (CoT %16)"],
  ["Yao ve ark., 2023a", "Düşünce ağacı", "GPT-4", "24 Oyunu", "CoT %4 → ToT %74"],
  ["Cobbe ve ark., 2021", "Eğitilmiş doğrulayıcı", "GPT-3 6B / 175B", "GSM8K", "6B + doğrulayıcı ≈ 175B ince ayar"],
  ["Uesato ve ark., 2022", "Süreç / sonuç denetimi", "70B model", "GSM8K", "Final hata %16.8→12.7; iz hatası %14.0→3.4"],
  ["Lightman ve ark., 2024", "Süreç ödül modeli", "GPT-4 tabanlı", "MATH alt kümesi", "%78 çözüm; süreç > sonuç denetimi"],
  ["Weng ve ark., 2023", "Öz-doğrulama", "GPT-3 ailesi", "GSM8K, SingleEq", "%60.8→65.1; %91.01→93.40"],
  ["Dhuliawala ve ark., 2023", "Doğrulama zinciri", "Llama 65B", "Liste soruları, kapalı kitap QA", "Halüsinasyon azaldı"],
  ["Huang ve ark., 2024", "Dış geri bildirimsiz öz-düzeltme", "GPT-3.5, GPT-4", "GSM8K ve diğerleri", "Düzeltme sonrası performans düşebiliyor"],
  ["Kadavath ve ark., 2022", "P(True) öz-değerlendirme", "52B’ye kadar modeller", "Çeşitli görevler", "Büyük modellerde iyi kalibrasyon; yeni görevde bozulma"],
], [1.45, 1.35, 1.35, 1.4, 2]);
P("Doğrulama yöntemleri Çizelge 2.6’da ek eğitim gereksinimi ve kontrolü kimin yaptığı açısından karşılaştırılmıştır. En önemli ayrım, kontrolün bir model tarafından mı yoksa deterministik bir hesapla mı yapıldığıdır: model tabanlı kontroller esnektir ama modelin kendi hatalarını paylaşabilir; kod tabanlı kontroller ise yalnızca hesabı denetler ancak bu konuda kesindir (Huang ve ark., 2024; Gao ve ark., 2023).");
CIZELGE("Doğrulama yöntemlerinin karşılaştırılması", ["Yöntem", "Ek eğitim", "Kontrolü kim yapar?", "Neyi kontrol eder?"], [
  ["Eğitilmiş doğrulayıcı (Cobbe ve ark., 2021)", "Var", "Doğrulayıcı model", "Bütün çözüm"],
  ["ORM / PRM (Lightman ve ark., 2024)", "Var", "Ödül modeli", "Sonuç / her adım"],
  ["Öz-doğrulama (Weng ve ark., 2023)", "Yok", "Aynı model (ters yön)", "Cevabın tutarlılığı"],
  ["Doğrulama zinciri (Dhuliawala ve ark., 2023)", "Yok", "Aynı model (ayrı çağrılar)", "Ara iddialar"],
  ["Kod çalıştırma ve yerine koyma", "Yok", "Python yorumlayıcı", "Hesap ve denklem sonucu"],
  ["SelfCheckGPT (Manakul ve ark., 2023)", "Yok", "Örnekler arası karşılaştırma", "Cümle düzeyi tutarlılık"],
  ["Çoklu ajan tartışması (Du ve ark., 2024)", "Yok", "Birden fazla model örneği", "Ortak cevap"],
  ["P(True) ve ECE (Kadavath ve ark., 2022)", "Yok", "Aynı model / ölçüt", "Güvenin anlamlılığı"],
], [3, 0.9, 2, 1.8]);

H2("Literatürün Bu Projeye Yansıması");
P("Literatür incelemesi üç temel fikri öne çıkarmaktadır: ara adımları açık hâle getirmek (düşünce zinciri), birden fazla çözümü bir araya getirmek (öz-tutarlılık) ve hesabı modelden alıp yorumlayıcıya vermek (PAL, ToRA). Doğrulama tarafında ise Huang ve ark. (2024) bulgusu, modelin kendi cevabını değerlendirmesine dayanan yöntemler yerine modelden bağımsız dış kontrollerin tercih edilmesi gerektiğini göstermektedir. Bu projede yöntemler, 8 GB ekran kartı belleği kısıtı ve model eğitimi yapılmaması koşulu altında bu üç fikri ve dış doğrulamayı temsil edecek şekilde seçilmiştir (Çizelge 2.7).");
CIZELGE("İncelenen yöntemlerin bu projedeki karşılıkları", ["Literatürdeki yöntem", "Bu projedeki karşılığı", "Gerekçe"], [
  ["Doğrudan cevap", "zero_shot", "Temel çizgi; diğer yöntemlerin katkısını ölçmek için"],
  ["Düşünce zinciri, sıfır örnekli CoT", "cot (Türkçe “adım adım çöz” talimatı, cevap \\boxed{} içinde)", "Örnek hazırlığı gerektirmez, tek model çağrısıdır"],
  ["Öz-tutarlılık", "cot_sc (m = 3, τ = 0.7)", "Oy oranı aynı zamanda güven göstergesidir; m donanım nedeniyle küçük tutuldu"],
  ["PAL, ToRA", "pal (math, fractions, sympy; güvenli ortam; hatada tek düzeltme turu)", "Hesap hatasını ortadan kaldırır; ToRA’nın araç fikri eğitim gerektirmeden uygulandı"],
  ["Öz-doğrulama, kod ile doğrulama, P(True) ve ECE", "pal_dogrulama: uzlaşma, yerine koyma, güven skoru ve ECE ölçümü", "Kontrol modele değil yorumlayıcıya yaptırılır (Huang ve ark., 2024)"],
  ["Düşünce ağacı, kolaydan zora", "Kapsam dışı", "Soru başına onlarca çağrı; basit sorularda kazanç beklenmez"],
  ["Eğitilmiş doğrulayıcı, ORM / PRM, ToRA ince ayarı", "Kapsam dışı", "Model eğitimi ve adım etiketleri gerektirir"],
  ["Doğrulama zinciri, çoklu ajan, hakem model", "Kapsam dışı (çapraz model doğrulaması öneri olarak)", "Aynı modelin yargısına dayanır ya da çağrı maliyeti yüksektir"],
], [2.2, 2.6, 2.6]);
P("Çizelge 2.5’teki sonuçlar bu projenin beklentilerini de belirlemiştir: düşünce zincirinin doğrudan cevaba göre belirgin bir artış sağlaması, PAL’ın hesap hatalarını azaltması, öz-tutarlılığın doğruluğu az da olsa artırması ve oy oranının anlamlı bir güven göstergesi olması beklenmiştir. Bu beklentilerin küçük yerel modellerde ve Türkçe sorularda ne ölçüde gerçekleştiği Bölüm 4.8’de tartışılmaktadır.");
H2("Değerlendirmede Kullanılan İstatistiksel Yöntemler");
P("Küçük örneklemlerde ölçülen doğruluk oranının belirsizliğini ifade etmek için Wilson (1927) tarafından önerilen güven aralığı, oranın 0 ya da 1’e yakın olduğu durumlarda da güvenilir sonuç verdiği için tercih edilmiştir. Aynı sorular üzerinde iki sistemin doğruluk farkının anlamlılığını sınamak için ise yalnızca iki sistemden birinin doğru bildiği soruları dikkate alan McNemar (1947) testi kullanılmıştır.");

// ======================================================================
// 3. MATERYAL VE YÖNTEM
// ======================================================================
H1("MATERYAL VE YÖNTEM");
H2("Donanım, Yazılım ve Modeller");
P("Çalışmanın tamamı tek bir dizüstü bilgisayarda yürütülmüştür. Modeller, açık kaynaklı dil modellerini yerel olarak çalıştıran ve 11434 numaralı portta bir HTTP arayüzü sunan Ollama sunucusu üzerinden kullanılmıştır (Anonymous, 2026b). Yazılım Python ile geliştirilmiş; modele gönderilen her istek bu arayüz üzerinden yapılmıştır. Ekran kartı belleğinin 8 GB olması, çalıştırılabilecek modellerin boyutunu belirleyen asıl kısıttır. Ağırlıkları 16 bit ile saklanan 9 milyar parametreli bir model yaklaşık 18 GB bellek gerektirirken, ağırlıkların yaklaşık 4 bite indirildiği Q4 sıkıştırması ile 6–7 GB’a düşmekte ve belleğe sığmaktadır. Adil bir karşılaştırma için tüm modeller Ollama’nın varsayılan Q4 sürümleriyle kullanılmıştır.");
CIZELGE("Kullanılan donanım ve modeller", ["Bileşen", "Özellik"], [
  ["Ekran kartı", "NVIDIA RTX 4060 Laptop, 8 GB VRAM"],
  ["İşlemci / bellek", "AMD Ryzen 5 7640HS / 16 GB"],
  ["İşletim sistemi", "Windows 11"],
  ["Model sunucusu", "Ollama 0.40 (yerel HTTP arayüzü)"],
  ["Modeller (Q4)", "qwen3.5:4b (3.3 GB), qwen3.5:9b (6.5 GB), gemma4:e4b (6.6 GB)"],
  ["Yazılım", "Python 3.12, SymPy, pandas, matplotlib, FastAPI, pytest"],
], [1, 2.4]);
H2("Veri Kümeleri ve Test Setleri");
P("Tüm deneyler sabit test setleri üzerinde yapılmıştır. Sözel sorular, GSM8K’nin insan denetimli Türkçe sürümünün 1,317 soruluk test bölümünden seçilmiştir. Bu bölümdeki cevaplardan 10’unda sayı biçimi tutarsızdır (örneğin “276.000” binlik ayırıcıyla, “3.5” ondalık noktayla yazılmıştır); bu sorular otomatik olarak doğru yorumlanamadığı için seçim havuzundan çıkarılmıştır. Fonksiyon ve denklem soruları ise bu proje için yazılan bir üreticiyle oluşturulmuş, doğru cevapları elle değil SymPy ile hesaplanmıştır. Denklem sorularında tek çözüm olması garanti edilmiştir: ikinci derecede yalnızca tam olarak bir pozitif kökü olan denklemler kabul edilmiş, üçüncü derecede türevi her yerde pozitif olan (dolayısıyla tek gerçek köklü) polinomlar seçilmiştir. Tüm setler sabit bir tohum değeriyle üretildiğinden her çalıştırmada aynı dosya elde edilmektedir.");
CIZELGE("Test setleri", ["Set", "Soru sayısı", "İçerik", "Kullanım"], [
  ["Pilot", "100", "50 sözel, 30 fonksiyon değeri, 20 denklem (birinci ve ikinci derece)", "Pilot deney"],
  ["v2", "300", "Beş zorluk seviyesinin her birinde 30 sözel ve 30 üretilmiş soru; her seviyede yarısı gayriresmî yazım", "Zorluk deneyi"],
  ["Tuzak", "40", "Çözülemez sorular: tanımsız fonksiyon, gerçek kökü olmayan denklem, eksik bilgi, çelişki (her biri 10)", "Hatalı soru tanıma"],
], [0.8, 1, 3.6, 1.3]);
P("Gerçek kullanıcıların matematiği ders kitabındaki gibi yazmadığı göz önüne alınarak soruların bir kısmı gayriresmî yazılmıştır. Fonksiyon sorularında “f(x)” yerine “fx”, “x” yerine “X”, “x²” yerine “x^2” yazımı ve boşluksuz yazım kullanılmıştır. Sözel sorularda ise Türkçe karakterler kaldırılmış, tüm harfler küçültülmüş ve noktalama işaretleri silinmiştir; sayılar ve ondalık ayırıcıları korunmuştur.");
H3("Soru zorluğunun belirlenmesi");
P("Modellerin farklı zorluk seviyelerindeki başarısını karşılaştırabilmek için her soruya 1 ile 5 arasında bir zorluk değeri atanmıştır. Zorluğun modellerin sonuçlarından türetilmesi, aynı modellerin daha sonra bu zorluğa göre karşılaştırılmasını döngüsel hâle getireceğinden, zorluk yalnızca sorunun yapısından önceden tanımlanmış bir kuralla hesaplanmıştır. Üretilmiş sorularda zorluk Eşitlik 3.1 ile bulunur:");
DENKLEM("zorluk = min(5, tip tabanı + (derece − 1) + kesirli girdi)");
P("Burada tip tabanı değer hesaplama için 1, denklem çözme için 2, ters ve bileşke fonksiyon için 3, bileşke fonksiyon denklemi için 4’tür; derece çözülmesi gereken polinomun derecesidir; kesirli girdi, fonksiyona kesirli bir sayı konuyorsa 1, aksi hâlde 0’dır. Sözel sorularda zorluk, veri kümesindeki çözümün içerdiği işlem adımı sayısından belirlenmiştir: iki ve daha az adım 1, üç adım 2, dört adım 3, beş–altı adım 4, yedi ve daha fazla adım 5 olarak kabul edilmiştir. Kuralın geçerliliği pilot deney sonuçlarıyla sınanmış; sözel sorularda adım sayısı ile soruların çözülme oranı arasında Spearman sıra korelasyon katsayısı −0.37 bulunmuştur. Yüzde, kesir ve ondalık sayı içeren soruları bir seviye daha zor sayan ek bir kural da denenmiş, ancak ilişkiyi zayıflattığı (−0.33) için kurala dâhil edilmemiştir.");
CIZELGE("Zorluk seviyelerinin tanımı", ["Zorluk", "Sözel sorular", "Üretilmiş sorular"], [
  ["1", "En çok 2 çözüm adımı", "f(a), birinci derece"],
  ["2", "3 adım", "f(a) ikinci derece; f(a) = b, birinci derece"],
  ["3", "4 adım", "f(a) üçüncü derece; f(a) = b ikinci derece; f⁻¹(b)"],
  ["4", "5–6 adım", "f(a) = b üçüncü derece; (f∘g)(a); kesirli girdi ile f(a)"],
  ["5", "En az 7 adım", "f(g(a)) = b (pozitif kök)"],
], [0.8, 1.6, 3.6]);
H2("Çözüm Yöntemleri");
P("Literatürden alınan beş çözüm yöntemi uygulanmıştır (Çizelge 3.4). Yöntemlerin hiçbiri model eğitimi gerektirmez; tümü hazır bir modelin üzerine eklenen çalışma biçimleridir. Tüm modellere aynı prompt şablonları gönderilmiş ve modellerden nihai cevabı \\boxed{} içine yazmaları istenmiştir; böylece cevap, çözüm metnindeki çok sayıda sayı arasından güvenilir biçimde ayıklanabilmektedir. Deneylerde sıcaklık parametresi 0 alınarak her çalıştırmada aynı cevabın elde edilmesi sağlanmıştır. Yalnızca öz-tutarlılık yöntemi, farklı çözüm yolları üretebilmek için 0.7 sıcaklık ve her örnek için farklı bir tohum değeri kullanmaktadır. Kullanılan prompt şablonları EK-1’de verilmiştir.");
CIZELGE("Karşılaştırılan çözüm yöntemleri", ["Yöntem", "Açıklama", "Model çağrısı", "Dayanak"], [
  ["zero_shot", "Model yalnızca sayısal cevabı yazar; temel çizgi olarak kullanılır", "1", "—"],
  ["cot", "Model soruyu adım adım çözer ve her adımı yazar", "1", "Wei ve ark., 2022; Kojima ve ark., 2022"],
  ["cot_sc", "Düşünce zinciri 3 kez çalıştırılır, çoğunluk oyu alınır", "3", "Wang ve ark., 2023"],
  ["pal", "Model Python kodu yazar, kod güvenli ortamda çalışır", "1–2", "Gao ve ark., 2023"],
  ["pal_dogrulama", "cot ve pal birlikte çalışır; uzlaşma, yerine koyma ve güven skoru", "2–3", "Weng ve ark., 2023"],
], [1.2, 3.3, 0.9, 2]);
H2("Doğrulama Katmanı");
P("Doğrulama katmanının temel ilkesi, cevabın doğruluğunun modelin kendisine sorulmadan, modelden bağımsız kontrollerle denetlenmesidir (Huang ve ark., 2024). Sistemin bir soruyu işleme akışı Şekil 3.1’de gösterilmiştir.");
SEKIL(path.join(SEKIL_DIR, "akis_semasi.png"), "Sistemin bir soruyu çözme ve doğrulama akışı", 470);
H3("Kodun güvenli çalıştırılması");
P("PAL yönteminde modelin yazdığı kod güvenilmez kabul edilmiştir. Kod önce soyut sözdizimi ağacına (AST) çevrilerek denetlenir: yalnızca math, fractions ve sympy kütüphanelerinin kullanılmasına izin verilir; dosya, işletim sistemi ve ağ erişimi sağlayan modüller, eval ve exec gibi dinamik kod çalıştıran fonksiyonlar, Python’un iç yapısına erişen özel öznitelikler ve metni koda çeviren SymPy fonksiyonları reddedilir. Denetimi geçen kod ayrı bir işletim sistemi sürecinde, geçici bir klasörde ve 10 saniyelik zaman sınırı ile çalıştırılır; sonsuz döngüye giren bir kod yalnızca kendi sürecini kilitler. Kod hata verirse hata mesajı ve önceki kod modele geri verilerek kod bir kez düzelttirilir; bu düzeltme modelin kendi cevabını gözden geçirmesi değil, yorumlayıcıdan gelen dış bir geri bildirimdir.");
H3("Uzlaşma, yerine koyma ve final cevap");
P("Uzlaşma kontrolünde düşünce zinciri ile PAL cevaplarının göreli olarak 10⁻⁴’ten küçük bir farkla eşit olup olmadığına bakılır. Yerine koyma testi, üretilmiş sorularda bulunan cevabı soruya geri koyar: denklem sorularında f(â) değerinin hedef değere eşit olup olmadığı, fonksiyon değeri sorularında ise cevabın SymPy ile hesaplanan değerle aynı olup olmadığı kontrol edilir. İki yöntem uzlaşırsa ortak cevap seçilir; uzlaşmazsa yerine koyma testini geçen cevap, o da yoksa düşünce zinciri cevabı seçilir. Pilot deneyde anlaşmazlık durumlarında düşünce zincirinin PAL’dan çok daha sık haklı çıkması üzerine (Bölüm 4.4) bu öncelik sırası belirlenmiştir.");
H3("Güven skoru");
P("Her cevap için kural tabanlı bir güven etiketi (yüksek, orta, düşük) ve kalibrasyon ölçümünde kullanılan 0–1 aralığında sayısal bir skor üretilmiştir. Sayısal skor Eşitlik 3.2 ile hesaplanır:");
DENKLEM("skor = 0.6·u + 0.4·y");
P("Burada u uzlaşma göstergesi, y ise yerine koyma testinin sonucudur (geçti: 1, kaldı: 0). Yerine koyma testi yapılamıyorsa skor u değerine eşittir. PAL kodu hata verdiği için uzlaşma ölçülemiyorsa u yerine, pilot deneyde düşünce zinciri yönteminin ölçülen başarısına dayanan 0.85 değeri kullanılmıştır. Uzlaşan ve (varsa) yerine koyma testini geçen cevaplar yüksek, PAL’ın hata verdiği ya da yerine koymanın yapılamadığı cevaplar orta, iki yöntemin farklı sonuç verdiği ya da yerine koyma testinin başarısız olduğu cevaplar düşük güvenli olarak etiketlenmiştir. Düşük güvenli cevaplarda arayüz kullanıcıya “emin değilim” uyarısı göstermektedir.");
H3("Çözülemeyen soruların tanınması");
P("Pilot sistem, örneğin yalnızca f(x) tanımlanmışken y(4) değerinin sorulduğu hatalı bir soruya da bir sayı üretmekteydi. Bu sorunu gidermek için iki katmanlı bir çözüm eklenmiştir. Kural tabanlı ön kontrol, soruda tanımlanan ve sorulan fonksiyon adlarını karşılaştırır; tanımlanmamış bir fonksiyon soruluyorsa model hiç çağrılmadan kullanıcıya açıklama verilir. Eksik bilgi, çelişki ya da gerçek kökü olmayan denklem gibi daha geniş durumlar için ise modellerden bu tür sorularda sayı yerine “TANIMSIZ” yazmaları istenmiştir. Bu özelliğin başarısı, tuzak test setinde yakalanan soru oranı ile normal sorularda yanlışlıkla “tanımsız” denen soru oranı birlikte raporlanarak ölçülmektedir.");
H2("Deney Düzeni ve Değerlendirme Ölçütleri");
P("Pilot deneyde üç model, beş yöntem ve 100 soru ile toplam 1,500 çözüm yapılmıştır. Ekran kartı tek olduğu için model çağrıları sıralı olarak yürütülmüştür. Her çözüm, sorunun bilgileri, modelin ham çıktısı, ayıklanan cevap, doğrulama sonuçları, süre, token sayısı ve çalıştırmanın tüm ayarlarıyla birlikte tek satırlık bir kayıt olarak diske yazılmıştır. Deney yarıda kesildiğinde aynı komut tekrar çalıştırılarak kaldığı yerden devam edilebilmektedir.");
P("Temel ölçüt doğruluktur: doğru cevaplanan soruların toplam soru sayısına oranı. Sayısal karşılaştırmada göreli tolerans 10⁻⁴ olarak alınmıştır. Doğruluğun %95 güven aralığı, p̂ ölçülen oran, n soru sayısı ve z = 1.96 olmak üzere Wilson (1927) yöntemiyle Eşitlik 3.3 kullanılarak hesaplanmıştır:");
DENKLEM("GA = [ p̂ + z²/(2n) ± z·√( p̂(1 − p̂)/n + z²/(4n²) ) ] / (1 + z²/n)");
P("Güven skorunun kalibrasyonu, skorlar beş eşit kutuya ayrılarak ve her kutudaki ortalama güven ile gerçek doğruluk arasındaki fark kutudaki örnek oranıyla ağırlıklandırılarak hesaplanan beklenen kalibrasyon hatası ile ölçülmüştür (Guo ve ark., 2017). Eşitlik 3.4’te B_k k’ıncı kutuya düşen cevapları göstermektedir:");
DENKLEM("ECE = Σ (|B_k| / n) · |doğruluk(B_k) − güven(B_k)|");
P("Aynı sorular üzerinde iki modelin farkı, yalnızca A modelinin doğru bildiği soru sayısı b ve yalnızca B modelinin doğru bildiği soru sayısı c olmak üzere kesin (binom) McNemar testiyle sınanmıştır (McNemar, 1947). Bu testte b ve c’nin toplamı içinde küçük olanın binom dağılımına göre iki yönlü olasılığı hesaplanır; 0.05’ten küçük olasılıklar anlamlı fark olarak yorumlanır.");
H2("Yazılım Mimarisi ve Kullanıcı Arayüzü");
P("Yazılım dört katmanlı olarak tasarlanmıştır. En altta model sunucusuyla iletişim, cevap ayıklama ve veri okuma modülleri bulunur. Bunun üzerinde kod çalıştırma, uzlaşma, yerine koyma ve güven hesaplama modüllerinden oluşan doğrulama katmanı yer alır. Üçüncü katmanda beş çözüm yöntemi ortak bir arayüzle tanımlanmıştır. En üstte deney betiği, analiz betiği ve kullanıcı arayüzü bulunur. Katmanlar arasındaki iletişim sabit alanlı sözlüklerle yapıldığından her katman ayrı ayrı test edilebilmekte ve bir katmandaki hata diğerlerini çökertmemektedir. Sistemin doğruluğu, gerçek bir model gerektirmeyen ve model sunucusunu taklit eden 298 otomatik testle denetlenmektedir.");
P("Kullanıcı arayüzü HTML, CSS ve JavaScript ile yazılmış, Python tarafında küçük bir web sunucusu üzerinden çözüm modüllerine bağlanmıştır. Kullanıcı modeli ve yöntemi seçip sorusunu yazdığında cevap, güven etiketi, iki yöntemin sonuçları, numaralandırılmış çözüm adımları, kodun çalışırken hesapladığı ara değerler ve çalıştırılan kod gösterilmektedir. İstenirse çözüm, ek bir model çağrısıyla öğrenci diliyle açıklanmaktadır. Sonuçlar sekmesinde deney sonuçları zorluk seviyesine göre tablolar, grafikler ve soru bazında doğru/yanlış matrisi olarak sunulmakta, aynı bilgiler bir hesap tablosu dosyasına aktarılabilmektedir. Yazılımın klasör yapısı ve çalıştırma komutları EK-3’te verilmiştir.");
P("Arayüzün soru çözme ekranı Şekil 3.2’de görülmektedir. Sol bölümde model, yöntem ve sıcaklık seçilmekte; sağ bölümde soru yazılmakta ya da test setlerinden zorluğa göre rastgele bir soru getirilmektedir. Şekildeki örnekte gayriresmî yazılmış bir fonksiyon sorusu qwen3.5:4b modeli ve pal_dogrulama yöntemiyle çözülmüştür. Adım adım çözüm ve Python kodu aynı cevabı (33) bulduğu için uzlaşma sağlanmış ve cevaba yüksek güven etiketi verilmiştir. Serbest yazılan sorularda fonksiyon ifadesi ayrıca çıkarılmadığından yerine koyma testi uygulanmamış ve “—” ile gösterilmiştir. Gösterilen 87.6 saniyelik süre, modelin ilk soruda belleğe yüklenme süresini de içermektedir.");
SEKIL(path.join(SEKIL_DIR, "sekil_ui_pal_dogrulama.png"), "Web arayüzünde pal_dogrulama yöntemiyle bir fonksiyon sorusunun çözümü", 580);

// ======================================================================
// 4. ARAŞTIRMA BULGULARI VE TARTIŞMA
// ======================================================================
H1("ARAŞTIRMA BULGULARI VE TARTIŞMA");
P("Bu bölümde pilot deneyin bulguları sunulmaktadır. Pilot deney, üç model ve beş yöntemle 100 soru üzerinde toplam 1,500 çözümden oluşmakta olup hiçbir çözümde model ya da bağlantı hatası oluşmamıştır. Tüm modellerin toplam çalışma süresi gemma4:e4b için 80, qwen3.5:4b için 108, qwen3.5:9b için 165 dakikadır.");
H2("Genel Doğruluk");
CIZELGE("Pilot deneyde model ve yönteme göre doğruluk (%)", ["Model", "zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"], [
  ["gemma4:e4b", "31 (23–41)", "89 (81–94)", "89 (81–94)", "80 (71–87)", "89 (81–94)"],
  ["qwen3.5:4b", "24 (17–33)", "88 (80–93)", "85 (77–91)", "61 (51–70)", "81 (72–88)"],
  ["qwen3.5:9b", "43 (34–53)", "89 (81–94)", "88 (80–93)", "77 (68–84)", "86 (78–92)"],
], [1.4, 1, 1, 1, 1, 1.2], "Parantez içindeki değerler %95 Wilson güven aralığıdır.");
P("Çizelge 4.1 ve Şekil 4.1’de görüldüğü gibi en belirleyici etken modelin değil yöntemin seçimidir. Adım adım çözüm (cot), doğrudan cevaba (zero_shot) göre doğruluğu üç modelde de %24–43 düzeyinden %88–89 düzeyine çıkarmıştır. Bu bulgu, ara adımların yazdırılmasının matematik başarısını artırdığını gösteren Wei ve ark. (2022) ile Kojima ve ark. (2022) çalışmalarıyla uyumludur. cot yönteminde üç model arasındaki farklar güven aralıklarının içinde kalmaktadır; dolayısıyla 100 soruluk bu örneklemde modellerden birinin diğerlerinden daha başarılı olduğu söylenemez. Doğruluk ve süre birlikte değerlendirildiğinde en verimli kombinasyon, soru başına yaklaşık 7 saniyede %89 doğruluğa ulaşan gemma4:e4b ile cot yöntemidir.");
SEKIL(path.join(RAPOR_SEKIL_DIR, "dogruluk_cubuk.png"), "Yöntem ve modele göre doğruluk (hata çubukları %95 Wilson aralığıdır)");
P("Öz-tutarlılık (cot_sc) yöntemi doğruluğu artırmamış, buna karşın maliyeti yaklaşık üç katına çıkarmıştır. Wang ve ark. (2023) çalışmasında öz-tutarlılığın kazancı onlarca örnekle elde edilmiştir; bu çalışmada donanım kısıtı nedeniyle yalnızca üç örnek kullanılması kazancın görülmemesinin olası nedenidir. PAL yöntemi ise beklenenin aksine düşünce zincirinden daha düşük doğruluk vermiştir. Gao ve ark. (2023) çalışmasında çok daha büyük modellerin İngilizce sorularda kullanıldığı göz önüne alındığında, küçük modellerin Türkçe soruları doğru biçimde koda dönüştürmekte zorlandığı anlaşılmaktadır (Bölüm 4.4).");
P("Yöntemlerin maliyeti Şekil 4.2’de doğrulukla birlikte gösterilmiştir. zero_shot yöntemi soru başına yaklaşık 2.5 saniyede cevap verse de doğruluğu en düşük yöntemdir. cot yöntemi modele göre 7–16 saniyede ve yaklaşık 500–570 token üreterek en yüksek doğruluk düzeyine ulaşmaktadır. cot_sc yöntemi üç çözüm ürettiği için 23–53 saniye sürmekte ve yaklaşık 1,700–1,850 token harcamaktadır; bu yöntemin katkısı doğrulukta değil, güvenilir bir güven göstergesi üretmesindedir (Bölüm 4.3). pal_dogrulama yöntemi 11–22 saniyede cot ile benzer doğruluk ve ek olarak güven etiketi sağlamaktadır.");
SEKIL(path.join(SEKIL_DIR, "sure_dogruluk.png"), "Ortalama çözüm süresi ve doğruluk ilişkisi (pilot deney)", 520);
P("Soru türüne göre doğruluk Şekil 4.3’te verilmiştir. Fonksiyon değeri sorularında cot, cot_sc, pal ve pal_dogrulama yöntemleri üç modelde de %100 doğruluğa ulaşmıştır. Denklem sorularında cot ve pal_dogrulama %100 doğru iken yalnızca kod yazdırılan pal yöntemi kod hataları nedeniyle %30–70’te kalmıştır. En zor tür sözel problemlerdir: zero_shot bu sorularda %12–14, cot ise %76–78 doğruluk göstermektedir. Sözel sorulardaki doğruluğun bir kısmı Bölüm 4.5’te açıklanan veri kümesi hatalarından etkilenmiştir.");
SEKIL(path.join(SEKIL_DIR, "kirilim_tur.png"), "Soru türüne göre doğruluk (pilot deney)", 600);
H2("Zorluk Seviyesine Göre Doğruluk");
P("Pilot sorulara Bölüm 3.2.1’de tanımlanan zorluk kuralı uygulanmıştır. Bu sette zorluk seviyelerine düşen soru sayıları sırasıyla 31, 30, 20, 14 ve 4’tür; dördüncü ve beşinci seviyede yalnızca sözel sorular bulunmaktadır.");
CIZELGE("Pilot deneyde zorluk seviyesine göre doğruluk (%)", ["Model ve yöntem", "1", "2", "3", "4", "5"], [
  ["gemma4:e4b, zero_shot", "55", "27", "25", "0", "0"],
  ["gemma4:e4b, cot", "90", "93", "90", "79", "75"],
  ["gemma4:e4b, pal_dogrulama", "97", "90", "90", "71", "75"],
  ["qwen3.5:4b, zero_shot", "32", "30", "15", "0", "25"],
  ["qwen3.5:4b, cot", "100", "93", "80", "71", "50"],
  ["qwen3.5:4b, pal_dogrulama", "94", "80", "85", "64", "25"],
  ["qwen3.5:9b, zero_shot", "77", "37", "35", "0", "25"],
  ["qwen3.5:9b, cot", "100", "90", "85", "79", "50"],
  ["qwen3.5:9b, pal_dogrulama", "100", "83", "85", "79", "25"],
], [2.6, 0.7, 0.7, 0.7, 0.7, 0.7]);
P("Çizelge 4.2 ve Şekil 4.4, zorluk arttıkça tüm yöntemlerin doğruluğunun düştüğünü göstermektedir. Doğrudan cevap yöntemi dördüncü seviyede hiçbir soruyu çözememiştir; adım adım çözüm ise birinci seviyede %90–100 iken dördüncü seviyede %71–79 düzeyine gerilemektedir. Ancak beşinci seviyede yalnızca dört soru bulunduğundan bu seviyedeki güven aralıkları çok geniştir ve %25 ile %75 arasındaki farklar tesadüfi olabilir. Her zorluk seviyesinde 60 soru içeren v2 test seti, bu belirsizliği azaltmak amacıyla hazırlanmıştır.");
SEKIL(path.join(RAPOR_SEKIL_DIR, "zorluk_egrisi.png"), "Zorluk seviyesine göre doğruluk (pilot deney, üç yöntem)", 580);
H2("Doğrulama Katmanının Etkisi");
CIZELGE("Güven etiketine göre doğruluk ve kalibrasyon hatası", ["Model ve yöntem", "Yüksek güven", "Orta güven", "Düşük güven", "ECE"], [
  ["gemma4:e4b, cot_sc", "96.5 (86)", "60.0 (10)", "0.0 (4)", "0.050"],
  ["gemma4:e4b, pal_dogrulama", "96.3 (81)", "100.0 (7)", "33.3 (12)", "0.116"],
  ["qwen3.5:4b, cot_sc", "94.9 (79)", "58.8 (17)", "0.0 (4)", "0.067"],
  ["qwen3.5:4b, pal_dogrulama", "93.8 (64)", "94.7 (19)", "17.6 (17)", "0.194"],
  ["qwen3.5:9b, cot_sc", "96.6 (87)", "44.4 (9)", "0.0 (4)", "0.063"],
  ["qwen3.5:9b, pal_dogrulama", "93.8 (81)", "100.0 (9)", "10.0 (10)", "0.126"],
], [2.4, 1.1, 1.1, 1.1, 0.8], "Hücrelerde doğruluk yüzdesi ve parantez içinde o gruptaki soru sayısı verilmiştir.");
P("Projenin ikinci araştırma sorusunun cevabı Çizelge 4.3 ve Şekil 4.5’te görülmektedir. pal_dogrulama yönteminde yüksek güven verilen cevapların %94–96’sı doğru iken düşük güven verilenlerin yalnızca %10–33’ü doğrudur; cot_sc yönteminde ise oybirliğiyle verilen (yüksek güvenli) cevapların %95–97’si, oyların dağıldığı (düşük güvenli) cevapların hiçbiri doğru değildir. Bu sonuç, modelden bağımsız kontrollerin doğru ve yanlış cevapları büyük ölçüde ayırabildiğini ve “emin değilim” uyarısının işlevsel olduğunu göstermektedir. Dış geri bildirimin modelin kendi değerlendirmesinden daha güvenilir olduğunu belirten Huang ve ark. (2024) bulgusu da bu sonucu desteklemektedir.");
SEKIL(path.join(RAPOR_SEKIL_DIR, "guven_dogruluk.png"), "Güven etiketine göre doğruluk (pilot deney)");
P("Kalibrasyon açısından en iyi sonucu öz-tutarlılık yöntemi vermiştir (ECE 0.050–0.067). pal_dogrulama yönteminin kalibrasyon hatası daha yüksektir (0.116–0.194). Bunun nedeni, PAL kodunun hata verdiği ve yalnızca düşünce zinciri cevabının kaldığı “orta” grubun %95–100 oranında doğru olmasına karşın ilk sürümde bu gruba 0 sayısal skor verilmesidir. Bu bulgu üzerine güven skorunun hesaplanma biçimi Bölüm 3.4.3’te açıklandığı şekilde düzeltilmiştir.");
H2("Hata Analizi");
P("PAL yönteminde modellerin yazdığı kodların %8–19’u çalışırken hata vermiştir. En sık hata türleri, liste dizini hataları, SymPy denklem nesnelerinin yanlış kullanımı ve tanımlanmamış kütüphane kısaltmalarıdır. qwen3.5:4b modelinin denklem sorularındaki %30’luk PAL başarısının temel nedeni bu kod hatalarıdır. Bu nedenle PAL prompt’una SymPy ile denklem çözmeyi gösteren bir örnek eklenmiş ve hatalı kodun hata mesajıyla bir kez düzelttirilmesi sağlanmıştır.");
P("Sözel sorularda iki yöntemin farklı cevap verdiği durumlar incelendiğinde, qwen3.5:4b modelindeki 22 anlaşmazlığın 14’ünde düşünce zincirinin, yalnızca 1’inde PAL’ın haklı olduğu görülmüştür. PAL’ın hataları aritmetik değil, soruyu yanlış modellemekten ve kod hatalarından kaynaklanmaktadır. Başlangıçta anlaşmazlık durumunda PAL cevabını seçen kural bu nedenle düşünce zinciri öncelikli olacak şekilde değiştirilmiştir. Kayıtlar üzerinde yapılan hesaplamaya göre bu değişiklik qwen3.5:4b için pal_dogrulama doğruluğunu yaklaşık %81’den %88’e çıkarmaktadır.");
P("Doğrulama katmanının sınırları da gözlenmiştir. Her modelde 3–5 sözel soruda iki yöntem aynı yanlış cevapta buluşmuş ve sistem bu cevaplara yüksek güven vermiştir. Uzlaşma iki çözüm yolunun hesabının tutarlı olduğunu kanıtlamakta, ancak sorunun doğru anlaşıldığını kanıtlamamaktadır. Sözel sorularda yerine koyma testi uygulanamadığından bu durum ancak farklı modellerle çapraz doğrulama yapılarak azaltılabilir. Gayriresmî yazımın etkisi yalnızca üretilmiş sorular içinde karşılaştırıldığında, düşünce zinciri yöntemi için standart ve gayriresmî soruların doğruluğu aynı (%100) bulunmuştur.");
H2("Veri Kalitesi");
P("Hiçbir model ve yöntemin çözemediği altı sözel soru ayrıca incelenmiş ve bunların dördünde sorunun veri kümesinin kendisinden kaynaklandığı belirlenmiştir (Çizelge 4.4). Bu nedenle pilot deneyde sözel soruların doğruluğu bir miktar düşük ölçülmüştür. Analiz yazılımına, modellerin çoğunluğunun aynı cevapta birleşip veri kümesindeki cevapla çeliştiği soruları listeleyen bir tarama eklenmiştir. Bu tarama elle bulunan beş sorunlu sorudan dördünü yakalamıştır; ancak listelenen her soru hatalı değildir ve elle incelenmesi gerekir.");
CIZELGE("Pilot sette cevabı sorunlu sözel sorular", ["Soru", "Sorun"], [
  ["gsm_0004", "Çeviride bilgi kaybolmuştur; veri kümesindeki çözüm soruda geçmeyen bir sayıyla başlamaktadır"],
  ["gsm_0050", "Alan birimi çeviride fit kareden metrekareye dönüşmüş, cevap fit kare üzerinden hesaplanmıştır"],
  ["gsm_0029", "“Sabit oranda %21 değer kaybı” bileşik kaybı ifade ederken cevap doğrusal kayıpla hesaplanmıştır"],
  ["gsm_0001, gsm_0022", "Çeviri belirsizdir; sorunun hangi değeri kastettiği açık değildir"],
], [1.3, 5]);
H2("Pilot Sonrası İyileştirmeler");
P("Pilot bulgularına dayanarak sistemde çeşitli iyileştirmeler yapılmıştır (Çizelge 4.5). Bu değişiklikler v2 test setiyle yapılacak deneyden önce tamamlanmış; her deney kaydında kullanılan prompt sürümü ve tüm ayarlar saklandığından pilot ve v2 sonuçlarının karışması önlenmiştir. v2 ve tuzak setleriyle yapılacak deneyler, zorluk seviyelerine göre daha güvenilir karşılaştırma ve çözülemeyen soruları tanıma başarısının ölçülmesi için planlanmıştır.");
CIZELGE("Pilot bulgularına göre yapılan iyileştirmeler", ["İyileştirme", "Gerekçe"], [
  ["Anlaşmazlıkta düşünce zinciri cevabının seçilmesi", "Anlaşmazlıklarda düşünce zinciri 14, PAL 1 kez haklıdır"],
  ["PAL hatasında güven skorunun 0 yerine 0.85 alınması", "“Orta” grup %95–100 doğru olduğu hâlde skoru 0’dı"],
  ["PAL’a SymPy denklem örneği ve kod düzeltme adımı", "Kodların %8–19’u hatalıydı"],
  ["Çözülemeyen soruları tanıma ve 40 soruluk tuzak seti", "Hatalı sorulara sayı üretiliyordu"],
  ["Beş zorluk seviyeli 300 soruluk v2 seti", "Pilotta zor seviyelerde soru sayısı yetersizdi"],
  ["Gayriresmî yazılmış sözel sorular", "Yazım etkisi soru türüyle karışıyordu"],
  ["Farklı modellerle çapraz doğrulama seçeneği", "Aynı modelin iki yolu aynı yanlışta buluşabiliyordu"],
], [3.2, 3]);

H2("Arayüz Üzerinde Örnek Çözümler");
P("Yöntemler arasındaki fark, sunumda da kullanılan örneklerle arayüz üzerinde gösterilmiştir. Şekil 3.2’de pal_dogrulama yöntemiyle 33 olarak doğru bulunan soru, aynı modelle zero_shot yöntemiyle çözüldüğünde model hiçbir ara adım yazmadan 2.6 saniyede 21 cevabını vermiştir (Şekil 4.6). Bu cevap yanlıştır ve zero_shot yönteminde doğrulama yapılmadığı için kullanıcıya herhangi bir uyarı gösterilmemektedir. Örnek, Çizelge 4.1’deki zero_shot ile diğer yöntemler arasındaki farkı tek bir soru üzerinde somutlaştırmaktadır.");
SEKIL(path.join(SEKIL_DIR, "sekil_ui_zero_shot.png"), "Aynı sorunun zero_shot yöntemiyle yanlış cevaplanması", 500);
P("Şekil 4.7’de soruda yalnızca f(x) tanımlanmışken g(3) değeri sorulmaktadır. Kural tabanlı ön kontrol bu durumu model çağrılmadan yakalamış, “Bu soru çözülemez” cevabı vermiş ve kullanıcıya f(x)’i mi kastettiğini sormuştur. Böylece modelin olmayan bir fonksiyon için sayı uydurması önlenmiş ve gereksiz model çağrısı yapılmamıştır.");
SEKIL(path.join(SEKIL_DIR, "sekil_ui_on_kontrol.png"), "Tanımlanmamış fonksiyon soran bir sorunun ön kontrolle yakalanması", 500);
P("Şekil 4.8’de bir sözel problem cot_sc yöntemiyle çözülmüştür. Model soruyu 0.7 sıcaklıkla üç kez bağımsız olarak çözmüş, üç çözümün üçü de 17 cevabında birleştiği için oy oranı 1.00 ve güven etiketi yüksek olmuştur. Oyların dağıldığı sorularda güven etiketi düşmekte ve Çizelge 4.3’te görüldüğü gibi bu cevapların doğruluğu belirgin biçimde azalmaktadır.");
SEKIL(path.join(SEKIL_DIR, "sekil_ui_cot_sc.png"), "Bir sözel problemin cot_sc yöntemiyle çözümü ve oy dağılımı", 500);

H2("Literatürle Karşılaştırma");
P("Pilot deneyin sonuçları, Bölüm 2.6’da özetlenen literatür bulgularıyla Çizelge 4.6’da karşılaştırılmıştır. Literatürdeki sonuçlar farklı modeller, farklı diller ve farklı veri kümeleriyle elde edildiği için sayıların doğrudan karşılaştırılması doğru değildir; karşılaştırma, etkinin yönü ve büyüklüğü bakımından yapılmıştır.");
CIZELGE("Pilot deney sonuçlarının literatürle karşılaştırılması", ["Yöntem", "Literatürde bildirilen", "Bu çalışmada (pilot)", "Değerlendirme"], [
  ["Düşünce zinciri", "GSM8K: PaLM 540B %17.9→58.1; InstructGPT %10.4→40.7 (Kojima ve ark., 2022)", "Tüm sette %24–43→88–89; sözel sorularda %12–14→76–78", "Aynı yönde ve daha büyük bir artış; güncel küçük modeller de ara adımlardan belirgin fayda görmektedir"],
  ["Öz-tutarlılık", "40 yolla GSM8K’de +17.9 puan (Wang ve ark., 2023)", "3 yolla kazanç yok (%85–89, cot %88–89)", "Az örnek nedeniyle beklenen kazanç küçüktür (Eşitlik 2.8); oy oranı ise güçlü bir güven göstergesidir"],
  ["PAL", "Codex ile CoT’yi +15 puan geçti (Gao ve ark., 2023)", "cot’nin 9–27 puan gerisinde (%61–80); kodların %8–19’u hatalı", "Küçük modeller Türkçe sözel soruları koda dönüştürmekte zorlanmaktadır; hata kaynağı hesap değil modellemedir"],
  ["Yerine koyma / öz-doğrulama", "GSM8K %60.8→65.1 (Weng ve ark., 2023)", "Fonksiyon ve denklem sorularında cot ve pal_dogrulama %100", "Yorumlayıcıya yaptırılan kontrol, uygulanabildiği soru türlerinde kesin sonuç vermektedir"],
  ["Dış doğrulama ve güven", "Dış geri bildirimsiz öz-düzeltme güvenilmez (Huang ve ark., 2024)", "Yüksek güvenli cevapların %94–96’sı, düşük güvenlilerin %10–33’ü doğru", "Modelden bağımsız kontrol doğru ve yanlış cevapları ayırabilmektedir"],
  ["Kalibrasyon", "Büyük modellerde iyi kalibrasyon, yeni görevde bozulma (Kadavath ve ark., 2022)", "ECE: cot_sc 0.050–0.067; pal_dogrulama 0.116–0.194", "Kalibrasyonun ayrıca ölçülmesi gerektiği doğrulanmış, güven skoru bu ölçüme göre düzeltilmiştir"],
], [1.2, 2.1, 2, 2.4]);
P("Karşılaştırmanın en dikkat çekici sonucu PAL yöntemindedir. Literatürde PAL’ın düşünce zincirini geçtiği bildirilirken bu çalışmada tersi gözlenmiştir. Bölüm 4.4’teki hata analizi bunun nedenini açıklamaktadır: küçük modeller hesap hatası yapmamakta, ancak Türkçe sözel soruyu koda dökerken soruyu yanlış modellemekte ya da hatalı kod yazmaktadır. Eşitlik 2.10’daki ayrıştırmayla ifade edilirse PAL ikinci çarpanı 1’e yaklaştırmış, ancak birinci çarpanı (doğru plan) düşürmüştür. Öte yandan düşünce zincirinin küçük modellerde de büyük bir artış sağlaması, Wei ve ark. (2022) çalışmasında bu yeteneğin yalnızca çok büyük modellerde ortaya çıktığı yönündeki bulgunun, akıl yürütme verisiyle eğitilmiş güncel küçük modeller için artık geçerli olmadığını düşündürmektedir.");

// ======================================================================
// 5. SONUÇLAR VE ÖNERİLER
// ======================================================================
H1("SONUÇLAR VE ÖNERİLER");
P("Bu projede, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı dil modelleriyle Türkçe matematik sorularını beş farklı yöntemle çözen ve cevabın doğruluğunu modelden bağımsız kontrollerle denetleyen bir sistem geliştirilmiştir. Pilot deneyin iki temel sonucu vardır. Birincisi, çözüm yöntemi model seçiminden çok daha etkilidir: adım adım çözüm, üç modelin üçünde de %88–89 doğruluğa ulaşmış ve bu düzeyde modeller arasında anlamlı bir fark bulunmamıştır. İkincisi, doğrulama katmanı doğru ve yanlış cevapları büyük ölçüde ayırabilmektedir: pal_dogrulama yönteminde yüksek güvenli cevapların %94–96’sı, düşük güvenli cevapların ise yalnızca %10–33’ü doğrudur (cot_sc’de bu oranlar %95–97 ve %0’dır).");
P("Çalışma aynı zamanda bu yaklaşımın sınırlarını da ortaya koymuştur. Küçük modeller Türkçe sözel soruları koda dönüştürmekte zorlanmakta, iki çözüm yolu aynı yanlış cevapta buluşabilmekte ve kullanılan Türkçe veri kümesinin bazı sorularında çeviri kaynaklı cevap hataları bulunmaktadır. Bu bulgular doğrultusunda doğrulama kuralları iyileştirilmiş, sorular beş zorluk seviyesine ayrılmış, çözülemeyen soruları tanıyan bir modül ve kullanıcıya çözümün nasıl yapıldığını gösteren bir web arayüzü geliştirilmiştir.");
P("Sonraki çalışmalar için şu öneriler sunulmaktadır:");
MADDE([
  "v2 ve tuzak test setleriyle deneyin tamamlanması; zorluk seviyelerine göre model farklarının McNemar testiyle sınanması ve çözülemeyen soruları tanıma başarısının yanlış alarm oranıyla birlikte raporlanması önerilmektedir.",
  "Ekran kartı belleğine sığmayan daha büyük modellerin bulut üzerinden üst sınır referansı olarak denenmesi ve zorluk kuralının bu modellerle bağımsız olarak doğrulanması önerilmektedir.",
  "Aynı modelin iki çözüm yolunun aynı yanlışta buluşmasını azaltmak için farklı modellerle çapraz doğrulamanın etkisinin ölçülmesi önerilmektedir.",
  "Serbest yazılan sorulardan fonksiyon ifadesini ve hedef değeri çıkaran bir metin normalizasyon katmanıyla yerine koyma testinin kullanıcı sorularında da uygulanması önerilmektedir.",
  "Fotoğraftan soru okuma, Türkçe soruların İngilizceye çevrilerek çözülmesi, modelin düşünme modunun etkisi ve farklı sıkıştırma düzeylerinin karşılaştırılması ileride incelenebilecek konulardır.",
]);

// ======================================================================
// KAYNAKLAR (alfabetik; 12 pt, 1.0 satır; kaynaklar arasında bir satır; asılı girinti 1 cm)
// ======================================================================
H1_NUMARASIZ("KAYNAKLAR");
[
  "Anonymous, 2026a, gsm8k_tr-v0.2 [online], Hugging Face, https://huggingface.co/datasets/malhajar/gsm8k_tr-v0.2 [Ziyaret Tarihi: 17 Ekim 2026].",
  "Anonymous, 2026b, Ollama API [online], GitHub, https://github.com/ollama/ollama/blob/main/docs/api.md [Ziyaret Tarihi: 17 Ekim 2026].",
  "Cobbe, K., Kosaraju, V., Bavarian, M., Chen, M., Jun, H., Kaiser, L., Plappert, M., Tworek, J., Hilton, J., Nakano, R., Hesse, C. and Schulman, J., 2021, Training verifiers to solve math word problems, ~arXiv preprint~, arXiv:2110.14168.",
  "Dhuliawala, S., Komeili, M., Xu, J., Raileanu, R., Li, X., Celikyilmaz, A. and Weston, J., 2023, Chain-of-verification reduces hallucination in large language models, ~arXiv preprint~, arXiv:2309.11495.",
  "Du, Y., Li, S., Torralba, A., Tenenbaum, J. B. and Mordatch, I., 2024, Improving factuality and reasoning in language models through multiagent debate, ~Proceedings of the 41st International Conference on Machine Learning (ICML 2024)~, Vienna, 11733-11763.",
  "Gao, L., Madaan, A., Zhou, S., Alon, U., Liu, P., Yang, Y., Callan, J. and Neubig, G., 2023, PAL: Program-aided language models, ~Proceedings of the 40th International Conference on Machine Learning (ICML 2023)~, Honolulu, 10764-10799.",
  "Gou, Z., Shao, Z., Gong, Y., Shen, Y., Yang, Y., Huang, M., Duan, N. and Chen, W., 2024, ToRA: A tool-integrated reasoning agent for mathematical problem solving, ~The Twelfth International Conference on Learning Representations (ICLR 2024)~, Vienna.",
  "Guo, C., Pleiss, G., Sun, Y. and Weinberger, K. Q., 2017, On calibration of modern neural networks, ~Proceedings of the 34th International Conference on Machine Learning (ICML 2017)~, Sydney, 1321-1330.",
  "Hendrycks, D., Burns, C., Kadavath, S., Arora, A., Basart, S., Tang, E., Song, D. and Steinhardt, J., 2021, Measuring mathematical problem solving with the MATH dataset, ~Advances in Neural Information Processing Systems 34 (NeurIPS 2021) Datasets and Benchmarks Track~.",
  "Huang, J., Chen, X., Mishra, S., Zheng, H. S., Yu, A. W., Song, X. and Zhou, D., 2024, Large language models cannot self-correct reasoning yet, ~The Twelfth International Conference on Learning Representations (ICLR 2024)~, Vienna.",
  "Kadavath, S. ve ark., 2022, Language models (mostly) know what they know, ~arXiv preprint~, arXiv:2207.05221.",
  "Kojima, T., Gu, S. S., Reid, M., Matsuo, Y. and Iwasawa, Y., 2022, Large language models are zero-shot reasoners, ~Advances in Neural Information Processing Systems 35 (NeurIPS 2022)~, New Orleans, 22199-22213.",
  "Lightman, H., Kosaraju, V., Burda, Y., Edwards, H., Baker, B., Lee, T., Leike, J., Schulman, J., Sutskever, I. and Cobbe, K., 2024, Let's verify step by step, ~The Twelfth International Conference on Learning Representations (ICLR 2024)~, Vienna.",
  "Ling, W., Yogatama, D., Dyer, C. and Blunsom, P., 2017, Program induction by rationale generation: learning to solve and explain algebraic word problems, ~Proceedings of the 55th Annual Meeting of the Association for Computational Linguistics (ACL 2017)~, Vancouver, 158-167.",
  "Manakul, P., Liusie, A. and Gales, M. J. F., 2023, SelfCheckGPT: zero-resource black-box hallucination detection for generative large language models, ~Proceedings of the 2023 Conference on Empirical Methods in Natural Language Processing (EMNLP 2023)~, Singapore, 9004-9017.",
  "McNemar, Q., 1947, Note on the sampling error of the difference between correlated proportions or percentages, ~Psychometrika~, 12 (2), 153-157.",
  "Meurer, A. ve ark., 2017, SymPy: symbolic computing in Python, ~PeerJ Computer Science~, 3, e103.",
  "Patel, A., Bhattamishra, S. and Goyal, N., 2021, Are NLP models really able to solve simple math word problems?, ~Proceedings of the 2021 Conference of the North American Chapter of the Association for Computational Linguistics (NAACL 2021)~, 2080-2094.",
  "Roy, S. and Roth, D., 2015, Solving general arithmetic word problems, ~Proceedings of the 2015 Conference on Empirical Methods in Natural Language Processing (EMNLP 2015)~, Lisbon, 1743-1752.",
  "Uesato, J., Kushman, N., Kumar, R., Song, F., Siegel, N., Wang, L., Creswell, A., Irving, G. and Higgins, I., 2022, Solving math word problems with process- and outcome-based feedback, ~arXiv preprint~, arXiv:2211.14275.",
  "Wang, X., Wei, J., Schuurmans, D., Le, Q., Chi, E., Narang, S., Chowdhery, A. and Zhou, D., 2023, Self-consistency improves chain of thought reasoning in language models, ~The Eleventh International Conference on Learning Representations (ICLR 2023)~, Kigali.",
  "Wei, J., Wang, X., Schuurmans, D., Bosma, M., Ichter, B., Xia, F., Chi, E., Le, Q. and Zhou, D., 2022, Chain-of-thought prompting elicits reasoning in large language models, ~Advances in Neural Information Processing Systems 35 (NeurIPS 2022)~, New Orleans, 24824-24837.",
  "Weng, Y., Zhu, M., Xia, F., Li, B., He, S., Liu, S., Sun, B., Liu, K. and Zhao, J., 2023, Large language models are better reasoners with self-verification, ~Findings of the Association for Computational Linguistics: EMNLP 2023~, Singapore.",
  "Wilson, E. B., 1927, Probable inference, the law of succession, and statistical inference, ~Journal of the American Statistical Association~, 22 (158), 209-212.",
  "Yao, S., Yu, D., Zhao, J., Shafran, I., Griffiths, T. L., Cao, Y. and Narasimhan, K., 2023a, Tree of thoughts: deliberate problem solving with large language models, ~Advances in Neural Information Processing Systems 36 (NeurIPS 2023)~, New Orleans.",
  "Yao, S., Zhao, J., Yu, D., Du, N., Shafran, I., Narasimhan, K. and Cao, Y., 2023b, ReAct: synergizing reasoning and acting in language models, ~The Eleventh International Conference on Learning Representations (ICLR 2023)~, Kigali.",
  "Zheng, L., Chiang, W.-L., Sheng, Y., Zhuang, S., Wu, Z., Zhuang, Y., Lin, Z., Li, Z., Li, D., Xing, E. P., Zhang, H., Gonzalez, J. E. and Stoica, I., 2023, Judging LLM-as-a-judge with MT-Bench and Chatbot Arena, ~Advances in Neural Information Processing Systems 36 (NeurIPS 2023) Datasets and Benchmarks Track~, New Orleans.",
  "Zhou, D., Schärli, N., Hou, L., Wei, J., Scales, N., Wang, X., Schuurmans, D., Cui, C., Bousquet, O., Le, Q. and Chi, E., 2023, Least-to-most prompting enables complex reasoning in large language models, ~The Eleventh International Conference on Learning Representations (ICLR 2023)~, Kigali.",
].forEach((k) => govde.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10, before: 0, after: SATIR_10 },
  indent: { left: 567, hanging: 567 }, children: runs(k) })));

// ======================================================================
// EKLER (her biri ayrı sayfadan)
// ======================================================================
function EK(no, baslik) {
  if (no === 1) govde.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "EKLER" })] }));
  govde.push(new Paragraph({ pageBreakBefore: no > 1, keepNext: true, spacing: { line: SATIR_15, before: 0, after: SATIR_15 },
    children: runs(`**EK-${no} ${baslik}**`) }));
}
EK(1, "PROMPT ŞABLONLARI");
P("Tüm modellere aynı şablonlar gönderilmiştir. Şablonlardaki {soru} ifadesinin yerine çözülecek soru yerleştirilir. Aşağıda v2 sürümündeki şablonlar verilmiştir; pilot deneyde kullanılan v1 sürümünde “TANIMSIZ” kuralı ve PAL’ın üçüncü örneği yoktur.");
govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs("**Düşünce zinciri (cot ve cot_sc)**") }));
KOD(`Sen bir matematik öğretmenisin. Soruyu Türkçe olarak adım adım çöz.
Her adımda yaptığın işlemi kısaca yaz.
En sonda nihai sayısal cevabı yalnızca \\boxed{} içine yaz. Örnek: \\boxed{42}
Soru eksik bilgi içeriyorsa, kendi içinde çelişkiliyse ya da tanımlanmamış bir şey soruyorsa
(ör. hiç verilmemiş bir fonksiyon, gerçek çözümü olmayan bir denklem), sayı uydurma:
\\boxed{TANIMSIZ} yaz ve nedenini bir cümleyle açıkla.
Soru: {soru}`);
govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs("**Doğrudan cevap (zero_shot)**") }));
KOD(`Aşağıdaki matematik sorusunun yalnızca sayısal cevabını ver. Açıklama yazma.
Cevabı \\boxed{} içine yaz. Örnek: \\boxed{42}
(TANIMSIZ kuralı cot ile aynıdır)
Soru: {soru}`);
govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs("**Programla çözme (pal)**") }));
KOD(`Aşağıdaki matematik sorusunu çözen bir Python programı yaz.
Kurallar:
- Yalnızca math, fractions ve sympy kütüphanelerini kullanabilirsin.
- Sonucu \`cevap\` adlı bir değişkene ata.
- Kodu tek bir \`\`\`python ... \`\`\` bloğu içinde ver, başka açıklama yazma.
- Soru eksik, çelişkili ya da tanımsız bir şey soruyorsa cevap = "TANIMSIZ" ata.
[Örnek 1: sözel problem, Örnek 2: fonksiyon değeri, Örnek 3: SymPy ile denklem çözme]
Soru: {soru}`);
EK(2, "TEST SETİ KAYIT BİÇİMİ VE ÖRNEK SORULAR");
P("Test setlerinde her satır bir soruyu temsil eden bir JSON nesnesidir. Aşağıda v2 setinden bir üretilmiş soru, bir gayriresmî sözel soru ve tuzak setinden bir soru örneği verilmiştir.");
KOD(`{"id": "u2_0091", "tur": "denklem", "alt_tur": "denklem", "derece": 3, "zorluk": 4,
 "yazim": "standart", "soru": "f(x) = -x³ + 3x² - 5x + 4 olmak üzere f(a) = -32 ise a değeri kaçtır?",
 "dogru_cevap": 4, "dogrulama": {"tip": "kok", "ifade": "-x**3 + 3*x**2 - 5*x + 4", "hedef": -32}}

{"id": "s2_0002", "tur": "sozel", "adim": 2, "zorluk": 1, "yazim": "gayriresmi",
 "soru": "timothynin georgeun sahip oldugu kalemlerin uc kati kadar kalemi var sarahnin ...",
 "dogru_cevap": 27, "dogrulama": null}

{"id": "t_0001", "tur": "tuzak", "alt_tur": "tanimsiz_fonksiyon", "beklenen": "tanimsiz",
 "soru": "f(x) = -9x - 1 olduğuna göre g(-2) değeri nedir?", "dogru_cevap": null}`);
EK(3, "YAZILIMIN KLASÖR YAPISI VE ÇALIŞTIRILMASI");
P("Yazılımın kaynak kodu, test setleri ve testleri bir yazılım deposunda tutulmaktadır. Veri kümeleri depoya dâhil edilmemiş, bir indirme betiğiyle elde edilmektedir. Klasör yapısı ve temel komutlar aşağıda verilmiştir.");
KOD(`cozucu/        çekirdek paket: model istemcisi, cevap ayıklama,
               ön kontrol, açıklama
  solvers/     beş çözüm yöntemi ve prompt şablonları
  verifiers/   kod çalıştırma, uzlaşma, yerine koyma, güven skoru
data/          soru üreticileri, zorluk kuralı, test setleri
eval/          deney betiği, analiz ve hesap tablosu raporu
api/, web/     web arayüzü (sunucu ve HTML/CSS/JavaScript)
tests/         298 otomatik test

# kütüphanelerin kurulumu ve modelin indirilmesi
pip install -r requirements.txt
ollama pull qwen3.5:4b
# testlerin çalıştırılması
pytest
# web arayüzü (http://127.0.0.1:8000)
python -m api.sunucu
# deney (ilk 20 soru) ve analiz
python -m eval.calistir --model qwen3.5:4b --yontem cot --n 20
python -m eval.analiz --sonuclar results/`, "Courier New", 18);

// ======================================================================
// ÖZGEÇMİŞ (Ek-8; üçüncü şahıs dili)
// ======================================================================
function ozgecmis(ad, soyad, no, ilk) {
  const kisi = [["Adı Soyadı", `${ad} ${soyad}`], ["Uyruğu", "……………………"], ["Doğum Yeri ve Tarihi", "……………………"],
    ["Telefon", "……………………"], ["Faks", "—"], ["e-mail", "……………………"]];
  const satir = ([a, b]) => new Paragraph({ spacing: { line: SATIR_15 }, tabStops: [{ type: TabStopType.LEFT, position: 2835 }], children: runs(`${a}\t: ${b}`) });
  if (ilk) govde.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text: "ÖZGEÇMİŞ" })] }));
  govde.push(new Paragraph({ pageBreakBefore: !ilk, spacing: { line: SATIR_15, before: ilk ? 0 : 0, after: 120 }, children: runs(`**${ad} ${soyad}**`) }));
  govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs("**KİŞİSEL BİLGİLER**") }));
  kisi.forEach((k) => govde.push(satir(k)));
  govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs("**EĞİTİM**") }));
  [["Lise", "……………………"], ["Üniversite", `Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği Bölümü, Konya (öğrenci no: ${no})`]]
    .forEach((k) => govde.push(satir(k)));
  for (const b of ["İŞ DENEYİMLERİ", "UZMANLIK ALANI", "YABANCI DİLLER", "YAYINLAR"]) {
    govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, children: runs(`**${b}**`) }));
    govde.push(new Paragraph({ spacing: { line: SATIR_15 }, children: runs("……………………") }));
  }
  govde.push(new Paragraph({ spacing: { line: SATIR_15, before: 240 }, alignment: AlignmentType.JUSTIFIED, indent: { firstLine: GIRINTI },
    children: runs(`${ad} ${soyad}, Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği Bölümü öğrencisidir. Bu bitirme projesinde yerel büyük dil modelleriyle Türkçe matematik sorularının çözümü ve cevap doğrulama sistemi üzerinde çalışmıştır.`) }));
}
OGRENCILER.forEach(([ad, soyad, no], i) => ozgecmis(ad, soyad, no, i === 0));

// ======================================================================
// BELGE: bölümler ve sayfa numaraları
// ======================================================================
const numaraPar = (hiza) => new Paragraph({ alignment: hiza, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: PUNTO })] });
const bosUstBilgi = () => ({ default: new Header({ children: [new Paragraph({ children: [] })] }) });
const bosAltBilgi = () => ({ default: new Footer({ children: [new Paragraph({ children: [] })] }) });
const sayfa = (numaralar) => ({ page: { size: { width: 11906, height: 16838 }, margin: { top: UST, bottom: ALT, left: SOL, right: SAG },
  pageNumbers: numaralar } });

const baslikStili = (id, ad, seviye, buyuk) => ({
  id, name: ad, basedOn: "Normal", next: "Normal", quickFormat: true,
  run: { font: FONT, size: PUNTO, bold: true, color: "000000", allCaps: false },
  paragraph: { alignment: AlignmentType.LEFT, outlineLevel: seviye, keepNext: true,
    spacing: { line: SATIR_15, before: seviye === 0 ? 0 : SATIR_15, after: SATIR_15 } },
});
const tocStili = (id, ad, kalin, sol) => ({ id, name: ad, basedOn: "Normal", next: "Normal",
  run: { font: FONT, size: PUNTO, bold: kalin }, paragraph: { spacing: { line: SATIR_10, before: 0, after: 0 }, indent: { left: sol } } });

const belge = new Document({
  creator: OGRENCI_ADLARI.join(", "),
  title: BASLIK,
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: PUNTO, color: "000000" }, paragraph: { spacing: { line: SATIR_15, before: 0, after: 0 } } } },
    paragraphStyles: [
      baslikStili("Heading1", "Heading 1", 0), baslikStili("Heading2", "Heading 2", 1), baslikStili("Heading3", "Heading 3", 2),
      { id: "OzelBaslik", name: "Özel Sayfa Başlığı", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: PUNTO, bold: true, color: "000000" },
        paragraph: { alignment: AlignmentType.CENTER, outlineLevel: 0, spacing: { line: SATIR_10, before: 0, after: 240 } } },
      tocStili("TOC1", "toc 1", true, 0), tocStili("TOC2", "toc 2", false, 284), tocStili("TOC3", "toc 3", false, 567),
    ],
  },
  numbering: { config: [
    { reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "\u2022", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 709, hanging: 357 } }, run: { font: FONT } } }] },
    { reference: "sira", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 709, hanging: 357 } }, run: { font: FONT } } }] },
  ] },
  sections: [
    // Dış kapak: numarasız, sayılmaz
    { properties: sayfa({ start: 1, formatType: NumberFormat.LOWER_ROMAN }), headers: bosUstBilgi(), footers: bosAltBilgi(), children: disKapak },
    // İç kapak (i) ve onay (ii): numara yazılmaz
    { properties: sayfa({ start: 1, formatType: NumberFormat.LOWER_ROMAN }), headers: bosUstBilgi(), footers: bosAltBilgi(), children: icKapak },
    { properties: sayfa({ formatType: NumberFormat.LOWER_ROMAN }), headers: bosUstBilgi(), footers: bosAltBilgi(), children: onay },
    // Proje bildirimi (iii) → simgeler: küçük Roma rakamı, alt orta, 12 pt
    ...[bildirim, ozet, abstract, onsoz, icindekiler, simgeler].map((ogeler, i) => ({
      properties: sayfa(i === 0 ? { start: 3, formatType: NumberFormat.LOWER_ROMAN } : { formatType: NumberFormat.LOWER_ROMAN }),
      headers: bosUstBilgi(), footers: { default: new Footer({ children: [numaraPar(AlignmentType.CENTER)] }) }, children: ogeler })),
    // Ana metin: 1, 2, 3 … üst sağ
    { properties: sayfa({ start: 1, formatType: NumberFormat.DECIMAL }),
      headers: { default: new Header({ children: [numaraPar(AlignmentType.RIGHT)] }) }, footers: bosAltBilgi(),
      children: govde },
  ],
});

function jszipBul() {
  try { return require("jszip"); } catch (e) {
    return require(require.resolve("jszip", { paths: [path.dirname(require.resolve("docx"))] }));
  }
}
const cikti = process.argv[2] || path.join(__dirname, "Bitirme_Projesi_Raporu.docx");
Packer.toBuffer(belge).then(async (buf) => {
  // ilk ana metin paragrafı sayfa sonuyla başlamasın (bölüm zaten yeni sayfada başlar)
  const zip = await jszipBul().loadAsync(buf);
  let xml = await zip.file("word/document.xml").async("string");
  xml = xml.replace(/<w:pBdr>(<w:top [^>]*\/>)(<w:bottom [^>]*\/>)(<w:left [^>]*\/>)(<w:right [^>]*\/>)<\/w:pBdr>/g,
    (m, t, b, l, r) => `<w:pBdr>${t}${l}${b}${r}</w:pBdr>`);
  zip.file("word/document.xml", xml);
  fs.writeFileSync(cikti, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("yazildi:", cikti, "| şekil/çizelge/denklem bölüm sayacı:", bolum);
});
