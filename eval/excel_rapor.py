"""
Deney sonuçlarını Excel çalışma kitabına aktarır: her soruda her modelin doğru/yanlış sonucu,
sorular zorluğa göre gruplu; zorluk seviyesine göre model karşılaştırması.

    python -m eval.excel_rapor --sonuclar results/v2
    (eval.analiz de çalışırken <sonuclar>/analiz/karsilastirma.xlsx dosyasını üretir)

Sayfalar:
  Açıklama       nasıl okunur, zorluk tanımları
  Özet           model × yöntem: soru sayısı, doğru, doğruluk, süre, token  (formül)
  Zorluk         model × yöntem × zorluk 1–5: doğruluk, soru sayısı, süre      (formül)
  Soru Matrisi   her soru bir satır, her model/yöntem bir sütun: ✓ / ✗; zorluk grupları açılır/kapanır
  Kayıtlar       ham sonuçlar (tüm formüllerin kaynağı)
  Şüpheli Etiketler, Tanımsız Tespiti (varsa)

Özet ve Zorluk sayfalarındaki sayılar Kayıtlar sayfasından COUNTIFS/SUMIFS ile hesaplanır;
Kayıtlar filtrelenir ya da değiştirilirse sonuçlar Excel'de kendiliğinden güncellenir.
"""
import argparse
from datetime import datetime
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

from cozucu.ayarlar import SONUC_KLASORU

FONT = "Arial"
BASLIK_FONT = Font(name=FONT, bold=True)
NORMAL_FONT = Font(name=FONT)
BASLIK_DOLGU = PatternFill("solid", fgColor="D9D9D9")
GRUP_DOLGU = PatternFill("solid", fgColor="EDEDED")
DOGRU_DOLGU = PatternFill("solid", fgColor="C6EFCE")
YANLIS_DOLGU = PatternFill("solid", fgColor="FFC7CE")
INCE = Side(style="thin", color="BFBFBF")
KENAR = Border(left=INCE, right=INCE, top=INCE, bottom=INCE)
ISARET_BICIMI = '"✓";"";"✗"'  # 1 → ✓, 0 → ✗ (değer sayı olarak kalır, formüllerde kullanılabilir)
YUZDE = "0.0%"
YONTEM_SIRASI = ["zero_shot", "cot", "cot_sc", "pal", "pal_dogrulama"]

# Kayıtlar sayfasının sütunları (formüller bu harflere bakar)
KAYIT_SUTUNLARI = [
    ("Model", "model"), ("Yöntem", "yontem"), ("Soru ID", "id"), ("Zorluk", "zorluk"),
    ("Tür", "tur"), ("Alt tür", "alt_tur"), ("Yazım", "yazim"), ("Doğru (1/0)", "dogru"),
    ("Süre (sn)", "sure_sn"), ("Token", "token"), ("Tahmin", "tahmin"), ("Doğru cevap", "dogru_cevap"),
]
KS = {alan: get_column_letter(i) for i, (_, alan) in enumerate(KAYIT_SUTUNLARI, start=1)}
KAYIT_SAYFASI = "Kayıtlar"
ZORLUK_TANIMLARI = [
    (1, "≤ 2 çözüm adımı", "f(a), 1. derece"),
    (2, "3 adım", "f(a) 2. derece; f(a) = b, 1. derece"),
    (3, "4 adım", "f(a) 3. derece; f(a) = b 2. derece (pozitif kök); f⁻¹(b)"),
    (4, "5–6 adım", "f(a) = b 3. derece; (f∘g)(a); kesirli girdiyle f(a) 3. derece"),
    (5, "≥ 7 adım", "f(g(a)) = b (pozitif kök)"),
]
# Ana set (4 konu × 3 zorluk): Veri Seti Etiketleme Kılavuzu'ndaki ölçütler, ekipçe elle etiketlenir
ANA_SET_TANIMLARI = [
    ("Sözel", "1–2 işlem, küçük tam sayılar", "3–4 işlem; kesir, yüzde, oran, birim dönüşümü",
     "5+ işlem; birden fazla koşul, geriye doğru çözme, gereksiz bilgi"),
    ("Denklem", "Tek bilinmeyenli 1. derece, 1–2 adım", "Parantezli/kesirli 1. derece, iki bilinmeyenli sistem, "
     "çarpanlarına ayrılan 2. derece", "Formül gerektiren 2. derece; köklü, mutlak değerli, parametreli"),
    ("Fonksiyon", "f(a) hesaplama", "f(a) = b çözme, sayısal bileşke, parçalı fonksiyon",
     "Ters fonksiyon, fonksiyonel denklem, bileşke denklemi, parametre"),
    ("Sayılar", "EBOB/EKOK, bölünebilme, asallık", "Kalan, bölen sayısı, EBOB/EKOK sözel",
     "Büyük üslerde kalan, basamak problemleri, çok koşullu"),
]
TUR_ADLARI = {"sozel": "Sözel", "denklem": "Denklem", "fonksiyon": "Fonksiyon", "sayilar": "Sayılar"}


def zorluk_etiketleri(df: pd.DataFrame) -> dict[int, str]:
    """Kayıtlarda zorluk_etiket varsa (ana set) 1 → Kolay, 2 → Orta, 3 → Zor."""
    if "zorluk_etiket" not in df:
        return {}
    v = df.dropna(subset=["zorluk", "zorluk_etiket"]).drop_duplicates("zorluk")
    return {int(z): str(e) for z, e in zip(v["zorluk"], v["zorluk_etiket"])}


def _zorluk_adi(z: int, etiketler: dict[int, str]) -> str:
    return etiketler.get(int(z), f"Zorluk {int(z)}")


# ---------- Biçim yardımcıları ----------

def _baslik_satiri(ws, satir: int, basliklar: list[str], baslangic: int = 1) -> None:
    for j, b in enumerate(basliklar, start=baslangic):
        h = ws.cell(row=satir, column=j, value=b)
        h.font, h.fill, h.border = BASLIK_FONT, BASLIK_DOLGU, KENAR
        h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def _genislikler(ws, genislikler: dict[str, float]) -> None:
    for harf, g in genislikler.items():
        ws.column_dimensions[harf].width = g


def _yazi_tipi(ws) -> None:
    """Başlık dışı tüm dolu hücreler Arial."""
    for satir in ws.iter_rows():
        for h in satir:
            if h.value is not None and not h.font.bold:
                h.font = Font(name=FONT, bold=h.font.bold, italic=h.font.italic, size=h.font.size)


def _sayi(deger):
    if deger is None or (isinstance(deger, float) and pd.isna(deger)):
        return None
    try:
        f = float(deger)
    except (TypeError, ValueError):
        return str(deger)
    return int(f) if f.is_integer() else f


# ---------- Formül üreticileri (testler de bunları kullanır) ----------

def kosullar(model_hucre: str, yontem_hucre: str, zorluk: str | None = None, tur: str | None = None) -> str:
    """COUNTIFS/SUMIFS ölçüt kısmı: model, yöntem ve isteğe bağlı zorluk ve soru türü."""
    k = (f"'{KAYIT_SAYFASI}'!${KS['model']}:${KS['model']},{model_hucre},"
         f"'{KAYIT_SAYFASI}'!${KS['yontem']}:${KS['yontem']},{yontem_hucre}")
    if zorluk is not None:
        k += f",'{KAYIT_SAYFASI}'!${KS['zorluk']}:${KS['zorluk']},{zorluk}"
    if tur is not None:
        k += f",'{KAYIT_SAYFASI}'!${KS['tur']}:${KS['tur']},\"{tur}\""
    return k


def say(model_hucre, yontem_hucre, zorluk=None, tur=None) -> str:
    return f"COUNTIFS({kosullar(model_hucre, yontem_hucre, zorluk, tur)})"


def topla(alan: str, model_hucre, yontem_hucre, zorluk=None, tur=None) -> str:
    return f"SUMIFS('{KAYIT_SAYFASI}'!${KS[alan]}:${KS[alan]},{kosullar(model_hucre, yontem_hucre, zorluk, tur)})"


# ---------- Sayfalar ----------

def kayitlar_sayfasi(wb, df: pd.DataFrame) -> int:
    ws = wb.create_sheet(KAYIT_SAYFASI)
    _baslik_satiri(ws, 1, [b for b, _ in KAYIT_SUTUNLARI])
    for i, r in enumerate(df.itertuples(index=False), start=2):
        for j, (_, alan) in enumerate(KAYIT_SUTUNLARI, start=1):
            ws.cell(row=i, column=j, value=_sayi(getattr(r, alan)) if alan not in ("model", "yontem", "id", "tur", "alt_tur", "yazim") else getattr(r, alan))
    son = len(df) + 1
    tablo = Table(displayName="Kayitlar", ref=f"A1:{get_column_letter(len(KAYIT_SUTUNLARI))}{son}")
    tablo.tableStyleInfo = TableStyleInfo(name="TableStyleLight1", showRowStripes=True)
    ws.add_table(tablo)
    ws.freeze_panes = "A2"
    _genislikler(ws, {"A": 22, "B": 15, "C": 11, "D": 8, "E": 11, "F": 16, "G": 11, "H": 11,
                      "I": 10, "J": 9, "K": 11, "L": 12})
    return son


def ozet_sayfasi(wb, ciftler: list[tuple[str, str]]) -> None:
    ws = wb.create_sheet("Özet")
    ws["A1"] = "Model × yöntem özeti (tüm sorular)"
    ws["A1"].font = Font(name=FONT, bold=True, size=13)
    basliklar = ["Model", "Yöntem", "Soru sayısı", "Doğru", "Doğruluk", "Toplam süre (dk)",
                 "Ort. süre (sn/soru)", "Ort. token"]
    _baslik_satiri(ws, 3, basliklar)
    for i, (model, yontem) in enumerate(ciftler, start=4):
        ws.cell(row=i, column=1, value=model)
        ws.cell(row=i, column=2, value=yontem)
        m, y = f"$A{i}", f"$B{i}"
        ws.cell(row=i, column=3, value=f"={say(m, y)}")
        ws.cell(row=i, column=4, value=f"={topla('dogru', m, y)}")
        ws.cell(row=i, column=5, value=f'=IF(C{i}=0,"",D{i}/C{i})').number_format = YUZDE
        ws.cell(row=i, column=6, value=f"={topla('sure_sn', m, y)}/60").number_format = "0.0"
        ws.cell(row=i, column=7, value=f'=IF(C{i}=0,"",{topla("sure_sn", m, y)}/C{i})').number_format = "0.0"
        ws.cell(row=i, column=8, value=f'=IF(C{i}=0,"",{topla("token", m, y)}/C{i})').number_format = "0"
        for j in range(1, 9):
            ws.cell(row=i, column=j).border = KENAR
    son = 3 + len(ciftler)
    ws.conditional_formatting.add(f"E4:E{son}", ColorScaleRule(
        start_type="num", start_value=0, start_color="F8696B", mid_type="num", mid_value=0.5,
        mid_color="FFEB84", end_type="num", end_value=1, end_color="63BE7B"))
    ws.cell(row=son + 2, column=1, value="Kaynak: Kayıtlar sayfası (COUNTIFS/SUMIFS). Doğruluk = Doğru / Soru sayısı.")
    _genislikler(ws, {"A": 24, "B": 16, "C": 12, "D": 9, "E": 11, "F": 15, "G": 17, "H": 11})
    ws.freeze_panes = "C4"


def zorluk_sayfasi(wb, ciftler: list[tuple[str, str]], zorluklar: list[int],
                   etiketler: dict[int, str] | None = None) -> None:
    etiketler = etiketler or {}
    ws = wb.create_sheet("Zorluk")
    ws["A1"] = "Zorluk seviyesine göre karşılaştırma"
    ws["A1"].font = Font(name=FONT, bold=True, size=13)
    ws["A2"] = ("Her blokta satırlar model × yöntem, sütunlar zorluk seviyesi ("
                + ", ".join(_zorluk_adi(z, etiketler) for z in zorluklar) + ").")
    bloklar = [
        ("Doğruluk", lambda m, y, z: f'=IFERROR({topla("dogru", m, y, z)}/{say(m, y, z)},"")', YUZDE),
        ("Soru sayısı", lambda m, y, z: f"={say(m, y, z)}", "0"),
        ("Doğru sayısı", lambda m, y, z: f"={topla('dogru', m, y, z)}", "0"),
        ("Toplam süre (dk)", lambda m, y, z: f"={topla('sure_sn', m, y, z)}/60", "0.0"),
        ("Ort. süre (sn/soru)", lambda m, y, z: f'=IFERROR({topla("sure_sn", m, y, z)}/{say(m, y, z)},"")', "0.0"),
    ]
    satir = 4
    for ad, formul, bicim in bloklar:
        ws.cell(row=satir, column=1, value=ad).font = Font(name=FONT, bold=True, size=12)
        satir += 1
        _baslik_satiri(ws, satir, ["Model", "Yöntem"] + [_zorluk_adi(z, etiketler) for z in zorluklar])
        ilk = satir + 1
        for model, yontem in ciftler:
            satir += 1
            ws.cell(row=satir, column=1, value=model).border = KENAR
            ws.cell(row=satir, column=2, value=yontem).border = KENAR
            for j, z in enumerate(zorluklar, start=3):
                h = ws.cell(row=satir, column=j, value=formul(f"$A{satir}", f"$B{satir}", str(z)))
                h.number_format, h.border = bicim, KENAR
        if ad == "Doğruluk":
            aralik = f"C{ilk}:{get_column_letter(2 + len(zorluklar))}{satir}"
            ws.conditional_formatting.add(aralik, ColorScaleRule(
                start_type="num", start_value=0, start_color="F8696B", mid_type="num", mid_value=0.5,
                mid_color="FFEB84", end_type="num", end_value=1, end_color="63BE7B"))
        satir += 2
    _genislikler(ws, {"A": 24, "B": 16} | {get_column_letter(j): 11 for j in range(3, 3 + len(zorluklar))})


def konu_zorluk_sayfasi(wb, ciftler: list[tuple[str, str]], turler: list[str], zorluklar: list[int],
                        etiketler: dict[int, str]) -> None:
    """Ana set: her konu için model × yöntem × zorluk doğruluğu (formülle, Kayıtlar sayfasından)."""
    ws = wb.create_sheet("Konu × Zorluk")
    ws["A1"] = "Konu ve zorluğa göre doğruluk"
    ws["A1"].font = Font(name=FONT, bold=True, size=13)
    ws["A2"] = "Hangi model hangi konuda ve hangi zorlukta takılıyor? Hücre = doğruluk; altında soru sayısı."
    satir = 4
    for tur in turler:
        ws.cell(row=satir, column=1, value=TUR_ADLARI.get(tur, tur)).font = Font(name=FONT, bold=True, size=12)
        satir += 1
        basliklar = ["Model", "Yöntem"] + [_zorluk_adi(z, etiketler) for z in zorluklar] + \
                    [f"n ({_zorluk_adi(z, etiketler)})" for z in zorluklar]
        _baslik_satiri(ws, satir, basliklar)
        ilk = satir + 1
        for model, yontem in ciftler:
            satir += 1
            ws.cell(row=satir, column=1, value=model).border = KENAR
            ws.cell(row=satir, column=2, value=yontem).border = KENAR
            for j, z in enumerate(zorluklar, start=3):
                m, y = f"$A{satir}", f"$B{satir}"
                h = ws.cell(row=satir, column=j,
                            value=f'=IFERROR({topla("dogru", m, y, str(z), tur)}/{say(m, y, str(z), tur)},"")')
                h.number_format, h.border = YUZDE, KENAR
                n = ws.cell(row=satir, column=j + len(zorluklar), value=f"={say(m, y, str(z), tur)}")
                n.number_format, n.border = "0", KENAR
        aralik = f"C{ilk}:{get_column_letter(2 + len(zorluklar))}{satir}"
        ws.conditional_formatting.add(aralik, ColorScaleRule(
            start_type="num", start_value=0, start_color="F8696B", mid_type="num", mid_value=0.5,
            mid_color="FFEB84", end_type="num", end_value=1, end_color="63BE7B"))
        satir += 2
    _genislikler(ws, {"A": 24, "B": 16} | {get_column_letter(j): 11 for j in range(3, 3 + 2 * len(zorluklar))})


def soru_matrisi_sayfasi(wb, df: pd.DataFrame, ciftler: list[tuple[str, str]],
                         etiketler: dict[int, str] | None = None) -> None:
    """Satır = soru (zorluğa göre gruplu, gruplar açılır/kapanır), sütun = model/yöntem, hücre = ✓/✗."""
    ws = wb.create_sheet("Soru Matrisi")
    bilgi_sutunlari = ["Soru ID", "Zorluk", "Tür", "Alt tür", "Yazım", "Doğru cevap", "Soru"]
    sonuc_basliklari = [f"{m}\n{y}" for m, y in ciftler]
    _baslik_satiri(ws, 1, bilgi_sutunlari + sonuc_basliklari + ["Çözen", "Çözme oranı"])
    ws.row_dimensions[1].height = 45
    ilk_sonuc = len(bilgi_sutunlari) + 1
    son_sonuc = ilk_sonuc + len(ciftler) - 1
    harf_ilk, harf_son = get_column_letter(ilk_sonuc), get_column_letter(son_sonuc)

    dogru = df.pivot_table(index="id", columns=["model", "yontem"], values="dogru", aggfunc="first")
    sorular = (df.sort_values("id").drop_duplicates("id").set_index("id")
               [["zorluk", "tur", "alt_tur", "yazim", "dogru_cevap", "soru"]])
    sorular["_z"] = sorular["zorluk"].fillna(99)
    sorular = sorular.sort_values(["_z", "tur", "alt_tur"]).drop(columns="_z")

    satir = 1
    for zorluk, grup in sorular.groupby(pd.to_numeric(sorular["zorluk"], errors="coerce").fillna(-1), sort=False):
        satir += 1  # grup başlığı (her zaman görünür)
        etiket = "Zorluk belirsiz" if zorluk == -1 else _zorluk_adi(zorluk, etiketler or {})
        ws.cell(row=satir, column=1, value=f"{etiket}  ({len(grup)} soru)").font = BASLIK_FONT
        for j in range(1, son_sonuc + 3):
            ws.cell(row=satir, column=j).fill = GRUP_DOLGU
        baslik_satiri, grup_ilk = satir, satir + 1
        for soru_id, q in grup.iterrows():
            satir += 1
            degerler = [soru_id, _sayi(q["zorluk"]), q["tur"], q["alt_tur"], q["yazim"],
                        _sayi(q["dogru_cevap"]), q["soru"]]
            for j, d in enumerate(degerler, start=1):
                ws.cell(row=satir, column=j, value=d)
            for j, (m, y) in enumerate(ciftler, start=ilk_sonuc):
                d = dogru.get((m, y), pd.Series(dtype=float)).get(soru_id)
                h = ws.cell(row=satir, column=j, value=None if d is None or pd.isna(d) else int(d))
                h.number_format, h.alignment = ISARET_BICIMI, Alignment(horizontal="center")
            ws.cell(row=satir, column=son_sonuc + 1, value=f"=SUM({harf_ilk}{satir}:{harf_son}{satir})")
            ws.cell(row=satir, column=son_sonuc + 2,
                    value=f'=IFERROR({get_column_letter(son_sonuc + 1)}{satir}/COUNT({harf_ilk}{satir}:{harf_son}{satir}),"")'
                    ).number_format = YUZDE
            ws.row_dimensions[satir].outline_level = 1
        # grup başlığında o gruptaki her model/yöntemin doğruluğu
        for j in range(ilk_sonuc, son_sonuc + 1):
            harf = get_column_letter(j)
            h = ws.cell(row=baslik_satiri, column=j,
                        value=f'=IFERROR(SUM({harf}{grup_ilk}:{harf}{satir})/COUNT({harf}{grup_ilk}:{harf}{satir}),"")')
            h.number_format, h.font = YUZDE, BASLIK_FONT
            h.alignment = Alignment(horizontal="center")

    aralik = f"{harf_ilk}2:{harf_son}{satir}"
    ws.conditional_formatting.add(aralik, CellIsRule(operator="equal", formula=["1"], fill=DOGRU_DOLGU))
    ws.conditional_formatting.add(aralik, CellIsRule(operator="equal", formula=["0"], fill=YANLIS_DOLGU))
    ws.sheet_properties.outlinePr.summaryBelow = False  # grup başlığı üstte
    ws.freeze_panes = ws.cell(row=2, column=ilk_sonuc)
    _genislikler(ws, {"A": 11, "B": 8, "C": 10, "D": 15, "E": 11, "F": 11, "G": 60}
                 | {get_column_letter(j): 13 for j in range(ilk_sonuc, son_sonuc + 3)})


def tablo_sayfasi(wb, ad: str, tablo: pd.DataFrame, aciklama: str) -> None:
    ws = wb.create_sheet(ad)
    ws["A1"] = aciklama
    ws["A1"].font = Font(name=FONT, italic=True)
    _baslik_satiri(ws, 3, [str(c) for c in tablo.columns])
    for i, r in enumerate(tablo.itertuples(index=False), start=4):
        for j, d in enumerate(r, start=1):
            ws.cell(row=i, column=j, value=_sayi(d) if not isinstance(d, (str, bool)) else d).border = KENAR
    for j in range(1, len(tablo.columns) + 1):
        ws.column_dimensions[get_column_letter(j)].width = 16
    if "soru" in tablo.columns:
        ws.column_dimensions[get_column_letter(list(tablo.columns).index("soru") + 1)].width = 70


def aciklama_sayfasi(wb, df: pd.DataFrame, kaynak: Path, ciftler) -> None:
    ws = wb.active
    ws.title = "Açıklama"
    satirlar = [
        ("Türkçe Matematik LLM Deneyi — Sonuç Karşılaştırması", True),
        (f"Oluşturulma: {datetime.now():%d.%m.%Y %H:%M}   Kaynak klasör: {kaynak}", False),
        (f"{len(df)} kayıt · {df['id'].nunique()} soru · {df['model'].nunique()} model · "
         f"{df['yontem'].nunique()} yöntem · {len(ciftler)} model/yöntem çifti", False),
        ("", False),
        ("Sayfalar", True),
        ("Özet: her model/yöntemin tüm sorulardaki doğruluğu, toplam ve ortalama süresi.", False),
        ("Zorluk: aynı ölçüler zorluk seviyesine göre ayrı ayrı; model karşılaştırması burada.", False),
        ("Konu × Zorluk (ana set): her konu için zorluk seviyelerine göre doğruluk.", False),
        ("Soru Matrisi: her satır bir soru, her sütun bir model/yöntem. ✓ = doğru, ✗ = yanlış, boş = çalıştırılmadı.", False),
        ("   Sorular zorluğa göre gruplanmıştır; gri satır grubun başlığıdır ve o gruptaki doğruluk oranını gösterir.", False),
        ("   Soldaki [−]/[+] düğmeleriyle gruplar kapatılıp açılabilir; 'Çözen' kaç model/yöntemin doğru bildiğidir.", False),
        ("Kayıtlar: ham sonuçlar. Özet ve Zorluk sayfaları buradan formülle hesaplanır.", False),
        ("Şüpheli Etiketler: modellerin çoğunluğu aynı cevapta birleşip veri setiyle çelişen sorular (elle incelenmeli).", False),
        ("", False),
        ("Zorluk tanımı (model sonuçlarından bağımsız, sorunun yapısından hesaplanır)", True),
    ]
    for i, (metin, kalin) in enumerate(satirlar, start=1):
        h = ws.cell(row=i, column=1, value=metin)
        h.font = Font(name=FONT, bold=kalin, size=14 if i == 1 else 11)
    satir = len(satirlar) + 1
    if zorluk_etiketleri(df):  # ana set: kılavuzdaki elle etiketleme ölçütleri
        ws.cell(row=satir - 1, column=1,
                value="Zorluk tanımı (Veri Seti Etiketleme Kılavuzu; ekipçe elle etiketlenmiştir)").font = BASLIK_FONT
        _baslik_satiri(ws, satir, ["Konu", "Kolay", "Orta", "Zor"])
        for satir_degerleri in ANA_SET_TANIMLARI:
            satir += 1
            for j, d in enumerate(satir_degerleri, start=1):
                h = ws.cell(row=satir, column=j, value=d)
                h.border, h.alignment = KENAR, Alignment(wrap_text=True, vertical="top")
        _genislikler(ws, {"A": 14, "B": 40, "C": 45, "D": 50})
        return
    _baslik_satiri(ws, satir, ["Zorluk", "Sözel sorular", "Üretilmiş fonksiyon/denklem soruları"])
    for z, sozel, uretilen in ZORLUK_TANIMLARI:
        satir += 1
        for j, d in enumerate([z, sozel, uretilen], start=1):
            ws.cell(row=satir, column=j, value=d).border = KENAR
    ws.cell(row=satir + 2, column=1,
            value="Pilot setin (gsm_/fonk_/denk_) zorlukları aynı kuralla sonradan atanmıştır; pilotta "
                  "üretilmiş sorular yalnızca 1–3. seviyededir, 4–5. seviyede yalnızca sözel soru vardır.")
    _genislikler(ws, {"A": 12, "B": 30, "C": 70})
    ws.column_dimensions["A"].width = 14


# ---------- Ana fonksiyon ----------

def kitap_olustur(df: pd.DataFrame, cikti: Path, kaynak: Path,
                  supheli: pd.DataFrame | None = None, tanimsiz: pd.DataFrame | None = None) -> Path:
    df = df.copy()
    df["dogru"] = df["dogru_mu"].astype(int)
    df["zorluk"] = pd.to_numeric(df["zorluk"], errors="coerce")
    sira = {y: i for i, y in enumerate(YONTEM_SIRASI)}
    df = df.sort_values(["model", "yontem", "zorluk", "id"],
                        key=lambda s: s.map(sira).fillna(99) if s.name == "yontem" else s)
    ciftler = list(dict.fromkeys(zip(df["model"], df["yontem"])))
    zorluklar = sorted(int(z) for z in df["zorluk"].dropna().unique()) or [1]
    etiketler = zorluk_etiketleri(df)
    turler = [t for t in TUR_ADLARI if t in set(df["tur"].dropna())]

    wb = Workbook()
    aciklama_sayfasi(wb, df, kaynak, ciftler)
    ozet_sayfasi(wb, ciftler)
    zorluk_sayfasi(wb, ciftler, zorluklar, etiketler)
    if len(turler) > 1 and df["zorluk"].notna().any():
        konu_zorluk_sayfasi(wb, ciftler, turler, zorluklar, etiketler)
    soru_matrisi_sayfasi(wb, df, ciftler, etiketler)
    kayitlar_sayfasi(wb, df)
    if supheli is not None and not supheli.empty:
        tablo_sayfasi(wb, "Şüpheli Etiketler", supheli,
                      "Modellerin çoğunluğu aynı cevapta birleşip veri setindeki doğru cevapla çelişiyor; elle inceleyin.")
    if tanimsiz is not None and not tanimsiz.empty:
        tablo_sayfasi(wb, "Tanımsız Tespiti", tanimsiz,
                      "Tuzak (çözülemez) sorularda yakalama ve normal sorularda yanlış alarm (eval/analiz.py).")
    for ws in wb.worksheets:
        _yazi_tipi(ws)
    wb.calculation.fullCalcOnLoad = True  # formüller Excel açılırken hesaplanır
    cikti = Path(cikti)
    cikti.parent.mkdir(parents=True, exist_ok=True)
    wb.save(cikti)
    return cikti


def main(argv: list[str] | None = None) -> Path:
    from eval.analiz import normal_sorular, supheli_etiketler, tanimsiz_tespiti, yukle
    ap = argparse.ArgumentParser(description="Sonuçları Excel karşılaştırma dosyasına aktarır.")
    ap.add_argument("--sonuclar", type=Path, default=SONUC_KLASORU)
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: <sonuclar>/analiz/karsilastirma.xlsx")
    args = ap.parse_args(argv)
    tum = yukle(args.sonuclar)
    df = normal_sorular(tum)
    tanimsiz = tanimsiz_tespiti(tum) if (tum["tur"] == "tuzak").any() else None
    yol = kitap_olustur(df, args.cikti or args.sonuclar / "analiz" / "karsilastirma.xlsx", args.sonuclar,
                        supheli_etiketler(df), tanimsiz)
    print(f"Excel dosyası: {yol}")
    return yol


if __name__ == "__main__":
    main()
