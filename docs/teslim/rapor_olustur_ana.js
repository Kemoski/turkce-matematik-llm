// Bitirme projesi raporu — Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği
// "Proje Raporu Yazım Kılavuzu" (2023) kurallarına göre.
//   python docs/teslim/rapor_ana_olustur.py  (bu dosya oradan üretilir; elle düzenlenmez)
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
const AY_YIL = "ARALIK-2026";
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
const OZET = "Bu çalışmada, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı büyük dil modelleriyle Türkçe matematik sorularını çözen ve üretilen cevabın doğruluğunu modelden bağımsız yöntemlerle denetleyen bir sistem geliştirilmiştir. Sistem; sözel problem, denklem, fonksiyon ve sayılar konularında, Kolay, Orta ve Zor olarak elle etiketlenmiş 1,162 soruluk bir set üzerinde altı modelle (gemma4:e4b, qwen3.5:9b, qwen3.5:4b, qwen2.5-coder:7b, phi4-mini ve phi3.5-mini) ve beş çözüm yöntemiyle (doğrudan cevap, düşünce zinciri, öz-tutarlılık, programla çözme ve programla çözmenin doğrulama katmanıyla birleştirilmesi) denenmiş, toplam 31,488 çözüm yapılmıştır. En yüksek doğruluk gemma4:e4b modeli ve düşünce zinciri yöntemiyle elde edilmiştir (%89.9). Düşünce zinciri altı modelin tamamında doğrudan cevaptan daha başarılı olmuştur. Programla çözme güçlü modellerde düşünce zincirinden 5–11 puan geride kalırken en zayıf modelde 10 puan daha başarılı olmuştur. Doğrulama katmanının yüksek güven verdiği cevaplar beş modelde %93–98 oranında doğrudur; düşük güven verilen cevaplarda bu oran %10–52’ye düşmektedir. Altı modelin tamamında doğruluk Kolay’dan Zor’a düzenli olarak azalmış, bu da elle yapılan zorluk etiketlemesinin tutarlı olduğunu göstermiştir. Aynı sorular İngilizce, Arapça ve Çince olarak da çözdürülmüş, dört dilde toplam 115,152 çözüm yapılmıştır. İngilizcede altı modelin tamamı Türkçeden anlamlı olarak daha başarılı olmuş (+4 ile +35 puan), fark zayıf modellerde ve sözel ile sayılar sorularında büyümüştür. Çince beş modelde Türkçeden daha başarılı, Arapçada ise sonuç modele bağlı olmuştur (−8.6 ile +12.6 puan); modellerin doğruluk sırası dört dilde de aynı kalmıştır. Aynı deneyin iki bilgisayarda tekrarlanması, sıcaklık 0’a rağmen doğruluğun 2 puana kadar değişebildiğini göstermiştir. Raporda ayrıca literatürdeki çözüm ve doğrulama yöntemleri, kullanıldıkları veri kümeleri ve bildirilen sonuçlarıyla incelenmiş ve bu çalışmanın sonuçlarıyla karşılaştırılmıştır.";
const ANAHTAR = "Anahtar Kelimeler: Büyük dil modelleri, cevap doğrulama, düşünce zinciri, güven kalibrasyonu, matematiksel akıl yürütme, program destekli çözüm, Türkçe";
const ABSTRACT = "In this study, a system that solves Turkish mathematics questions with open-source large language models running locally on a personal computer and verifies the produced answers with model-independent methods has been developed. The system was evaluated on a set of 1,162 questions on word problems, equations, functions and number theory, manually labelled as Easy, Medium and Hard, with six models (gemma4:e4b, qwen3.5:9b, qwen3.5:4b, qwen2.5-coder:7b, phi4-mini and phi3.5-mini) and five solution methods (direct answering, chain of thought, self-consistency, program-aided solving and program-aided solving combined with a verification layer), for a total of 31,488 solutions. The highest accuracy was obtained with gemma4:e4b and chain of thought (89.9%). Chain of thought outperformed direct answering for all six models. Program-aided solving was 5–11 points behind chain of thought for the strong models, but 10 points ahead for the weakest model. Of the answers labelled high confidence by the verification layer, 93–98% were correct for five models, while only 10–52% of low-confidence answers were correct. For all six models, accuracy decreased steadily from Easy to Hard, which shows that the manual difficulty labelling is consistent. The same questions were also solved in English, Arabic and Chinese, for a total of 115,152 solutions in four languages. In English, all six models were significantly more accurate than in Turkish (+4 to +35 points), and the gap was larger for weak models and for word problems and number theory. Chinese was more accurate than Turkish for five models, while in Arabic the effect depended on the model (−8.6 to +12.6 points); the accuracy ranking of the models was the same in all four languages. Repeating the same experiment on two computers showed that, despite a temperature of 0, accuracy can vary by up to 2 points. The report also reviews solution and verification methods in the literature together with the datasets they were evaluated on and the reported results, and compares them with the results of this study.";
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
  ["GA", "Güven aralığı"],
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
P("Wei ve ark. (2022), Wang ve ark. (2023) ve Gao ve ark. (2023) çalışmaları, yöntemlerini İngilizce sorular ve PaLM 540B ile Codex gibi bulut üzerinde çalışan çok büyük modellerle sınamıştır. Türkçe sorular ve kişisel bir bilgisayarda çalışabilen küçük modeller için hangi çözüm yönteminin ne kadar başarılı olduğu ve cevapların doğruluğunun nasıl denetlenebileceği yeterince incelenmemiştir. Yerel çalışan modeller veri gizliliği, maliyet ve internet bağlantısı gerektirmemesi açısından önemli avantajlar sağladığından, bu modellerin Türkçe matematik sorularındaki davranışının ölçülmesi pratik bir değer taşımaktadır.");
P("Bu projenin amacı, 8 GB ekran kartı belleğine sahip bir dizüstü bilgisayarda yerel olarak çalışan 4–9 milyar parametreli açık kaynaklı modellerle Türkçe matematik sorularını çözen ve üretilen cevabın doğruluğunu modelden bağımsız yöntemlerle denetleyen bir sistem geliştirmektir. Çalışma iki araştırma sorusuna sayısal bir cevap aramaktadır: (1) Hangi model ve çözüm yöntemi kombinasyonu Türkçe matematik sorularında en doğru sonucu vermektedir? (2) Modelden bağımsız bir doğrulama katmanı doğru ve yanlış cevapları birbirinden ayırabilmekte ve “emin değilim” demesi gereken durumları tanıyabilmekte midir?");
P("Çalışmanın özgün yönleri şunlardır: literatürdeki beş çözüm yöntemi aynı Türkçe soru seti ve aynı koşullarda altı yerel modelle karşılaştırılmıştır; soru seti dört konu ve üç zorluk seviyesinde, model sonuçlarına bakılmadan elle etiketlenmiş 1,162 sorudan oluşmaktadır; doğrulama, modelin kendisine sorulmadan kod çalıştırma ve iki bağımsız çözümün uzlaşmasıyla yapılmakta ve her cevap için bir güven etiketi üretilmektedir; aynı sorular İngilizce, Arapça ve Çince olarak da çözdürülerek dilin etkisi ölçülmüştür.");
P("Raporun ikinci bölümünde dil modellerinin matematiksel temelleri, literatürdeki matematik veri kümeleri, çözüm ve doğrulama yöntemleri formülleri ve örnekleriyle incelenmekte ve çalışmaların bildirdiği sonuçlar karşılaştırılmaktadır. Üçüncü bölümde kullanılan donanım ve modeller, soru havuzunun nasıl oluşturulduğu, çözüm yöntemleri, doğrulama katmanı ve değerlendirme ölçütleri açıklanmaktadır. Dördüncü bölümde ana deneyin sonuçları sunulmakta, Bölüm 4.7’de sonuçların iki bilgisayar arasında tekrarlanabilirliği incelenmekte, Bölüm 4.8’de dil deneyinin bulguları verilmekte ve Bölüm 4.9’da sonuçlar literatürle karşılaştırılmaktadır. Beşinci bölümde sonuçlar özetlenmekte ve sonraki çalışmalar için öneriler verilmektedir.");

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
P("Olasılıklar hesaplandıktan sonra token iki şekilde seçilebilir. Açgözlü kod çözmede (~greedy decoding~) her adımda en yüksek olasılıklı token seçilir (Eşitlik 2.3); bu yöntem τ = 0 ayarına karşılık gelir ve kuramsal olarak aynı girdi için her zaman aynı cevabı üretir. Uygulamada ise farklı bilgisayarlarda yapılan hesaplardaki çok küçük sayısal farklar seçilen token’ı değiştirebilmektedir (Bölüm 4.7). Örneklemede (~sampling~) ise token olasılığıyla orantılı olarak rastgele seçilir; örneğin τ = 1’de “29” token’ı her 100 denemenin yaklaşık 24’ünde seçilir. Bu projede deneylerin tekrarlanabilir olması için sıcaklık 0 alınmış, farklı çözüm yollarına ihtiyaç duyan öz-tutarlılık yönteminde ise 0.7 kullanılmıştır (Bölüm 3.3).");
DENKLEM("yₜ = arg maxⱼ p(j)");
H3("Yönlendirme ve az örnekli öğrenme");
P("Büyük dil modelleri yeniden eğitilmeden, yalnızca girdinin değiştirilmesiyle farklı görevlere uyarlanabilir. Modele verilen ve talimat ile sorudan oluşan bu girdi metnine ~prompt~ (istem) denir. Az örnekli yönlendirmede (~few-shot prompting~) modele önce k adet çözülmüş örnek (x₁, y₁), …, (x_k, y_k), ardından yeni soru x verilir. Model bu örneklerdeki kalıbı fark ederek yeni soruyu aynı biçimde cevaplar; parametreler (θ) değişmez. Örnek verilmeden yalnızca talimatla yapılan yönlendirmeye ise sıfır örnekli (~zero-shot~) yönlendirme denir. Bu bölümde incelenen çözüm yöntemlerinin çoğu, prompt’un içeriğini ya da çıktının üretilme ve kullanılma biçimini değiştirerek çalışır.");

H2("Matematik Problemi Veri Kümeleri");
P("Bölüm 2.3’te incelenen Wei ve ark. (2022), Wang ve ark. (2023) ve Gao ve ark. (2023) çalışmaları, sonuçlarını büyük ölçüde GSM8K, SVAMP ve AQuA gibi ortak veri kümeleri üzerinde raporlamaktadır. Bu veri kümelerinin bilinmesi, literatürdeki sonuçların hangi tür sorular için geçerli olduğunu anlamak açısından önemlidir. Çizelge 2.2’de bu bölümde adı geçen başlıca veri kümeleri ve bu projedeki kullanımları özetlenmiştir.");
CIZELGE("Literatürde kullanılan başlıca matematik veri kümeleri", ["Veri kümesi", "Kaynak", "Büyüklük", "İçerik", "Bu projede"], [
  ["GSM8K", "Cobbe ve ark., 2021", "≈8,500 (1,319 test)", "İlkokul düzeyi, 2–8 adımlı sözel problemler", "Türkçe sürümü kullanıldı"],
  ["gsm8k_tr-v0.2", "Anonymous, 2026a", "1,317 test", "GSM8K’nin insan denetimli Türkçe çevirisi", "Sözel soruların kaynağı"],
  ["MATH", "Hendrycks ve ark., 2021", "12,500", "Lise ve yarışma düzeyi; 7 konu, 5 zorluk seviyesi", "Denklem, fonksiyon ve sayılar sorularının kaynağı"],
  ["DeepMind Mathematics", "Saxton ve ark., 2019", "Modül başına 2 milyon", "Kurallarla üretilmiş cebir, aritmetik ve polinom soruları", "Denklem ve fonksiyon sorularının kaynağı"],
  ["SVAMP", "Patel ve ark., 2021", "1,000", "Küçük değişikliklerle sağlamlık sınaması yapılan basit problemler", "Kullanılmadı"],
  ["MultiArith", "Roy ve Roth, 2015", "600", "Çok adımlı basit aritmetik problemleri", "Kullanılmadı"],
  ["AQuA", "Ling ve ark., 2017", "≈100,000 (254 test)", "Beş şıklı cebir problemleri", "Kullanılmadı"],
], [1.15, 1.35, 1.1, 2.3, 1.4]);
P("Bu veri kümelerinin neredeyse tamamı İngilizcedir ve literatürdeki sonuçlar çoğunlukla bulut üzerinde çalışan, yüz milyarlarca parametreli modellerle elde edilmiştir. Türkçe sorular için kullanılabilecek kaynaklar ise genellikle İngilizce kümelerin çevirisidir; çeviri sırasında birim, sayı biçimi ya da anlam kaybı oluşabilmektedir (Bölüm 3.2.2). Bu durum, literatürdeki yöntemlerin Türkçe sorular ve küçük yerel modeller için ayrıca sınanması gerektiğini göstermektedir.");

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
P("Kalibrasyonu ölçmek için en yaygın ölçüt beklenen kalibrasyon hatasıdır (~Expected Calibration Error~, ECE): tahminler güven değerlerine göre gruplara ayrılır ve her grubun ortalama güveni ile gerçek doğruluğu arasındaki fark, grubun büyüklüğüyle ağırlıklandırılarak toplanır (Guo ve ark., 2017). Bu projede kullanılan hesaplama biçimi Bölüm 3.5’te Eşitlik 3.3 ile verilmiştir. Bir diğer ölçüt olan Brier skoru, her tahminin güveni gᵢ ile gerçek sonucu cᵢ (doğru: 1, yanlış: 0) arasındaki karesel farkların ortalamasıdır (Eşitlik 2.17). Her iki ölçüt de 0’a yaklaştıkça güven skorları daha güvenilir demektir.");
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
P("Çizelge 2.5’teki sonuçlar bu projenin beklentilerini de belirlemiştir: düşünce zincirinin doğrudan cevaba göre belirgin bir artış sağlaması, PAL’ın hesap hatalarını azaltması, öz-tutarlılığın doğruluğu az da olsa artırması ve oy oranının anlamlı bir güven göstergesi olması beklenmiştir. Bu beklentilerin küçük yerel modellerde ve Türkçe sorularda ne ölçüde gerçekleştiği Bölüm 4.9’da tartışılmaktadır.");
H2("Değerlendirmede Kullanılan İstatistiksel Yöntemler");
P("Küçük örneklemlerde ölçülen doğruluk oranının belirsizliğini ifade etmek için Wilson (1927) tarafından önerilen güven aralığı, oranın 0 ya da 1’e yakın olduğu durumlarda da güvenilir sonuç verdiği için tercih edilmiştir. Aynı sorular üzerinde iki sistemin doğruluk farkının anlamlılığını sınamak için ise yalnızca iki sistemden birinin doğru bildiği soruları dikkate alan McNemar (1947) testi kullanılmıştır.");

// ======================================================================
// 3. MATERYAL VE YÖNTEM
// ======================================================================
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
P("Literatürden alınan beş çözüm yöntemi uygulanmıştır (Çizelge 3.4). Yöntemlerin hiçbiri model eğitimi gerektirmez; tümü hazır bir modelin üzerine eklenen çalışma biçimleridir. Tüm modellere aynı prompt şablonları, yani talimat ve sorudan oluşan aynı girdi metinleri gönderilmiştir. Modellerden nihai cevabı \\boxed{} işaretinin içine yazmaları istenmiştir; bu işaret, matematik formüllerini yazmak için yaygın olarak kullanılan LaTeX biçimlendirme dilinden alınmıştır ve cevabın çözüm metninden otomatik olarak ayıklanmasını sağlar. Sıcaklık, modelin bir sonraki token’ı seçerken ne kadar rastgele davranacağını belirleyen ayardır (Bölüm 2.1.2). Sıcaklık 0 alındığında model her adımda en olası token’ı seçer; böylece aynı soru tekrar sorulduğunda aynı cevabın üretilmesi amaçlanmıştır. Yalnızca öz-tutarlılık yöntemi farklı çözüm yolları üretebilmek için 0.7 sıcaklık kullanmaktadır. Prompt şablonları EK-2’de verilmiştir.");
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
P("Bu bölümde 1,162 soruluk ana setle yapılan deneyin bulguları sunulmaktadır. Altı model ve beş yöntemle toplam 31,488 çözüm yapılmıştır. Bölüm 4.8’de aynı soruların İngilizce, Arapça ve Çince çözümleri Türkçe sonuçlarla karşılaştırılmaktadır. Her sorunun her model ve yöntemdeki doğru/yanlış sonucu ayrı bir hesap tablosu dosyasında verilmiş, bir örneği EK-5’te gösterilmiştir.");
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
H2("Sonuçlar");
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
H2("Öneriler");
P("Sonraki çalışmalar için şu öneriler sunulmaktadır:");
MADDE([
  "İki proje üyesinin aynı 30’ar soruyu bağımsız olarak etiketlemesi ve aralarındaki uyumun Cohen kappa katsayısıyla ölçülmesi önerilmektedir.",
  "Aynı modelin iki yolunun aynı yanlışta buluşmasını azaltmak için düşünce zincirini bir modelle, PAL’ı başka bir modelle çalıştıran çapraz doğrulamanın denenmesi önerilmektedir.",
  "Sorulardan fonksiyon ifadesini ve hedef değeri çıkaran bir katmanla yerine koyma testinin ana setteki denklem ve fonksiyon sorularında da uygulanması önerilmektedir.",
  "Matematiğe özel modellerin (örneğin MiMo-7B-RL) daha uzun yanıt sınırıyla ve bulut üzerinde çalışan büyük modellerin üst sınır referansı olarak denenmesi önerilmektedir.",
  "Arapça ve Çince çevirilerin ana dili bu diller olan kişilerce denetlenmesi ve Türkçe metinlerin İngilizceye geri çevrilerek özgün metinle karşılaştırılması, dil farkının çeviri kaynaklı kısmını ayırmak için önerilmektedir.",
  "Türkçe sorunun önce İngilizceye çevrilip sonra çözülmesinin doğruluğu artırıp artırmadığı ve fotoğraftan soru okuma ileride incelenebilecek konulardır.",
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
  "Saxton, D., Grefenstette, E., Hill, F. and Kohli, P., 2019, Analysing mathematical reasoning abilities of neural models, ~The Seventh International Conference on Learning Representations (ICLR 2019)~, New Orleans.",
  "Shi, F., Suzgun, M., Freitag, M., Wang, X., Srivats, S., Vosoughi, S., Chung, H. W., Tay, Y., Ruder, S., Zhou, D., Das, D. and Wei, J., 2023, Language models are multilingual chain-of-thought reasoners, ~The Eleventh International Conference on Learning Representations (ICLR 2023)~, Kigali.",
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
// Ek çizelgeleri numarasız (şablondaki gibi)
function EK_TABLO(basliklar, satirlar, oranlar) {
  const toplam = oranlar.reduce((a, b) => a + b, 0);
  const g = oranlar.map((o) => Math.floor((GENISLIK * o) / toplam));
  g[g.length - 1] += GENISLIK - g.reduce((a, b) => a + b, 0);
  const kenar = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const hucre = (m, i, baslik) => new TableCell({
    width: { size: g[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    borders: { top: kenar, left: kenar, bottom: kenar, right: kenar }, margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [new Paragraph({ spacing: { line: SATIR_10, before: 0, after: 0 }, alignment: baslik || i >= 4 ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: runs(String(m), { size: KUCUK, bold: baslik || undefined }) })] });
  govde.push(new Table({ alignment: AlignmentType.CENTER, width: { size: GENISLIK, type: WidthType.DXA }, columnWidths: g,
    rows: [new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, i, true)) }),
      ...satirlar.map((s) => new TableRow({ cantSplit: true, children: s.map((m, i) => hucre(m, i, false)) }))] }));
}
EK(1, "PROJE KONTROL LİSTESİ");
EK_TABLO(["Kontrol Edilecek Hususlar", "Evet", "Hayır"], [
  ["Sayfa yapısı uygun mu?", "", ""],
  ["Şekil ve çizelge başlık ve içerikleri uygun mu?", "", ""],
  ["Denklem yazımları uygun mu?", "", ""],
  ["İç kapak, onay sayfası, Proje bildirimi, özet, abstract, önsöz ve/veya teşekkür uygun yazıldı mı?", "", ""],
  ["Proje yazımı; Giriş, Kaynak Araştırması, Materyal ve Yöntem (veya Teorik Esaslar), Araştırma Bulguları ve Tartışma, Sonuçlar ve Öneriler sıralamasında mıdır?", "", ""],
  ["Kaynaklar soyadı sırasına göre verildi mi?", "", ""],
  ["Kaynaklarda verilen her bir yayına proje içerisinde atıfta bulunuldu mu?", "", ""],
  ["Kaynaklar açıklanan yazım kuralına uygun olarak yazıldı mı?", "", ""],
  ["Proje içerisinde kullanılan şekil ve çizelgelerde kullanılan ifadeler Türkçe’ye çevrilmiş mi? (Latince ve Özel kelimeler hariçtir)", "", ""],
  ["Projenin içindekiler kısmı, proje içerisinde verilen başlıklara uygun hazırlanmış mı?", "", ""]
], [6, 0.8, 0.8]);
govde.push(bos());
P("Yukarıdaki verilen cevapların doğruluğunu kabul ediyorum.");
govde.push(bos());
EK_TABLO(["", "Unvanı Adı SOYADI", "İmza"], [
  ["Öğrenci", "Ali Kemal AKDENİZ", ""], ["Öğrenci", "İkbal GÖKÇE", ""], ["Danışman", "", ""],
], [1.2, 3, 2]);
govde.push(bos());
govde.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10 }, children: runs("*Bitirme projesi/araştırma projeleri Teknoloji Fakültesi proje yazım kurallarına uygun olarak hazırlanmalıdır. Projeler teslim edilmeden önce yukarıdaki kontrol listesi öğrenci ve danışman tarafından imzalanmalıdır. Bu sayfa tez teslimi esnasında en üst sayfa olarak verilmelidir.", { size: KUCUK }) }));
govde.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: SATIR_10 }, children: runs("*Proje ilk savunmaya sunulacağında spiral cilt veya clip dosya formunda teslim edilmelidir.", { size: KUCUK }) }));
EK(2, "PROMPT ŞABLONLARI");
P("Tüm modellere aynı şablonlar gönderilmiştir. Şablonlardaki {soru} ifadesinin yerine çözülecek soru yerleştirilir. Ana deneyde kullanılan v2 sürümündeki şablonlar aşağıda verilmiştir.");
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
EK(3, "ANA SET KAYIT BİÇİMİ VE ÖRNEK SORU");
P("Ana setin soruları dört etiketleme dosyasından (sözel, denklem, fonksiyon ve sayılar) bir yazılım aracıyla seçilerek her satırı bir soru olan JSON Lines dosyasına yazılmıştır. Etiketleme dosyalarının sütunları soru kimliği, konu, Türkçe ve İngilizce soru metni, cevap, kaynak veri kümesindeki zorluk bilgisi, zorluk önerisi ve etiketleyicinin verdiği zorluktur. Aşağıda ana setten bir soru kaydı verilmiştir.");
KOD("{\"id\": \"DM-polynomials__evaluate_3039\", \"kaynak\": \"DeepMind\", \"tur\": \"fonksiyon\", \"zorluk\": 1, \"zorluk_etiket\": \"Kolay\", \"soru\": \"x(o) = -8*o**2 - 1599*o - 9314 olsun. x(-6) değerini bulunuz.\", \"dil\": \"tr\", \"dogru_cevap\": -8.0, \"yazim\": \"standart\", \"dogrulama\": null, \"etiketleyen\": null}", "Courier New", 18);
EK(4, "YAZILIMIN KLASÖR YAPISI VE ÇALIŞTIRILMASI");
P("Yazılımın kaynak kodu ve testleri bir yazılım deposunda tutulmaktadır. Veri kümeleri, etiketleme dosyaları ve deney kayıtları lisans ve boyut nedeniyle depoya dâhil edilmemiştir. Klasör yapısı ve temel komutlar aşağıda verilmiştir.");
KOD(`cozucu/        çekirdek paket: model istemcisi, cevap ayıklama, ön kontrol
  solvers/     beş çözüm yöntemi ve prompt şablonları
  verifiers/   kod çalıştırma, uzlaşma, yerine koyma, güven skoru
data/          ana set kurma, etiket uyumu, soru üreticileri
eval/          deney (calistir, partlar), analiz ve hesap tablosu raporu
api/, web/     web arayüzü (sunucu ve HTML/CSS/JavaScript)
tests/         398 otomatik test

# kütüphanelerin kurulumu (sürümleri sabit)
pip install -r requirements.lock.txt
# etiketleme dosyalarından ana setin kurulması
python -m data.ana_set_olustur --hucre 100
# deney: bitmemiş tüm parçalar, kesilirse kaldığı yerden devam eder
python -m eval.partlar hepsi --model gemma4:e4b,qwen3.5:9b
# dil deneyi: İngilizce set, Arapça/Çince çeviri, çözüm ve karşılaştırma
python -m data.ana_set_olustur --dil en
python -m data.cevir --dil ar
python -m eval.partlar hepsi --dil ar --model gemma4:e4b
python -m eval.dil_karsilastir --dil hepsi
# analiz: tablolar, grafikler ve soru bazında sonuçlar
python -m eval.analiz --sonuclar results/ana`, "Courier New", 18);
EK(5, "SORU BAZINDA SONUÇLARIN ÖRNEĞİ");
P("Her sorunun altı model ve beş yöntemdeki doğru/yanlış sonucu, raporla birlikte teslim edilen hesap tablosu dosyasında 1,162 soru için ayrı ayrı verilmiştir. Aşağıda her konu ve zorluk hücresinin ilk sorusu için düşünce zinciri yönteminin sonuçları gösterilmiştir (✓ doğru, ✗ yanlış). “No” sütunu, sorunun hesap tablosundaki sıra numarasıdır.");
EK_TABLO(["No", "Soru kimliği", "Konu", "Zorluk", "Gemma", "Qwen 9B", "Qwen 4B", "Coder", "Phi-4", "Phi-3.5"], [
  ["1", "gsm8k_656", "Sözel", "Kolay", "✓", "✓", "✓", "✗", "✓", "✗"],
  ["101", "gsm8k_284", "Sözel", "Orta", "✓", "✓", "✓", "✗", "✓", "✗"],
  ["201", "gsm8k_445", "Sözel", "Zor", "✓", "✓", "✗", "✓", "✓", "✗"],
  ["301", "DM-linear_1d-train_easy_066", "Denklem", "Kolay", "✓", "✓", "✓", "✓", "✓", "✗"],
  ["401", "MATH-algebra-test_167", "Denklem", "Orta", "✓", "✓", "✓", "✓", "✓", "✓"],
  ["501", "MATH-int_algebra-train_5003", "Denklem", "Zor", "✓", "✓", "✓", "✓", "✗", "✗"],
  ["601", "DM-polynomials__evaluate_3039", "Fonksiyon", "Kolay", "✓", "✓", "✓", "✓", "✓", "✗"],
  ["698", "MATH-algebra-train_1532", "Fonksiyon", "Orta", "✓", "✓", "✓", "✓", "✗", "✗"],
  ["798", "MATH-algebra-test_1080", "Fonksiyon", "Zor", "✓", "✓", "✓", "✓", "✓", "✓"],
  ["898", "MATH-number_theory-train_1221", "Sayılar", "Kolay", "✓", "✓", "✗", "✗", "✗", "✗"],
  ["998", "MATH-number_theory-train_1023", "Sayılar", "Orta", "✓", "✓", "✓", "✗", "✓", "✗"],
  ["1098", "MATH-number_theory-train_689", "Sayılar", "Zor", "✓", "✓", "✓", "✗", "✓", "✗"]
], [0.6, 3.1, 1.1, 0.8, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75]);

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
const cikti = process.argv[2] || path.join(__dirname, "Bitirme_Projesi_Raporu_Ana_Deney.docx");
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
