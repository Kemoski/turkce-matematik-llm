"""
Bölüm sunum şablonuna (sablon.pptx) göre ana deney sunumu.

    uv run --no-project --with python-pptx --with defusedxml --with lxml python docs/teslim/sunum_olustur.py \
        <sablon.pptx> <cikti.pptx> <pptx_beceri_klasoru>

Şablon yoksa daha önce üretilmiş sunumun içeriği yenilenir (kapak, içindekiler ve şablon öğeleri korunur):
    ... python docs/teslim/sunum_olustur.py --guncelle <eski_sunum.pptx> <cikti.pptx>

Şablon slaytları (kapak, içindekiler, bölüm slaytları, teşekkür) çoğaltılır; grafikler PowerPoint'in kendi
grafikleridir (düzenlenebilir), veriler results/ana/analiz CSV dosyalarından okunur.
"""
import copy
import csv
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION, XL_TICK_LABEL_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt
from lxml import etree

BURASI = Path(__file__).resolve().parent
KOK = BURASI.parents[1]
ANALIZ = KOK / "results" / "ana" / "analiz"
SEKIL = BURASI / "sekiller"

SARI, LACI, MUREKKEP, GRI, ACIK = "FDCC14", "00234A", "1F1F1F", "5B5B5B", "F2F4F7"
BASLIK_FONT, GOVDE_FONT = "Bookman Old Style", "Cambria"
YONTEM_RENK = ["2A78D6", "EB6834", "1BAF7A", "EDA100", "E87BA4"]
MODEL_RENK = ["2A78D6", "EB6834", "1BAF7A", "EDA100", "E87BA4", "008300"]
ISIMLER = "Ali Kemal AKDENİZ – İkbal GÖKÇE"

MODELLER = [("gemma4:e4b", "Gemma 4 E4B"), ("qwen3.5:9b", "Qwen3.5 9B"), ("qwen3.5:4b", "Qwen3.5 4B"),
            ("qwen2.5-coder:7b", "Qwen2.5-Coder 7B"), ("phi4-mini:latest", "Phi-4-mini"),
            ("phi3.5:3.8b-mini-instruct-q4_K_M", "Phi-3.5-mini")]
YONTEMLER = [("zero_shot", "Doğrudan cevap"), ("cot", "Düşünce zinciri"), ("cot_sc", "Öz-tutarlılık"),
             ("pal", "Programla çözme"), ("pal_dogrulama", "PAL + doğrulama")]

# Şablon slaytı → kaç kez kullanılacak (sırayla): 1 kapak, 2 içindekiler, 3 giriş, 4 kaynak, 5 yöntem,
# 6 sonuçlar, 7 sonuçlar ve öneriler, 8 kaynaklar, 9 teşekkür
KULLANIM = {1: 1, 2: 1, 3: 1, 4: 2, 5: 6, 6: 9, 7: 3, 8: 1, 9: 1}
TOPLAM = sum(KULLANIM.values())


# ---------------------------------------------------------------- yapı: slaytları çoğalt
def cogalt(sablon: Path, hedef: Path, beceri: Path):
    with tempfile.TemporaryDirectory() as gecici:
        acik = Path(gecici) / "acik"
        zipfile.ZipFile(sablon).extractall(acik)
        for no, adet in KULLANIM.items():
            for _ in range(adet - 1):
                subprocess.run([sys.executable, str(beceri / "scripts" / "add_slide.py"), str(acik),
                                f"slide{no}.xml", "--after", f"slide{no}.xml"], check=True, capture_output=True)
        if hedef.exists():
            hedef.unlink()
        with zipfile.ZipFile(hedef, "w", zipfile.ZIP_DEFLATED) as z:
            icerik = acik / "[Content_Types].xml"
            z.write(icerik, "[Content_Types].xml")
            for f in sorted(acik.rglob("*")):
                if f.is_file() and f != icerik:
                    z.write(f, f.relative_to(acik).as_posix())


# ---------------------------------------------------------------- yardımcılar
def rgb(h):
    return RGBColor.from_string(h)


def sil(sekil):
    sekil._element.getparent().remove(sekil._element)


def bul(slayt, metin=None, ad=None):
    for s in slayt.shapes:
        if ad and s.name == ad:
            return s
        if metin and s.has_text_frame and metin in s.text_frame.text:
            return s
    return None


def metin_koy(sekil, metin):
    """İlk koşunun biçimini koruyarak metni değiştirir."""
    tf = sekil.text_frame
    p0 = tf.paragraphs[0]
    for p in tf.paragraphs[1:]:
        p._p.getparent().remove(p._p)
    kosular = p0.runs
    if not kosular:
        p0.add_run()
        kosular = p0.runs
    kosular[0].text = metin
    for r in kosular[1:]:
        r._r.getparent().remove(r._r)


def kutu(slayt, x, y, w, h, paragraflar, boyut=16, renk=MUREKKEP, font=GOVDE_FONT, hiza=PP_ALIGN.LEFT,
         dikey=MSO_ANCHOR.TOP, madde=False, aralik=6, kalin=False, ad=None):
    """paragraflar: str ya da (metin, {boyut, kalin, renk, italik}) listesi."""
    tb = slayt.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if ad:
        tb.name = ad
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = dikey
    tf.margin_left = tf.margin_right = Inches(0.05)
    tf.margin_top = tf.margin_bottom = Inches(0.03)
    for i, par in enumerate(paragraflar if isinstance(paragraflar, list) else [paragraflar]):
        metin, ops = (par, {}) if isinstance(par, (str, list)) else par
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = ops.get("hiza", hiza)
        p.space_after = Pt(ops.get("aralik", aralik))
        if madde and ops.get("madde", True):
            pPr = p._p.get_or_add_pPr()
            pPr.set("marL", str(Emu(Inches(0.28))))
            pPr.set("indent", str(-Emu(Inches(0.24))))
            bu = etree.SubElement(pPr, qn("a:buFont"))
            bu.set("typeface", "Arial")
            ch = etree.SubElement(pPr, qn("a:buChar"))
            ch.set("char", "•")
        for parca in (metin if isinstance(metin, list) else [(metin, {})]):
            t, o = (parca, {}) if isinstance(parca, str) else parca
            r = p.add_run()
            r.text = t
            f = r.font
            f.name = o.get("font", ops.get("font", font))
            f.size = Pt(o.get("boyut", ops.get("boyut", boyut)))
            f.bold = o.get("kalin", ops.get("kalin", kalin))
            f.italic = o.get("italik", ops.get("italik", False))
            f.color.rgb = rgb(o.get("renk", ops.get("renk", renk)))
    return tb


def kart(slayt, x, y, w, h, dolgu=ACIK, cizgi=None, sekil=MSO_SHAPE.ROUNDED_RECTANGLE, ad=None):
    s = slayt.shapes.add_shape(sekil, Inches(x), Inches(y), Inches(w), Inches(h))
    if ad:
        s.name = ad
    s.fill.solid()
    s.fill.fore_color.rgb = rgb(dolgu)
    if cizgi:
        s.line.color.rgb = rgb(cizgi)
        s.line.width = Pt(1)
    else:
        s.line.fill.background()
    s.shadow.inherit = False
    if sekil == MSO_SHAPE.ROUNDED_RECTANGLE:
        s.adjustments[0] = 0.08
    s.text_frame.text = ""
    return s


def sayi_karti(slayt, x, y, w, h, sayi, etiket, koyu=True):
    kart(slayt, x, y, w, h, LACI if koyu else ACIK)
    kutu(slayt, x + 0.15, y + 0.12, w - 0.3, h * 0.55, [(sayi, {"boyut": 34, "kalin": True})], font=BASLIK_FONT,
         renk=SARI if koyu else LACI, dikey=MSO_ANCHOR.MIDDLE)
    kutu(slayt, x + 0.15, y + h * 0.6, w - 0.3, h * 0.38, etiket, boyut=14, renk="FFFFFF" if koyu else MUREKKEP)


def tablo(slayt, x, y, w, satirlar, genislikler, satir_h=0.42, boyut=14, baslik_dolgu=LACI, renkler=None, kalin_sutun0=True):
    t = slayt.shapes.add_table(len(satirlar), len(satirlar[0]), Inches(x), Inches(y), Inches(w),
                               Inches(satir_h * len(satirlar))).table
    toplam = sum(genislikler)
    for j, g in enumerate(genislikler):
        t.columns[j].width = Inches(w * g / toplam)
    for i, satir in enumerate(satirlar):
        t.rows[i].height = Inches(satir_h)
        for j, deger in enumerate(satir):
            h = t.cell(i, j)
            h.margin_left = h.margin_right = Inches(0.08)
            h.margin_top = h.margin_bottom = Inches(0.03)
            h.vertical_anchor = MSO_ANCHOR.MIDDLE
            dolgu = baslik_dolgu if i == 0 else (renkler[i][j] if renkler and renkler[i][j] else ("FFFFFF" if i % 2 else ACIK))
            h.fill.solid()
            h.fill.fore_color.rgb = rgb(dolgu)
            tf = h.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT if j == 0 else PP_ALIGN.CENTER
            r = p.add_run()
            r.text = str(deger)
            r.font.name = GOVDE_FONT
            r.font.size = Pt(boyut)
            r.font.bold = i == 0 or (j == 0 and kalin_sutun0)
            koyu_zemin = i == 0 or (renkler and renkler[i][j] and renkler[i][j] in ("2A78D6", "1C5CAB", "0D366B", LACI))
            r.font.color.rgb = rgb("FFFFFF" if koyu_zemin else MUREKKEP)
    return t


def grafik_bicim(ch, boyut=12, legend=True, eksen_max=None, eksen_min=None):
    ch.font.size = Pt(boyut)
    ch.font.name = GOVDE_FONT
    ch.font.color.rgb = rgb(GRI)
    ch.has_legend = legend
    if legend:
        ch.legend.position = XL_LEGEND_POSITION.TOP
        ch.legend.include_in_layout = False
        ch.legend.font.size = Pt(12)
    va = ch.value_axis
    va.has_major_gridlines = True
    va.major_gridlines.format.line.color.rgb = rgb("E3E3E3")
    va.format.line.fill.background()
    va.tick_labels.font.size = Pt(boyut)
    if eksen_max is not None:
        va.maximum_scale = eksen_max
    if eksen_min is not None:
        va.minimum_scale = eksen_min
    ca = ch.category_axis
    ca.format.line.color.rgb = rgb("BFBFBF")
    ca.tick_labels.font.size = Pt(boyut)
    ca.has_major_gridlines = False


def oku(ad, klasor=ANALIZ):
    with open(klasor / ad, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


# ---------------------------------------------------------------- veriler
OZET = {(r["model"], r["yontem"]): r for r in oku("ozet.csv")}
GUVEN = {(r["model"], r["yontem"], r["guven"]): r for r in oku("guven_gruplari.csv")}
ZOR = {(r["model"], r["yontem"]): r for r in oku("kirilim_zorluk.csv")}
KONU = {(r["model"], r["yontem"]): r for r in oku("kirilim_tur.csv")}
DILLER = [("ana", "Türkçe", "2A78D6"), ("ana_en", "İngilizce", "EB6834"), ("ana_ar", "Arapça", "1BAF7A"), ("ana_zh", "Çince", "4A3AA7")]
DIL = {(k, r["model"]): float(r["dogruluk"]) for k, _, _ in DILLER
       for r in oku("ozet.csv", KOK / "results" / k / "analiz") if r["yontem"] == "cot"}


def d(m, y, alan="dogruluk"):
    return float(OZET[(m, y)][alan])


def dogru(m, y):
    """Doğru cevap sayısı (yuvarlanmamış farklar için)."""
    return int(OZET[(m, y)]["dogru"])


# ---------------------------------------------------------------- slaytlar
def sayfa_no(slayt):
    return next((s for s in slayt.shapes if s.has_text_frame and re.fullmatch(r"\s*\d+\s*/\s*\d+\s*", s.text_frame.text)), None)


def ortak(slayt, no, baslik=None, cizim=True):
    """Başlık, sayfa numarası, alt bilgi; istenirse sağdaki şablon çizimini kaldırır."""
    if baslik:
        metin_koy(slayt.shapes.title, baslik)
    sayfa = sayfa_no(slayt)
    if sayfa:
        metin_koy(sayfa, f"{no}/{TOPLAM}")
    alt = bul(slayt, "Adınız ve Soyadınız")
    if alt:
        metin_koy(alt, " " + ISIMLER)
    for s in list(slayt.shapes):
        if s.is_placeholder and s.placeholder_format.type is not None and "OBJECT" in str(s.placeholder_format.type):
            sil(s)
        elif s.name == "Metin kutusu 5" and not s.text_frame.text.strip():
            sil(s)
        elif not cizim and s.shape_type == 13 and s.left > Inches(9):
            sil(s)


def notlar(slayt, metin):
    slayt.notes_slide.notes_text_frame.text = metin


def kapak(s):
    metin_koy(bul(s, "PROJE ADI"), "Yerel Büyük Dil Modelleri ile Türkçe Matematik Sorularının Çözümü ve Cevap Doğrulama Sistemi")
    alt = bul(s, "Numaranız")
    pler = alt.text_frame.paragraphs
    for p, yeni in zip(pler, ["233301065 Ali Kemal AKDENİZ  ·  233301038 İkbal GÖKÇE",
                              "Bilgisayar Mühendisliği Uygulamaları", "Danışman: Unvanı Adı Soyadı"]):
        if p.runs:
            p.runs[0].text = yeni
            for r in p.runs[1:]:
                r._r.getparent().remove(r._r)
    metin_koy(bul(s, "Konya"), "Konya – Aralık 2026")
    notlar(s, "Kendimizi tanıtıp projenin adını söyleyelim: yerel çalışan küçük dil modelleriyle Türkçe matematik sorusu çözen ve cevabın doğruluğunu denetleyen bir sistem.")


def icindekiler(s, no):
    ortak(s, no)
    notlar(s, "Sunum, proje raporunun bölüm sırasını izliyor.")


def giris(s, no):
    ortak(s, no, "Giriş: Problem ve Amaç")
    kutu(s, 0.6, 1.6, 8.9, 2.9, [
        "Dil modelleri matematikte ara adımda hata yapabiliyor ve yanlış cevabı da doğru cevap kadar emin bir dille sunuyor",
        "Literatürdeki yöntemler çoğunlukla İngilizce sorular ve PaLM 540B, Codex gibi çok büyük modellerle sınanmış (Wei ve ark., 2022; Gao ve ark., 2023)",
        "Amacımız: 8 GB ekran kartlı bir dizüstünde çalışan modellerle Türkçe soruları çözmek ve cevabın doğruluğunu modelden bağımsız denetlemek",
    ], boyut=18, madde=True, aralik=12)
    for i, (et, soru) in enumerate([("Araştırma sorusu 1", "Hangi model ve yöntem Türkçe sorularda en doğru sonucu veriyor?"),
                                    ("Araştırma sorusu 2", "Modelden bağımsız doğrulama, doğru ve yanlış cevabı ayırabiliyor mu?")]):
        x = 0.6 + i * 6.15
        kart(s, x, 4.95, 5.9, 1.85, LACI)
        kutu(s, x + 0.25, 5.1, 5.4, 1.6, [(et, {"boyut": 14, "kalin": True, "renk": SARI}),
                                          (soru, {"boyut": 18, "renk": "FFFFFF"})], font=GOVDE_FONT)
    notlar(s, "Kullanıcı açısından asıl sorun yanlış cevap değil, yanlışın doğrudan ayırt edilememesi. İki araştırma sorumuz var.")


def kaynak_yontem(s, no):
    ortak(s, no, "Kaynak Araştırması: Çözüm Yöntemleri", cizim=False)
    kartlar = [
        ("Düşünce zinciri", "Kojima ve ark., 2022; Wei ve ark., 2022",
         "Modele soruyu adım adım çözdürmek", "“Adım adım düşünelim” talimatı GSM8K’de doğruluğu %10.4’ten %40.7’ye çıkardı (InstructGPT)"),
        ("Öz-tutarlılık", "Wang ve ark., 2023",
         "Aynı soruyu birkaç kez çözüp çoğunluk oyunu almak", "40 çözüm yoluyla GSM8K’de +17.9 puan; oy oranı güven göstergesi olarak kullanılabilir"),
        ("Programla çözme (PAL)", "Gao ve ark., 2023",
         "Model Python kodu yazar, hesabı yorumlayıcı yapar", "Codex ile GSM8K’de PaLM 540B’nin düşünce zinciri sonucunu 15 puan geçti"),
    ]
    for i, (ad, kaynak, fikir, sonuc) in enumerate(kartlar):
        x = 0.6 + i * 4.1
        kart(s, x, 1.65, 3.85, 4.4, ACIK)
        kutu(s, x + 0.25, 1.85, 3.4, 4.1, [
            (ad, {"boyut": 20, "kalin": True, "renk": LACI, "font": BASLIK_FONT}),
            (kaynak, {"boyut": 13, "italik": True, "renk": GRI, "aralik": 14}),
            ("Fikir", {"boyut": 13, "kalin": True, "renk": GRI, "aralik": 2}),
            (fikir, {"boyut": 16, "aralik": 14}),
            ("Bildirilen sonuç", {"boyut": 13, "kalin": True, "renk": GRI, "aralik": 2}),
            (sonuc, {"boyut": 16}),
        ])
    notlar(s, "Projede kullandığımız beş yöntemin dayandığı üç temel çalışma. Sayılar ilgili makalelerden alındı.")


def kaynak_dogrulama(s, no):
    ortak(s, no, "Kaynak Araştırması: Doğrulama ve Güven")
    satirlar = [
        ("Öz-doğrulama", "Weng ve ark., 2023", "Bulunan cevap soruya geri konup tutarlılık kontrol edilir; projede “yerine koyma” testinin temeli"),
        ("Dış geri bildirim", "Huang ve ark., 2024", "Modeller dış geri bildirim olmadan kendi akıl yürütmelerini güvenilir biçimde düzeltemiyor; bu yüzden doğrulamayı kod ve uzlaşmayla yapıyoruz"),
        ("Kalibrasyon", "Guo ve ark., 2017; Kadavath ve ark., 2022", "Güven skoru gerçek doğrulukla örtüşmeli; beklenen kalibrasyon hatası (ECE) ile ölçülür"),
    ]
    for i, (ad, kay, aciklama) in enumerate(satirlar):
        y = 1.6 + i * 1.75
        kart(s, 0.6, y, 8.9, 1.55, ACIK)
        kart(s, 0.8, y + 0.4, 0.75, 0.75, LACI, sekil=MSO_SHAPE.OVAL)
        kutu(s, 0.8, y + 0.4, 0.75, 0.75, [(str(i + 1), {"boyut": 22, "kalin": True})], renk=SARI, font=BASLIK_FONT,
             hiza=PP_ALIGN.CENTER, dikey=MSO_ANCHOR.MIDDLE)
        kutu(s, 1.8, y + 0.12, 7.5, 1.35, [[(ad + "  ", {"boyut": 18, "kalin": True, "renk": LACI}),
                                           (kay, {"boyut": 13, "italik": True, "renk": GRI})],
                                          (aciklama, {"boyut": 15})], dikey=MSO_ANCHOR.MIDDLE)
    notlar(s, "Doğrulama tarafında temel ilke: cevabı modele sordurmak yerine modelden bağımsız kontrollerle denetlemek.")


def modeller(s, no):
    ortak(s, no, "Materyal ve Yöntem: Donanım ve Modeller", cizim=False)
    sayi_karti(s, 0.6, 1.65, 3.6, 1.55, "8 GB", "ekran kartı belleği (RTX 4060 Laptop)")
    sayi_karti(s, 0.6, 3.4, 3.6, 1.55, "Q4", "4 bitlik sıkıştırma, tüm modellerde aynı")
    sayi_karti(s, 0.6, 5.15, 3.6, 1.55, "Ollama", "yerel model sunucusu, internet gerekmez")
    tablo(s, 4.6, 1.65, 8.2, [
        ["Model", "Parametre", "Boyut", "Grup"],
        ["gemma4:e4b", "≈4 milyar (etkin)", "6.6 GB", "Genel amaçlı"],
        ["qwen3.5:9b", "9 milyar", "6.6 GB", "Genel amaçlı"],
        ["qwen3.5:4b", "4 milyar", "3.3 GB", "Genel amaçlı"],
        ["qwen2.5-coder:7b", "7.6 milyar", "4.7 GB", "Kod modeli"],
        ["phi4-mini", "3.8 milyar", "2.5 GB", "Küçük model"],
        ["phi3.5-mini", "3.8 milyar", "2.4 GB", "Küçük model"],
    ], [2.3, 1.9, 1.1, 1.6], satir_h=0.66, boyut=15)
    notlar(s, "Ekran kartı belleği 8 GB olduğu için 4-9 milyar parametreli modelleri 4 bit sıkıştırmayla kullandık. MiMo-7B-RL tam deney 74 saat süreceği için dahil edilmedi.")


def havuz_akis(s, no):
    ortak(s, no, "Materyal ve Yöntem: Soru Havuzu", cizim=False)
    adimlar = [("2,135", "aday soru", "4 Excel dosyası: sözel, denklem, fonksiyon, sayılar"),
               ("Elle", "zorluk etiketi", "2 proje üyesi, kılavuza göre Kolay / Orta / Zor"),
               ("307", "soru elendi", "261 konu dışı, 33 kararsız, 12 cevap şüpheli, 1 çok cevaplı"),
               ("1,162", "soruluk set", "her konu × zorluk hücresinden en fazla 100 soru")]
    for i, (sayi, et, acik) in enumerate(adimlar):
        x = 0.6 + i * 3.18
        kart(s, x, 1.75, 2.75, 3.0, LACI if i in (0, 3) else ACIK)
        koyu = i in (0, 3)
        kutu(s, x + 0.15, 1.9, 2.45, 0.85, [(sayi, {"boyut": 32, "kalin": True})], font=BASLIK_FONT,
             renk=SARI if koyu else LACI, hiza=PP_ALIGN.CENTER)
        kutu(s, x + 0.15, 2.75, 2.45, 0.45, [(et, {"boyut": 16, "kalin": True})], renk="FFFFFF" if koyu else LACI, hiza=PP_ALIGN.CENTER)
        kutu(s, x + 0.15, 3.25, 2.45, 1.4, acik, boyut=14, renk="FFFFFF" if koyu else MUREKKEP, hiza=PP_ALIGN.CENTER)
        if i < 3:
            ok = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x + 2.8), Inches(3.05), Inches(0.33), Inches(0.4))
            ok.fill.solid()
            ok.fill.fore_color.rgb = rgb(SARI)
            ok.line.fill.background()
    kutu(s, 0.6, 5.05, 12.1, 1.8, [
        ("Kaynaklar", {"boyut": 16, "kalin": True, "renk": LACI, "madde": False}),
        "Sözel: GSM8K’nin insan denetimli Türkçe sürümü (Cobbe ve ark., 2021)",
        "Denklem, fonksiyon, sayılar: MATH (Hendrycks ve ark., 2021) ve DeepMind Mathematics (Saxton ve ark., 2019); SymPy ile üretilmiş 23 zor denklem",
    ], boyut=15, madde=True, aralik=4)
    notlar(s, "Zorluğu model sonuçlarına bakmadan, elle etiketledik; aksi halde modelleri aynı zorluğa göre karşılaştırmak döngüsel olurdu. Etiketleyiciler veri kümesinin önerdiği zorluğu 2135 sorunun 695'inde (%33) değiştirdi.")


def havuz_tablo(s, no):
    ortak(s, no, "Materyal ve Yöntem: Ana Set", cizim=False)
    tablo(s, 0.6, 1.7, 6.6, [
        ["Konu", "Kolay", "Orta", "Zor", "Toplam"],
        ["Sözel problem", "100", "100", "100", "300"],
        ["Denklem", "100", "100", "100", "300"],
        ["Fonksiyon", "97", "100", "100", "297"],
        ["Sayılar", "100", "100", "65", "265"],
        ["Toplam", "397", "400", "365", "1,162"],
    ], [2.2, 1, 1, 1, 1.1], satir_h=0.62, boyut=16)
    kutu(s, 7.7, 1.7, 5.1, 4.9, [
        ("Zorluk nasıl belirlendi?", {"boyut": 18, "kalin": True, "renk": LACI, "madde": False}),
        "Sorunun gerektirdiği işlem adımı ve kavram sayısına göre",
        "Kaba ölçü: Kolay ortaokul, Orta lise, Zor yarışma düzeyi",
        "Veri kümesinin kendi zorluğu öneri olarak gösterildi; etiketleyiciler 695 soruda (%33) değiştirdi",
        "Çeviri ve cevap düzeltmeleri gerekçesiyle kayıt altına alındı",
    ], boyut=16, madde=True, aralik=10)
    notlar(s, "İki hücrede 100 soruya ulaşılamadı: Kolay fonksiyonda 97, Zor sayılarda 65 uygun soru vardı.")


def yontemler_slayt(s, no):
    ortak(s, no, "Materyal ve Yöntem: Beş Çözüm Yöntemi", cizim=False)
    tablo(s, 0.6, 1.7, 12.1, [
        ["Yöntem", "Nasıl çalışır?", "Model çağrısı", "Dayanak"],
        ["Doğrudan cevap (zero_shot)", "Model yalnızca sayıyı yazar; karşılaştırma tabanı", "1", "—"],
        ["Düşünce zinciri (cot)", "Model soruyu adım adım çözer", "1", "Wei ve ark., 2022"],
        ["Öz-tutarlılık (cot_sc)", "3 çözüm, çoğunluk oyu", "3", "Wang ve ark., 2023"],
        ["Programla çözme (pal)", "Model Python kodu yazar, kod güvenli ortamda çalışır", "1–2", "Gao ve ark., 2023"],
        ["PAL + doğrulama (pal_dogrulama)", "cot ve pal birlikte; uzlaşma ve güven etiketi", "2", "Weng ve ark., 2023"],
    ], [3.3, 5.0, 1.5, 2.3], satir_h=0.72, boyut=15)
    kutu(s, 0.6, 6.25, 12.1, 0.6, "Tüm modellere aynı Türkçe talimatlar; sıcaklık 0 (öz-tutarlılıkta 0.7); cevap \\boxed{} içinde istenir",
         boyut=14, renk=GRI)
    notlar(s, "Hiçbir yöntem model eğitimi gerektirmez; hepsi hazır bir modelin üzerine eklenen çalışma biçimleri.")


def dogrulama_katmani(s, no):
    ortak(s, no, "Materyal ve Yöntem: Doğrulama Katmanı", cizim=False)
    s.shapes.add_picture(str(SEKIL / "akis_semasi.png"), Inches(0.6), Inches(1.55), height=Inches(5.3))
    seviyeler = [("Yüksek güven", "Düşünce zinciri ve kod aynı cevabı buldu", LACI, SARI),
                 ("Orta güven", "Kod hata verdi, yalnızca düşünce zinciri cevabı var", "2A78D6", "FFFFFF"),
                 ("Düşük güven", "İki yol farklı cevap buldu → “Emin değilim” uyarısı", "DCE6F2", LACI)]
    for i, (ad, ac, dolgu, yazi) in enumerate(seviyeler):
        y = 1.7 + i * 1.6
        kart(s, 7.4, y, 5.4, 1.4, dolgu)
        kutu(s, 7.6, y + 0.1, 5.0, 1.2, [(ad, {"boyut": 18, "kalin": True, "renk": yazi}),
                                        (ac, {"boyut": 15, "renk": "FFFFFF" if dolgu != "DCE6F2" else MUREKKEP})],
             dikey=MSO_ANCHOR.MIDDLE)
    kutu(s, 7.4, 6.5, 5.4, 0.45, "Kod: yalnızca math, fractions, sympy; ayrı süreç, 10 sn sınırı", boyut=13, renk=GRI)
    notlar(s, "Huang ve ark. (2024) bulgusuna dayanarak cevabı modele sordurmuyoruz. Kod güvenli ortamda çalışır; uzlaşmaya göre güven etiketi verilir.")


def deney_duzeni(s, no):
    ortak(s, no, "Materyal ve Yöntem: Deney Düzeni", cizim=False)
    for i, (sayi, et) in enumerate([("6", "model"), ("5", "yöntem"), ("1,162", "soru"), ("31,488", "Türkçe çözüm")]):
        sayi_karti(s, 0.6 + i * 3.1, 1.65, 2.85, 1.6, sayi, et, koyu=i == 3)
    kutu(s, 0.6, 3.6, 6.0, 3.2, [
        ("Düzen", {"boyut": 18, "kalin": True, "renk": LACI, "madde": False}),
        "Öz-tutarlılık her hücreden 50 soruda (600 soru)",
        "Dil deneyi: aynı sorular İngilizce, Arapça ve Çince; dört dilde toplam 115,152 çözüm",
        "Deney iki bilgisayarda, parçalara bölünerek gece çalıştırıldı; kesilince kaldığı yerden devam eder",
        "Ölçütler: doğruluk ve %95 Wilson güven aralığı, ECE, McNemar testi",
    ], boyut=15, madde=True, aralik=8)
    kart(s, 6.9, 3.6, 5.8, 3.2, ACIK)
    kutu(s, 7.1, 3.75, 5.4, 3.0, [
        ("Karşılaşılan sorun", {"boyut": 18, "kalin": True, "renk": LACI}),
        ("Uzun çalışmalarda Ollama’nın model süreci bozuldu: phi4-mini’de PAL yanıtlarının %96’sı boş geldi.", {"boyut": 15, "aralik": 8}),
        ("Çözüm: şüpheli yanıtta model yeniden yüklenip istek tekrarlanıyor; etkilenen çözümler yeniden yapıldı.", {"boyut": 15}),
    ])
    notlar(s, "Türkçede 31.488, dört dilde toplam 115.152 çözüm yaptık. Arapça ve Çince sorular İngilizceden Gemma ile çevrildi; çeviriler yazılım araçları ve bir yapay zekâ asistanıyla denetlendi. Phi modellerinde gördüğümüz boş ve döngüye giren yanıtların modelden değil çalışma ortamından kaynaklandığını, Ollama yeniden başlatılınca aynı soruların düzgün çözülmesinden anladık.")


def genel_dogruluk(s, no):
    ortak(s, no, "Sonuçlar: Model ve Yönteme Göre Doğruluk", cizim=False)
    cd = CategoryChartData()
    cd.categories = [ad for _, ad in MODELLER]
    for y, yad in YONTEMLER:
        cd.add_series(yad, [d(m, y) for m, _ in MODELLER])
    ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.5), Inches(1.5), Inches(9.0), Inches(5.45), cd).chart
    grafik_bicim(ch, eksen_max=100, eksen_min=0)
    ch.plots[0].gap_width = 60
    ch.plots[0].overlap = -5
    for ser, renk in zip(ch.series, YONTEM_RENK):
        ser.format.fill.solid()
        ser.format.fill.fore_color.rgb = rgb(renk)
    ch.value_axis.has_title = True
    ch.value_axis.axis_title.text_frame.text = "Doğruluk (%)"
    ch.value_axis.axis_title.text_frame.paragraphs[0].runs[0].font.size = Pt(12)
    kart(s, 9.8, 1.6, 3.0, 5.2, LACI)
    kutu(s, 10.0, 1.75, 2.6, 5.0, [
        ("%89.9", {"boyut": 36, "kalin": True, "renk": SARI, "font": BASLIK_FONT, "aralik": 0}),
        ("Gemma 4 E4B + düşünce zinciri: en yüksek doğruluk", {"boyut": 15, "renk": "FFFFFF", "aralik": 16}),
        ("%13–21", {"boyut": 28, "kalin": True, "renk": SARI, "font": BASLIK_FONT, "aralik": 0}),
        ("Doğrudan cevap: akıl yürütme yazmadan modeller çoğunlukla tahmin ediyor", {"boyut": 15, "renk": "FFFFFF"}),
    ])
    notlar(s, "Düşünce zinciri altı modelin hepsinde doğrudan cevaptan çok daha iyi. Bu, Kojima ve ark. (2022) ile Wei ve ark. (2022) bulgusunun Türkçe sorularda ve küçük modellerde de geçerli olduğunu gösteriyor. pal_dogrulama doğruluğu tasarım gereği düşünce zinciriyle aynı.")


def model_karsilastirma(s, no):
    ortak(s, no, "Sonuçlar: Modellerin Karşılaştırılması", cizim=False)
    cd = CategoryChartData()
    sirali = list(reversed(MODELLER))
    cd.categories = [ad for _, ad in sirali]
    cd.add_series("Düşünce zinciri doğruluğu (%)", [d(m, "cot") for m, _ in sirali])
    ch = s.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(0.5), Inches(1.55), Inches(7.6), Inches(5.3), cd).chart
    grafik_bicim(ch, legend=False, eksen_max=100, eksen_min=0)
    ch.plots[0].gap_width = 45
    ser = ch.series[0]
    ser.format.fill.solid()
    ser.format.fill.fore_color.rgb = rgb(LACI)
    ser.data_labels.show_value = True
    ser.data_labels.number_format = "0.0"
    ser.data_labels.number_format_is_linked = False
    ser.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    ser.data_labels.font.size = Pt(13)
    ser.data_labels.font.color.rgb = rgb(MUREKKEP)
    for i, (sayi, et) in enumerate([("214", "soruyu altı modelin hepsi doğru çözdü"),
                                    ("48", "soruyu hiçbir model çözemedi"),
                                    ("p < 0.001", "15 model çiftinin hepsinde fark anlamlı (McNemar)")]):
        sayi_karti(s, 8.5, 1.6 + i * 1.78, 4.3, 1.6, sayi, et, koyu=i != 1)
    notlar(s, "Doğrulukları en yakın iki model Gemma ve Qwen 9B arasındaki 4.6 puanlık fark da anlamlı. Hiçbir modelin çözemediği sorular cevap anahtarı hatası için ayrıca incelendi; incelenenlerde anahtar doğruydu.")


def zorluk_konu(s, no):
    ortak(s, no, "Sonuçlar: Zorluk Seviyesine Göre Doğruluk", cizim=False)
    cd = CategoryChartData()
    cd.categories = ["Kolay", "Orta", "Zor"]
    for m, ad in MODELLER:
        z = ZOR[(m, "cot")]
        cd.add_series(ad, [float(z["1"]), float(z["2"]), float(z["3"])])
    ch = s.shapes.add_chart(XL_CHART_TYPE.LINE_MARKERS, Inches(0.5), Inches(1.5), Inches(8.6), Inches(5.4), cd).chart
    grafik_bicim(ch, eksen_max=100, eksen_min=0)
    ch.legend.position = XL_LEGEND_POSITION.RIGHT
    for ser, renk in zip(ch.series, MODEL_RENK):
        ser.format.line.color.rgb = rgb(renk)
        ser.format.line.width = Pt(2.5)
        ser.smooth = False
        ser.marker.format.fill.solid()
        ser.marker.format.fill.fore_color.rgb = rgb(renk)
        ser.marker.format.line.color.rgb = rgb(renk)
        ser.marker.size = 8
    kart(s, 9.4, 1.6, 3.4, 5.25, ACIK)
    kutu(s, 9.6, 1.75, 3.0, 5.0, [
        ("Etiketler tutarlı", {"boyut": 18, "kalin": True, "renk": LACI}),
        ("Altı modelin hepsinde doğruluk Kolay → Orta → Zor düzenli olarak düşüyor.", {"boyut": 15, "aralik": 12}),
        ("Zayıf modeller daha çok kaybediyor", {"boyut": 18, "kalin": True, "renk": LACI}),
        ("Güçlü modeller Zor’da 18–24 puan, zayıf modeller 32–36 puan kaybediyor.", {"boyut": 15}),
    ])
    notlar(s, "Zorluk etiketleri model sonuçlarına bakılmadan konduğu için bu düzenli düşüş, elle etiketlemenin soruların gerçek güçlüğünü yansıttığını gösteriyor.")


def konu(s, no):
    ortak(s, no, "Sonuçlar: Konuya Göre Doğruluk", cizim=False)
    konular = [("sozel", "Sözel"), ("denklem", "Denklem"), ("fonksiyon", "Fonksiyon"), ("sayilar", "Sayılar")]
    satirlar = [["Model (düşünce zinciri)"] + [k for _, k in konular]]
    renkler = [[None] * 5]

    def ton(v):
        return "0D366B" if v >= 85 else "2A78D6" if v >= 70 else "9EC5F4" if v >= 50 else "DCE6F2" if v >= 30 else "F7F9FC"
    for m, ad in MODELLER:
        k = KONU[(m, "cot")]
        degerler = [float(k[t]) for t, _ in konular]
        satirlar.append([ad] + [f"{v:.1f}" for v in degerler])
        renkler.append([None] + [ton(v) for v in degerler])
    tablo(s, 0.6, 1.7, 8.4, satirlar, [3.0, 1.35, 1.35, 1.35, 1.35], satir_h=0.68, boyut=16, renkler=renkler)
    kutu(s, 9.4, 1.7, 3.4, 5.0, [
        ("Denklem en kolay konu", {"boyut": 17, "kalin": True, "renk": LACI}),
        ("Bütün modellerde en yüksek doğruluk denklem sorularında.", {"boyut": 15, "aralik": 12}),
        ("Sözel ve sayılar en zor", {"boyut": 17, "kalin": True, "renk": LACI}),
        ("Güçlü modeller en çok sözel problemlerde, zayıf modeller sayılar konusunda zorlanıyor. Phi-3.5-mini sayılar sorularının yalnızca %8’ini çözdü.", {"boyut": 15}),
    ])
    kutu(s, 0.6, 6.6, 8.4, 0.35, "Hücre rengi koyulaştıkça doğruluk artar (%).", boyut=12, renk=GRI)
    notlar(s, "Sözel problemlerde birden fazla bilginin doğru sırayla birleştirilmesi, sayılar sorularında ise bölünebilme ve modüler aritmetik gibi özel kavramlar gerekiyor.")


def pal_fark(s, no):
    ortak(s, no, "Sonuçlar: Programla Çözmenin Etkisi", cizim=False)
    cd = CategoryChartData()
    cd.categories = [ad for _, ad in MODELLER]
    farklar = [round((dogru(m, "pal") - dogru(m, "cot")) / 1162 * 100, 1) for m, _ in MODELLER]  # yuvarlanmamış farktan
    cd.add_series("PAL − düşünce zinciri (puan)", farklar)
    ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.5), Inches(1.5), Inches(8.4), Inches(5.4), cd).chart
    grafik_bicim(ch, legend=False, eksen_max=15, eksen_min=-15)
    ch.plots[0].gap_width = 70
    ser = ch.series[0]
    ser.invert_if_negative = False
    for i, f in enumerate(farklar):
        n = ser.points[i]
        n.format.fill.solid()
        n.format.fill.fore_color.rgb = rgb("1BAF7A" if f >= 0 else "EB6834")
    # PowerPoint negatif çubukları nokta düzeyinde de "ters çevirip" beyaz boyar; her noktada kapat
    for dpt in ser._element.findall(qn("c:dPt")):
        if dpt.find(qn("c:invertIfNegative")) is None:
            inv = etree.Element(qn("c:invertIfNegative"))
            inv.set("val", "0")
            dpt.find(qn("c:idx")).addnext(inv)
    ser.data_labels.show_value = True
    ser.data_labels.number_format = "+0.0;-0.0"
    ser.data_labels.number_format_is_linked = False
    ser.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    ser.data_labels.font.size = Pt(13)
    ser.data_labels.font.color.rgb = rgb(MUREKKEP)
    ch.category_axis.tick_label_position = XL_TICK_LABEL_POSITION.LOW  # etiketler negatif çubukların altında
    kart(s, 9.2, 1.6, 3.6, 5.25, LACI)
    kutu(s, 9.4, 1.75, 3.2, 5.0, [
        ("Gao ve ark. (2023): PAL, hesabı yorumlayıcıya bırakarak hesap hatasını ortadan kaldırır.", {"boyut": 15, "renk": "FFFFFF", "aralik": 14}),
        ("Bizde: güçlü modellerde 5–11 puan kayıp, en zayıf modelde 10 puan kazanç.", {"boyut": 15, "renk": SARI, "kalin": True, "aralik": 14}),
        ("Hesabı zaten doğru yapan model, soruyu koda dökerken hata yapıyor.", {"boyut": 15, "renk": "FFFFFF"}),
    ])
    notlar(s, "PAL kodlarının hata oranı Gemma'da yüzde 2.6, Qwen modellerinde yüzde 11-14, Phi modellerinde yüzde 22-28. Kod modeli Qwen2.5-Coder'da PAL düşünce zincirini 2.7 puan geçiyor.")


def oz_tutarlilik(s, no):
    ortak(s, no, "Sonuçlar: Öz-Tutarlılığın Katkısı", cizim=False)
    tablo(s, 0.6, 1.7, 8.4, [
        ["Model (aynı 600 soru)", "cot (%)", "cot_sc (%)", "Fark"],
        ["Gemma 4 E4B", "88.5", "90.0", "+1.5"],
        ["Qwen3.5 9B", "84.8", "88.3", "+3.5"],
        ["Qwen3.5 4B", "81.7", "82.7", "+1.0"],
        ["Qwen2.5-Coder 7B", "57.0", "61.5", "+4.5"],
        ["Phi-4-mini", "49.5", "50.2", "+0.7"],
        ["Phi-3.5-mini", "24.7", "26.3", "+1.7"],
    ], [3.2, 1.6, 1.6, 1.3], satir_h=0.66, boyut=16)
    sayi_karti(s, 9.4, 1.7, 3.4, 2.3, "+0.7 – 4.5", "puan doğruluk artışı")
    sayi_karti(s, 9.4, 4.25, 3.4, 2.3, "≈ 3 kat", "daha uzun süre (3 çözüm)", koyu=False)
    kutu(s, 0.6, 6.45, 8.4, 0.45, "Wang ve ark. (2023): 40 çözüm yoluyla +17.9 puan. Biz donanım süresi nedeniyle 3 yol kullandık.", boyut=13, renk=GRI)
    notlar(s, "Öz-tutarlılık doğruluğu biraz artırıyor ama asıl değeri oy oranının iyi bir güven göstergesi olması: üç çözümün üçü aynıysa cevap genel modellerde yüzde 95-96 doğru.")


def dogrulama_etkisi(s, no):
    ortak(s, no, "Sonuçlar: Doğrulama Katmanının Etkisi", cizim=False)
    cd = CategoryChartData()
    cd.categories = [ad for _, ad in MODELLER]
    seviyeler = [("yuksek", "Yüksek güven", LACI), ("orta", "Orta güven", "2A78D6"), ("dusuk", "Düşük güven", "9EC5F4")]
    for g, ad, _ in seviyeler:
        cd.add_series(ad, [float(GUVEN[(m, "pal_dogrulama", g)]["dogruluk"]) for m, _ in MODELLER])
    ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.5), Inches(1.5), Inches(8.6), Inches(5.4), cd).chart
    grafik_bicim(ch, eksen_max=100, eksen_min=0)
    ch.plots[0].gap_width = 60
    for ser, (_, _, renk) in zip(ch.series, seviyeler):
        ser.format.fill.solid()
        ser.format.fill.fore_color.rgb = rgb(renk)
    ch.value_axis.has_title = True
    ch.value_axis.axis_title.text_frame.text = "Doğruluk (%)"
    ch.value_axis.axis_title.text_frame.paragraphs[0].runs[0].font.size = Pt(12)
    kart(s, 9.4, 1.6, 3.4, 5.25, LACI)
    kutu(s, 9.6, 1.75, 3.0, 5.0, [
        ("%93–98", {"boyut": 34, "kalin": True, "renk": SARI, "font": BASLIK_FONT, "aralik": 0}),
        ("“Yüksek güven” denen cevapların doğruluğu (beş model)", {"boyut": 15, "renk": "FFFFFF", "aralik": 16}),
        ("%10–52", {"boyut": 28, "kalin": True, "renk": SARI, "font": BASLIK_FONT, "aralik": 0}),
        ("“Emin değilim” denen cevapların doğruluğu", {"boyut": 15, "renk": "FFFFFF"}),
    ])
    notlar(s, "İkinci araştırma sorusunun cevabı evet. Örneğin Qwen 9B'de yüksek güvenli 803 cevabın yüzde 97.9'u doğru. Yüksek güven grubu Gemma'da soruların yüzde 84'ünü kapsıyor. Kalibrasyonda öz-tutarlılık daha iyi: ECE 0.05-0.07.")


def dil_etkisi(s, no):
    ortak(s, no, "Sonuçlar: Soru Dilinin Etkisi", cizim=False)
    cd = CategoryChartData()
    cd.categories = [ad for _, ad in MODELLER]
    for k, ad, _ in DILLER:
        cd.add_series(ad, [DIL[(k, m)] for m, _ in MODELLER])
    ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.5), Inches(1.5), Inches(8.6), Inches(5.0), cd).chart
    grafik_bicim(ch, eksen_max=100, eksen_min=0)
    ch.plots[0].gap_width = 45
    ch.plots[0].overlap = -5
    for ser, (_, _, renk) in zip(ch.series, DILLER):
        ser.format.fill.solid()
        ser.format.fill.fore_color.rgb = rgb(renk)
        ser.data_labels.show_value = True
        ser.data_labels.number_format = "0"
        ser.data_labels.number_format_is_linked = False
        ser.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
        ser.data_labels.font.size = Pt(10)
        ser.data_labels.font.color.rgb = rgb(MUREKKEP)
    ch.value_axis.has_title = True
    ch.value_axis.axis_title.text_frame.text = "Düşünce zinciri doğruluğu (%)"
    ch.value_axis.axis_title.text_frame.paragraphs[0].runs[0].font.size = Pt(12)
    kart(s, 9.4, 1.6, 3.4, 5.25, LACI)
    en = [DIL[("ana_en", m)] - DIL[("ana", m)] for m, _ in MODELLER]
    kutu(s, 9.6, 1.7, 3.0, 5.05, [
        (f"+{min(en):.0f} ile +{max(en):.0f}", {"boyut": 26, "kalin": True, "renk": SARI, "font": BASLIK_FONT, "aralik": 0}),
        ("puan: İngilizcenin Türkçeye üstünlüğü, altı modelin hepsinde", {"boyut": 14, "renk": "FFFFFF", "aralik": 10}),
        ("Çince", {"boyut": 16, "kalin": True, "renk": SARI, "aralik": 0}),
        ("Beş modelde Türkçeden iyi, hepsinde İngilizceden geride", {"boyut": 14, "renk": "FFFFFF", "aralik": 10}),
        ("Arapça", {"boyut": 16, "kalin": True, "renk": SARI, "aralik": 0}),
        ("Modele bağlı: −9 ile +13 puan", {"boyut": 14, "renk": "FFFFFF", "aralik": 10}),
        ("Sıralama", {"boyut": 16, "kalin": True, "renk": SARI, "aralik": 0}),
        ("Modellerin sırası dört dilde de aynı", {"boyut": 14, "renk": "FFFFFF"}),
    ])
    kutu(s, 0.6, 6.5, 8.5, 0.4, "Aynı 1,162 soru. İngilizce metinler özgün, Arapça ve Çince çeviridir; dil farkı çeviri etkisini de içerir.", boyut=12, renk=GRI)
    notlar(s, "Fark en çok zayıf modellerde ve sözel ile sayılar sorularında. İngilizcenin üstünlüğünün bir kısmı, modellerin bu soruların "
              "İngilizce asıllarını eğitimde görmüş olmasından da gelebilir. Qwen 4B Arapçada hesabı yapmadan kısa yanıt verdiği için 8.6 puan kaybetti. "
              "Doğrulama katmanı dört dilde de çalışıyor: yüksek güvenli cevaplar Phi-3.5 dışındaki beş modelde yüzde 92-99 doğru. "
              "Aynı deney iki bilgisayarda tekrarlanınca doğruluk en fazla 2 puan değişti.")


def literatur(s, no):
    ortak(s, no, "Tartışma: Literatürle Karşılaştırma", cizim=False)
    tablo(s, 0.6, 1.65, 12.1, [
        ["Yöntem", "Literatürde bildirilen", "Bu çalışmada", "Değerlendirme"],
        ["Düşünce zinciri", "GSM8K %10.4 → %40.7 (Kojima ve ark., 2022)", "%13–21 → %26–90", "Aynı yönde, güçlü modellerde çok büyük artış"],
        ["Öz-tutarlılık", "40 yolla +17.9 puan (Wang ve ark., 2023)", "3 yolla +0.7 ile +4.5", "Aynı yönde ama küçük"],
        ["PAL", "PaLM 540B düşünce zincirini 15 puan geçti (Gao ve ark., 2023)", "Güçlü modelde −5/−11, zayıfta +3/+10", "Kazanç yalnızca hesap hatası yapan modelde"],
        ["Dış doğrulama", "Öz-düzeltme güvenilmez (Huang ve ark., 2024)", "Yüksek güvende %93–98 doğru", "Bağımsız kontrol işe yarıyor"],
        ["Soru dili", "Az temsil edilen dillerde doğruluk düşer (Shi ve ark., 2023)", "İngilizce Türkçeden +4 ile +35 puan iyi", "Aynı yönde, fark zayıf modellerde büyük"],
    ], [2.0, 4.1, 3.0, 3.0], satir_h=0.84, boyut=14)
    notlar(s, "Sayılar farklı modeller, diller ve veri kümeleriyle elde edildiği için doğrudan değil, etkinin yönü ve büyüklüğü bakımından karşılaştırıyoruz.")


def arayuz(s, no):
    ortak(s, no, "Uygulama: Web Arayüzü", cizim=False)
    s.shapes.add_picture(str(SEKIL / "web_soru.png"), Inches(0.6), Inches(1.55), width=Inches(5.7))
    kart_resmi = s.shapes.add_picture(str(SEKIL / "web_cevap.png"), Inches(6.6), Inches(1.55), width=Inches(6.2))
    tam = kart_resmi.height
    kart_resmi.height = Inches(5.3)  # kartın üst kısmı: cevap, güven, doğrulama akışı ve ilk adımlar
    kart_resmi.crop_bottom = 1 - kart_resmi.height / tam
    kutu(s, 0.6, 5.2, 5.8, 1.7, [
        "Model, dil (TR/EN/AR/ZH) ve yöntem seçimi",
        "Cevap, güven etiketi ve doğrulama akışı; altında adımlar ve kod",
        "Düşük güvende “Emin değilim” uyarısı",
        "Dört sekme: Çöz, Karşılaştır, Sonuçlar, Diller",
    ], boyut=14, madde=True, aralik=4)
    notlar(s, "Örnek: gayriresmi yazılmış bir fonksiyon sorusu Qwen 4B ve pal_dogrulama ile çözülüyor; iki yol 33 bulduğu için güven yüksek.")


def sonuclar(s, no):
    ortak(s, no, "Sonuçlar")
    maddeler = [("%89.9", "En iyi kombinasyon: Gemma 4 E4B + düşünce zinciri"),
                ("6 / 6", "Düşünce zinciri altı modelin hepsinde doğrudan cevaptan iyi"),
                ("±", "PAL’ın faydası modele bağlı: güçlüde kayıp, zayıfta kazanç"),
                ("%93–98", "Yüksek güven etiketli cevapların doğruluğu"),
                ("4 dil", "İngilizce altı modelde de Türkçeden iyi; model sıralaması dört dilde aynı"),
                ("K > O > Z", "Elle konan zorluk etiketleri tutarlı")]
    for i, (sayi, ac) in enumerate(maddeler):
        y = 1.55 + i * 0.89
        kart(s, 0.6, y, 2.1, 0.76, LACI)
        kutu(s, 0.6, y, 2.1, 0.76, [(sayi, {"boyut": 20, "kalin": True})], renk=SARI, font=BASLIK_FONT, hiza=PP_ALIGN.CENTER,
             dikey=MSO_ANCHOR.MIDDLE)
        kutu(s, 2.95, y, 6.6, 0.76, ac, boyut=17, dikey=MSO_ANCHOR.MIDDLE)
    notlar(s, "Birinci araştırma sorusunun cevabı Gemma 4 E4B ve düşünce zinciri; ikinci sorunun cevabı evet, doğrulama katmanı güvenilir cevapları ayırabiliyor.")


def oneriler(s, no):
    ortak(s, no, "Sınırlılıklar ve Öneriler", cizim=False)
    for i, (baslik, maddeler) in enumerate([
        ("Sınırlılıklar", ["Her konuyu tek kişi etiketledi; etiketleyiciler arası uyum ölçülemedi",
                           "Ana sette yerine koyma testi uygulanamadı; güven yalnızca uzlaşmaya dayandı",
                           "Öz-tutarlılık 600 soruda ve 3 yolla çalıştı",
                           "İki bilgisayar arasında doğruluk 2 puana kadar değişebiliyor",
                           "Arapça ve Çince çevirileri ana dili bu diller olan biri denetlemedi"]),
        ("Öneriler", ["Aynı 30’ar soruyu iki kişinin etiketleyip Cohen kappa ile uyumu ölçmek",
                      "Düşünce zincirini bir modelle, PAL’ı başka modelle çalıştıran çapraz doğrulama",
                      "Matematiğe özel modelleri (MiMo-7B-RL) daha uzun yanıt sınırıyla denemek",
                      "Fotoğraftan soru okuma ve İngilizceye çevirerek çözmenin etkisi"])]):
        x = 0.6 + i * 6.15
        kart(s, x, 1.65, 5.9, 4.9, ACIK if i == 0 else LACI)
        kutu(s, x + 0.25, 1.85, 5.4, 4.6, [(baslik, {"boyut": 20, "kalin": True, "renk": LACI if i == 0 else SARI,
                                                     "madde": False, "aralik": 10})] + maddeler,
             boyut=16, madde=True, aralik=10, renk=MUREKKEP if i == 0 else "FFFFFF")
    notlar(s, "Sınırlılıkları açıkça belirtiyoruz; önerilerin ilki raporda da belirtilen etiketleyici uyumu ölçümü.")


def kaynaklar(s, no):
    ortak(s, no, "Kaynaklar", cizim=False)
    kutu(s, 0.6, 1.55, 12.2, 5.4, [
        "Cobbe, K. ve ark., 2021, Training verifiers to solve math word problems, arXiv:2110.14168.",
        "Gao, L. ve ark., 2023, PAL: Program-aided language models, ICML 2023, 10764-10799.",
        "Guo, C. ve ark., 2017, On calibration of modern neural networks, ICML 2017, 1321-1330.",
        "Hendrycks, D. ve ark., 2021, Measuring mathematical problem solving with the MATH dataset, NeurIPS 2021.",
        "Huang, J. ve ark., 2024, Large language models cannot self-correct reasoning yet, ICLR 2024.",
        "Kadavath, S. ve ark., 2022, Language models (mostly) know what they know, arXiv:2207.05221.",
        "Kojima, T. ve ark., 2022, Large language models are zero-shot reasoners, NeurIPS 2022, 22199-22213.",
        "Saxton, D. ve ark., 2019, Analysing mathematical reasoning abilities of neural models, ICLR 2019.",
        "Shi, F. ve ark., 2023, Language models are multilingual chain-of-thought reasoners, ICLR 2023.",
        "Wang, X. ve ark., 2023, Self-consistency improves chain of thought reasoning in language models, ICLR 2023.",
        "Wei, J. ve ark., 2022, Chain-of-thought prompting elicits reasoning in large language models, NeurIPS 2022.",
        "Weng, Y. ve ark., 2023, Large language models are better reasoners with self-verification, Findings of EMNLP 2023.",
    ], boyut=13, aralik=4)
    notlar(s, "Tam kaynakça proje raporundadır.")


def tesekkur(s, no):
    sayfa = sayfa_no(s)
    if sayfa:
        metin_koy(sayfa, f"{no}/{TOPLAM}")
    alt = bul(s, "Adınız ve Soyadınız")
    if alt:
        metin_koy(alt, " " + ISIMLER)
    for x in list(s.shapes):
        if x.is_placeholder and "SLIDE_NUMBER" in str(x.placeholder_format.type):
            sil(x)
    metin_koy(bul(s, "Teşekkürler"), "Teşekkürler…  Sorularınız?")
    notlar(s, "Soruları alalım.")


SIRA = [kapak, icindekiler, giris, kaynak_yontem, kaynak_dogrulama, modeller, havuz_akis, havuz_tablo, yontemler_slayt,
        dogrulama_katmani, deney_duzeni, genel_dogruluk, model_karsilastirma, zorluk_konu, konu, pal_fark, oz_tutarlilik,
        dogrulama_etkisi, dil_etkisi, literatur, arayuz, sonuclar, oneriler, kaynaklar, tesekkur]


EKLENEN = re.compile(r"(TextBox|Rounded Rectangle|Table|Chart|Picture|Right Arrow|Oval) \d+")


def guncelle(eski: Path, cikti: Path):
    """Daha önce bu betikle üretilmiş sunumu yeniler: betiğin eklediği öğeler silinip güncel verilerle yeniden çizilir."""
    pr = Presentation(str(eski))
    if len(pr.slides) == TOPLAM - 1:  # dil slaytı olmayan eski sürüm: doğrulama slaytının şablon öğeleri kopyalanır
        sira = SIRA.index(dil_etkisi)
        ornek = pr.slides[sira - 1]
        yeni = pr.slides.add_slide(ornek.slide_layout)
        for s in list(yeni.shapes):
            sil(s)
        for s in ornek.shapes:
            if not EKLENEN.fullmatch(s.name):
                yeni.shapes._spTree.append(copy.deepcopy(s._element))
        arka = ornek._element.cSld.find(qn("p:bg"))
        if arka is not None:
            yeni._element.cSld.insert(0, copy.deepcopy(arka))
        liste = pr.slides._sldIdLst
        oge = liste[-1]
        liste.remove(oge)
        liste.insert(sira, oge)
    assert len(pr.slides) == TOPLAM, len(pr.slides)
    for no, (slayt, fonk) in enumerate(zip(pr.slides, SIRA), 1):
        if fonk is kapak:
            tarih = bul(slayt, "Konya")
            metin_koy(tarih, "Konya – Aralık 2026")
            continue
        if fonk is tesekkur:
            metin_koy(sayfa_no(slayt), f"{no}/{TOPLAM}")
            continue
        for s in list(slayt.shapes):
            if EKLENEN.fullmatch(s.name):
                if s.has_chart:
                    slayt.part.drop_rel(s._element.graphic.graphicData.chart.rId)
                sil(s)
        fonk(slayt, no)
    pr.save(str(cikti))
    print("yazıldı:", cikti, "| slayt:", TOPLAM)


def main():
    if sys.argv[1] == "--guncelle":
        return guncelle(Path(sys.argv[2]), Path(sys.argv[3]))
    sablon, cikti, beceri = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    assert len(SIRA) == TOPLAM, (len(SIRA), TOPLAM)
    cogalt(sablon, cikti, beceri)
    pr = Presentation(str(cikti))
    assert len(pr.slides) == TOPLAM, len(pr.slides)
    for no, (slayt, fonk) in enumerate(zip(pr.slides, SIRA), 1):
        fonk(slayt) if fonk is kapak else fonk(slayt, no)
    pr.save(str(cikti))
    print("yazıldı:", cikti, "| slayt:", TOPLAM)


if __name__ == "__main__":
    main()
