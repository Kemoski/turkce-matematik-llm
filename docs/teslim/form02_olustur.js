// FORM02 — Proje İlerleme Takip Formu (orijinal .doc formun tablo düzeniyle yeniden kurulmuş, doldurulmuş hâli)
//   cd docs/teslim && node form02_olustur.js
// Sütun genişlikleri orijinal formdan (pt) alınmıştır; 1 pt = 20 DXA.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType,
  BorderStyle, ImageRun, VerticalAlign,
} = require("docx");

const FONT = "Times New Roman";
const ISARET_FONT = "Segoe UI Symbol";
const BOS_KUTU = "☐", DOLU_KUTU = "☒";
const PT = 20;

// ---------- Form verisi ----------
const BASLIK = "Yerel Büyük Dil Modelleri ile Türkçe Matematik Sorularının Çözümü ve Cevap Doğrulama Sistemi";
const OGRENCILER = [
  { no: "233301065", ad: "Ali Kemal", soyad: "AKDENİZ" },
  { no: "233301038", ad: "İkbal", soyad: "GÖKÇE" },
];
const TURLER = [
  [["Proje Tabanlı Öğrenme", false], ["Proje Yönetimi", false], ["Mühendislik Tasarımı", false]],
  [["Yazılım Projesi", true], ["Donanım Projesi", false], ["Bilgisayar Mühendisliği Uygulamaları", false]],
];

// ---------- Yardımcılar ----------
const kenar = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const kenarlar = { top: kenar, bottom: kenar, left: kenar, right: kenar };
const yazi = (text, ek = {}) => new TextRun({ text, font: FONT, size: 22, ...ek });
const kutu = (dolu) => new TextRun({ text: dolu ? DOLU_KUTU : BOS_KUTU, font: ISARET_FONT, size: 22 });

function hucre(icerik, genislikPt, ek = {}) {
  const cocuklar = (Array.isArray(icerik) ? icerik : [icerik]).map((p) =>
    p instanceof Paragraph ? p : new Paragraph({ children: typeof p === "string" ? [yazi(p, ek.yazi || {})] : p,
      alignment: ek.hiza || AlignmentType.LEFT, spacing: { before: 40, after: 40 } }));
  return new TableCell({
    width: { size: Math.round(genislikPt * PT), type: WidthType.DXA }, borders: kenarlar,
    verticalAlign: VerticalAlign.CENTER, margins: { left: 80, right: 80, top: 30, bottom: 30 },
    columnSpan: ek.birlestir, children: cocuklar,
  });
}
function tablo(genislikler, satirlar, yukseklik) {
  const toplam = genislikler.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: Math.round(toplam * PT), type: WidthType.DXA },
    columnWidths: genislikler.map((g) => Math.round(g * PT)),
    rows: satirlar.map((s) => new TableRow({ children: s, height: yukseklik ? { value: yukseklik, rule: "atLeast" } : undefined })),
  });
}
const kalin = (t) => [yazi(t, { bold: true })];
const bosluk = (pt = 3) => new Paragraph({ children: [], spacing: { before: 0, after: pt * 20 } });

// ---------- Belge ----------
const logo = fs.readFileSync(path.join(__dirname, "selcuk_tf_logo.png"));
const icerik = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
    children: [new ImageRun({ type: "png", data: logo, transformation: { width: 140, height: 73 } })] }),
  tablo([549.45], [[hucre([kalin("Proje İlerleme Takip Formu")].map((c) => new Paragraph({ children: c, alignment: AlignmentType.CENTER, spacing: { before: 60, after: 60 } })), 549.45)]]),
  new Paragraph({ children: [yazi("Proje Danışmanı tarafından doldurulacaktır.", { italics: true })], spacing: { before: 60, after: 60 } }),
  tablo([47.95, 501.5], [[
    hucre([kalin("Türü")], 47.95),
    hucre(TURLER.map((satir) => new Paragraph({ spacing: { before: 30, after: 30 }, children: satir.flatMap(([ad, dolu], i) =>
      [kutu(dolu), yazi(` ${ad}` + (i < satir.length - 1 ? "        " : ""))]) })), 501.5),
  ]]),
  bosluk(),
  tablo([549.45], [[hucre([kalin("Projeyi Yapan Öğrenci(ler)")], 549.45)]]),
  tablo([23.45, 74.1, 82.2, 81.3, 84.8, 127.3, 76.3], [
    ["", "No", "Adı", "Soyadı", "Tel", "e-mail", "İmza"].map((b, i) =>
      hucre([kalin(b)], [23.45, 74.1, 82.2, 81.3, 84.8, 127.3, 76.3][i], { hiza: AlignmentType.CENTER })),
    ...OGRENCILER.map((o, sira) => [String(sira + 1), o.no, o.ad, o.soyad, "", "", ""].map((d, i) =>
      hucre(d, [23.45, 74.1, 82.2, 81.3, 84.8, 127.3, 76.3][i], { hiza: i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT }))),
  ], 420),
  bosluk(),
  tablo([111.75, 437.7], [[hucre([kalin("Proje Başlığı")], 111.75), hucre(BASLIK, 437.7)]], 560),
];
for (const n of [1, 2, 3]) {
  icerik.push(
    bosluk(),
    tablo([111.75, 238.5, 75.45, 123.75], [[hucre([kalin(`${n}. Görüşme`)], 111.75), hucre("", 238.5), hucre([kalin("Tarih")], 75.45), hucre("", 123.75)]], 400),
    tablo([111.75, 437.7], [[hucre([kalin("Düşünceler")], 111.75), hucre("", 437.7)]], 950),
    tablo([111.75, 137.85, 140.15, 159.7], [[hucre([kalin("Danışman İmza")], 111.75), hucre("", 137.85), hucre([kalin("Öğrenci(ler) İmza")], 140.15), hucre("", 159.7)]], 480),
  );
}
icerik.push(
  bosluk(),
  tablo([549.45], [
    [hucre([kalin("Proje Sonucu:")], 549.45)],
    [hucre([
      new Paragraph({ spacing: { before: 40, after: 40 }, children: [kutu(false), yazi(" Öğrenci(ler) proje sınavına girebilir(ler).")] }),
      new Paragraph({ spacing: { before: 40, after: 40 }, children: [kutu(false), yazi(" Proje Başarısız olmuştur.   (Proje Notu:   "), kutu(false),
        yazi(" Devamsız   "), kutu(false), yazi(" Başarısız)")] }),
    ], 549.45)],
  ]),
  tablo([84.8, 223.5, 73.1, 168.05], [[hucre([kalin("Danışmanın Adı-Soyadı")], 84.8), hucre("", 223.5), hucre([kalin("Danışman İmzası")], 73.1), hucre("", 168.05)]], 560),
);

const belge = new Document({
  creator: "Ali Kemal Akdeniz, İkbal Gökçe",
  title: "Proje İlerleme Takip Formu",
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 454, bottom: 454, left: 458, right: 458 } } },
    children: icerik,
  }],
});
const cikti = process.argv[2] || path.join(__dirname, "FORM02_Proje_Ilerleme_Takip_Formu.docx");
Packer.toBuffer(belge).then((b) => { fs.writeFileSync(cikti, b); console.log("yazildi:", cikti); });
