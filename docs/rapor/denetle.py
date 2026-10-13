"""
Rapor biçim kurallarını denetler: Arial, gövde 12 pt, başlıklar 14 pt kalın, renk ve emoji yok,
gerçek tablolar, sıralı ve ortalı-kalın-italik "Tablo N:" / "Şekil N:" açıklamaları.

    python docs/rapor/denetle.py Proje_Raporu.docx
"""
import re
import sys
import zipfile

from docx import Document

yol = sys.argv[1] if len(sys.argv) > 1 else "Proje_Raporu.docx"
d = Document(yol)
z = zipfile.ZipFile(yol)
sorunlar = []

stiller = z.read("word/styles.xml").decode("utf-8")
docdef = re.search(r"<w:docDefaults>.*?</w:docDefaults>", stiller, re.S).group(0)
if not ('w:ascii="Arial"' in docdef and '<w:sz w:val="24"/>' in docdef):
    sorunlar.append("varsayılan yazı tipi Arial 12 değil")
stil_id = {s.style_id: s for s in d.styles}
for ad in ("Heading1", "Heading2", "Heading3"):
    f = stil_id[ad].font
    if not (f.name == "Arial" and f.size.pt == 14 and f.bold and str(f.color.rgb) == "000000"):
        sorunlar.append(f"başlık stili {ad}")


def paragraflar():
    yield from d.paragraphs
    for t in d.tables:
        for satir in t.rows:
            for h in satir.cells:
                yield from h.paragraphs


boyutlar = {}
emoji = re.compile("[\U0001F300-\U0001FAFF☀-⛿⭐]")
for p in paragraflar():
    if emoji.search(p.text):
        sorunlar.append(f"emoji: {p.text[:40]}")
    for r in p.runs:
        if r.font.name not in (None, "Arial"):
            sorunlar.append(f"yazı tipi {r.font.name}: {r.text[:30]}")
        baslik = p.style is not None and p.style.style_id.startswith("Heading")
        boyut = r.font.size.pt if r.font.size else (14 if baslik else 12)
        boyutlar[boyut] = boyutlar.get(boyut, 0) + 1

for tur in ("Tablo", "Şekil"):
    aciklamalar = [p for p in d.paragraphs if re.match(rf"{tur} \d+:", p.text)]
    numaralar = [int(re.match(rf"{tur} (\d+):", p.text).group(1)) for p in aciklamalar]
    if numaralar != list(range(1, len(numaralar) + 1)):
        sorunlar.append(f"{tur} numaraları sıralı değil: {numaralar}")
    for p in aciklamalar:
        if p.alignment != 1 or not all(r.bold and r.italic for r in p.runs):
            sorunlar.append(f"açıklama biçimi: {p.text[:40]}")
    print(f"{tur}: {len(aciklamalar)} açıklama")
if len(d.tables) != len([p for p in d.paragraphs if p.text.startswith("Tablo ")]):
    sorunlar.append("tablo sayısı ile tablo açıklaması sayısı farklı")

xml = z.read("word/document.xml").decode("utf-8")
renkler = set(re.findall(r'w:color w:val="([0-9A-Fa-f]{6})"', xml)) | set(re.findall(r'w:color="([0-9A-Fa-f]{6})"', xml))
golge = re.findall(r'<w:shd [^>]*w:fill="(?!auto|FFFFFF)[^"]*"', xml)
if renkler - {"000000"} or golge:
    sorunlar.append(f"renk/gölge: {renkler} {len(golge)}")
gorseller = [n for n in z.namelist() if n.startswith("word/media/") and not n.endswith("/")]

print("tablo:", len(d.tables), "| görsel:", len(gorseller), "| punto dağılımı:", boyutlar)
print("başlık:", sum(1 for p in d.paragraphs if p.style is not None and p.style.style_id in ("Heading1", "Heading2")))
print("kelime (yaklaşık):", sum(len(p.text.split()) for p in paragraflar()))
print("SORUNLAR:", sorunlar or "yok")
sys.exit(1 if sorunlar else 0)
