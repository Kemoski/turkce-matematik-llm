"""
Excel karşılaştırma dosyası. Bu ortamda LibreOffice olmadığı için formüller Excel'de açılırken
hesaplanır; burada formüller ayrıştırılıp Kayıtlar sayfasının verisiyle pandas'ta değerlendirilir
ve analiz.py sonuçlarıyla karşılaştırılır (yanlış sütun/satır referansını yakalamak için).
"""
import re

import pandas as pd
import pytest
from openpyxl import load_workbook

from eval import analiz, excel_rapor
from test_analiz_zorluk import v2_sonuclari

ARALIK = re.compile(r"'Kayıtlar'!\$([A-Z]+):\$\1")


@pytest.fixture(scope="module")
def kitap(tmp_path_factory):
    klasor = tmp_path_factory.mktemp("excel")
    v2_sonuclari(klasor)
    df = analiz.yukle(klasor)
    yol = excel_rapor.kitap_olustur(df, klasor / "k.xlsx", klasor, analiz.supheli_etiketler(df))
    return load_workbook(yol), df


def kayitlar_tablosu(wb) -> pd.DataFrame:
    ws = wb["Kayıtlar"]
    satirlar = list(ws.iter_rows(values_only=True))
    harfler = [ws.cell(row=1, column=j).column_letter for j in range(1, len(satirlar[0]) + 1)]
    return pd.DataFrame(satirlar[1:], columns=harfler)


def hesapla(formul: str, k: pd.DataFrame, ws) -> float | str:
    """Bu modülün ürettiği formül biçimlerini değerlendirir: COUNTIFS, SUMIFS, IFERROR, /60."""
    def hucre(ref):
        return ws[ref.replace("$", "")].value

    def maske(arglar):
        m = pd.Series(True, index=k.index)
        for aralik, olcut in zip(arglar[::2], arglar[1::2]):
            sutun = ARALIK.match(aralik).group(1)
            deger = hucre(olcut) if re.fullmatch(r"\$?[A-Z]+\$?\d+", olcut) else float(olcut)
            m &= k[sutun].astype(str) == str(deger) if isinstance(deger, str) else k[sutun] == deger
        return m

    def countifs(eslesme):
        return str(int(maske(eslesme.group(1).split(",")).sum()))

    def sumifs(eslesme):
        arglar = eslesme.group(1).split(",")
        toplam_sutun = ARALIK.match(arglar[0]).group(1)
        return str(float(k.loc[maske(arglar[1:]), toplam_sutun].astype(float).sum()))

    ifade = formul.lstrip("=")
    ifade = re.sub(r"COUNTIFS\(([^()]*)\)", countifs, ifade)
    ifade = re.sub(r"SUMIFS\(([^()]*)\)", sumifs, ifade)
    m = re.fullmatch(r'IFERROR\((.*),""\)', ifade)
    if m:
        try:
            return eval(m.group(1))  # yalnızca sayılar ve aritmetik kaldı
        except ZeroDivisionError:
            return ""
    return eval(ifade)


def test_sayfalar_var(kitap):
    wb, _ = kitap
    # sentetik sonuçlarda birden fazla soru türü var → konu × zorluk sayfası da oluşur
    assert wb.sheetnames[:6] == ["Açıklama", "Özet", "Zorluk", "Konu × Zorluk", "Soru Matrisi", "Kayıtlar"]
    assert wb.calculation.fullCalcOnLoad is True


def test_kayitlar_basliklari_formul_harfleriyle_uyumlu(kitap):
    wb, df = kitap
    ws = wb["Kayıtlar"]
    for baslik, alan in excel_rapor.KAYIT_SUTUNLARI:
        assert ws[f"{excel_rapor.KS[alan]}1"].value == baslik
    assert ws.max_row == len(df) + 1


def test_ozet_formulleri_analizle_ayni(kitap):
    wb, df = kitap
    ws, k = wb["Özet"], kayitlar_tablosu(wb)
    ozet = analiz.ozet_tablosu(df).set_index(["model", "yontem"])
    satir = 4
    while ws.cell(row=satir, column=1).value:
        anahtar = (ws.cell(row=satir, column=1).value, ws.cell(row=satir, column=2).value)
        n = hesapla(ws.cell(row=satir, column=3).value, k, ws)
        dogru = hesapla(ws.cell(row=satir, column=4).value, k, ws)
        sure_dk = hesapla(ws.cell(row=satir, column=6).value, k, ws)
        assert (n, dogru) == (ozet.loc[anahtar, "n"], ozet.loc[anahtar, "dogru"])
        assert sure_dk == pytest.approx(ozet.loc[anahtar, "ort_sure_sn"] * n / 60)
        satir += 1
    assert satir - 4 == len(ozet)


def test_zorluk_dogrulugu_model_ozetiyle_ayni(kitap):
    wb, df = kitap
    ws, k = wb["Zorluk"], kayitlar_tablosu(wb)
    beklenen = analiz.model_ozeti(df).set_index(["model", "yontem", "zorluk"])["dogruluk"]
    # ilk blok "Doğruluk": başlık satırı 5, veriler 6'dan itibaren
    assert ws["A4"].value == "Doğruluk" and ws["C5"].value == "Zorluk 1"
    kontrol = 0
    for satir in range(6, 6 + len(df.groupby(["model", "yontem"]))):
        m, y = ws.cell(row=satir, column=1).value, ws.cell(row=satir, column=2).value
        for j, z in enumerate(range(1, 6), start=3):
            deger = hesapla(ws.cell(row=satir, column=j).value, k, ws)
            assert deger * 100 == pytest.approx(beklenen[(m, y, z)]), (m, y, z)
            kontrol += 1
    assert kontrol == 30


def test_soru_matrisi_isaretleri_ve_gruplar(kitap):
    wb, df = kitap
    ws = wb["Soru Matrisi"]
    basliklar = [ws.cell(row=1, column=j).value for j in range(1, ws.max_column + 1)]
    assert basliklar[-2:] == ["Çözen", "Çözme oranı"] and basliklar[6] == "Soru"
    gruplar, sorular = [], 0
    for satir in range(2, ws.max_row + 1):
        ilk = ws.cell(row=satir, column=1).value
        if isinstance(ilk, str) and ilk.startswith("Zorluk"):
            gruplar.append(ilk)
            continue
        sorular += 1
        assert ws.row_dimensions[satir].outline_level == 1
        for j, baslik in enumerate(basliklar[7:-2], start=8):
            model, yontem = baslik.split("\n")
            beklenen = int(df[(df.id == ilk) & (df.model == model) & (df.yontem == yontem)]["dogru_mu"].iloc[0])
            h = ws.cell(row=satir, column=j)
            assert h.value == beklenen and h.number_format == excel_rapor.ISARET_BICIMI
        son = ws.cell(row=satir, column=len(basliklar) - 1).value
        assert son == f"=SUM(H{satir}:{ws.cell(row=satir, column=len(basliklar) - 2).column_letter}{satir})"
    assert gruplar == [f"Zorluk {z}  (10 soru)" for z in range(1, 6)] and sorular == 50


def test_yazi_tipi_arial(kitap):
    wb, _ = kitap
    for ws in wb.worksheets:
        for satir in ws.iter_rows(max_row=10):
            for h in satir:
                if h.value is not None:
                    assert h.font.name == "Arial", (ws.title, h.coordinate)


def test_analiz_excel_uretir(tmp_path):
    v2_sonuclari(tmp_path)
    analiz.analiz_et(tmp_path)
    assert (tmp_path / "analiz" / "karsilastirma.xlsx").stat().st_size > 5000
