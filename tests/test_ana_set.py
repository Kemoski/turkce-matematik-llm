"""Ana set (4 konu × Kolay/Orta/Zor): Excel'den set kurma, etiket uyumu, deney alt kümesi, analiz ve arayüz."""
import json

import openpyxl
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from data import ana_set_olustur as aso
from data import etiket_uyumu as eu
from eval import analiz
from eval.calistir import hucre_basina
from eval.excel_rapor import kitap_olustur

SUTUNLAR = ["soru_id", "konu", "soru_tr", "soru_en", "cevap", "kaynak_etiketi", "oneri", "bizim_zorluk",
            "etiketleyen", "notlar"]


def excel_yaz(yol, satirlar, sutunlar=SUTUNLAR, gerekce=None):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.append(sutunlar)
    for s in satirlar:
        ws.append([s.get(c) for c in sutunlar])
    if gerekce is not None:
        g = wb.create_sheet("gerekce")
        g.append(["soru_id", "notlar"])
        for r in gerekce:
            g.append(r)
    wb.save(yol)


def satir(sid, konu="Denklem", tr="2x + 3 = 11 ise x kaçtır?", en="Solve 2x+3=11.", cevap="4",
          zorluk="Kolay", not_=None):
    return {"soru_id": sid, "konu": konu, "soru_tr": tr, "soru_en": en, "cevap": cevap,
            "bizim_zorluk": zorluk, "etiketleyen": "Ali", "notlar": not_}


# ---------- Cevap ve kaynak ----------

@pytest.mark.parametrize("ham, beklenen", [
    (72, 72.0), (35.0, 35.0), ("-3", -3.0), ("2.25", 2.25), ("7/2", 3.5),
    ("\\frac{15}{4}", 3.75), ("-\\tfrac{32}{3}", -32 / 3), ("\\dfrac{1}{2}", 0.5), ("$12$", 12.0),
])
def test_cevap_sayisi(ham, beklenen):
    assert aso.cevap_sayisi(ham) == pytest.approx(beklenen)


@pytest.mark.parametrize("ham", ["\\sqrt{2}", "(1, 3)", "-2, 1", "x+1", None, float("nan"), "\\frac{1}{0}"])
def test_cevap_sayisi_tek_sayi_degilse_none(ham):
    assert aso.cevap_sayisi(ham) is None


def test_kaynak_adi():
    assert aso.kaynak_adi("gsm8k_12") == "gsm8k_tr"
    assert aso.kaynak_adi("MATH-algebra-test_5") == "MATH"
    assert aso.kaynak_adi("DM-linear_1d-train_easy_001") == "DeepMind"
    assert aso.kaynak_adi("URETILEN-zor_denklem_001") == "uretilen"
    assert aso.kaynak_adi("tmd_44") == "tmd"


# ---------- Uygunluk ve seçim ----------

def test_kullanilabilir_kurallari():
    df = pd.DataFrame([
        satir("a"), satir("b", not_="konu dışı"), satir("c", not_="Cevap şüpheli"), satir("d", not_="kararsız"),
        satir("e", cevap="\\sqrt{3}", tr="soru e"), satir("f", zorluk=None, tr="soru f"),
        satir("g", tr="2x + 3 = 11 ise x kaçtır?"),  # a ile aynı metin
        satir("h", konu="Geometri", tr="soru h"), satir("i", konu="Sayılar", tr="EBOB(24, 36) kaçtır?", cevap=12),
    ])
    uygun, elenen = aso.kullanilabilir(df)
    assert list(uygun["soru_id"]) == ["a", "i"]
    assert dict(zip(elenen["soru_id"], elenen["neden"])) == {
        "b": "konu dışı", "c": "cevap şüpheli", "d": "kararsız", "e": "cevap sayı değil", "f": "zorluk boş",
        "g": "tekrar eden soru", "h": "konu tanınmadı"}
    assert uygun.set_index("soru_id").loc["i", "tur"] == "sayilar"


def test_ilk_kopya_elendiyse_ikinci_kopya_kalir():
    uygun, elenen = aso.kullanilabilir(pd.DataFrame([satir("a", not_="cevap şüpheli"), satir("b")]))
    assert list(uygun["soru_id"]) == ["b"] and list(elenen["neden"]) == ["cevap şüpheli"]


def test_hucre_ozeti_eksik_seviye_sifir():
    uygun, _ = aso.kullanilabilir(pd.DataFrame([satir("a"), satir("b", tr="başka", zorluk="Zor")]))
    o = aso.hucre_ozeti(uygun)
    assert list(o.columns) == ["Kolay", "Orta", "Zor"] and o.loc["denklem", "Orta"] == 0
    assert aso.hucre_ozeti(uygun.head(0)).empty


def test_sec_hucre_basina_turkcesi_olan_once_ve_deterministik():
    satirlar = [satir(f"k{i}", tr=(f"soru {i}" if i % 2 else None), en=f"q {i}") for i in range(10)]
    satirlar += [satir(f"z{i}", zorluk="Zor", tr=f"zor {i}") for i in range(3)]
    uygun, _ = aso.kullanilabilir(pd.DataFrame(satirlar))
    s1, s2 = aso.sec(uygun, 4), aso.sec(uygun, 4)
    assert list(s1["soru_id"]) == list(s2["soru_id"])
    kolay = s1[s1["zorluk"] == 1]
    assert len(kolay) == 4 and kolay["soru_tr"].notna().all()  # 5 Türkçe aday var, hepsi Türkçe seçilir
    assert len(s1[s1["zorluk"] == 3]) == 3  # hücrede az soru varsa hepsi


def test_ana_set_ucuca(tmp_path):
    excel_yaz(tmp_path / "etiketleme_denklem.xlsx", [
        satir("d1"), satir("d2", tr=None, en="Solve 3x = 9.", cevap="3", zorluk="Orta"),
        satir("d3", tr="√(x + 5) = x − 1 ise x?", cevap="4", zorluk="Zor"), satir("d4", not_="konu dışı", tr="z")])
    # notlar ve etiketleyen sütunu silinmiş dosya: notlar gerekce sayfasından alınır
    excel_yaz(tmp_path / "etiketleme_sozel.xlsx",
              [satir("s1", konu="Sözel problem", tr="Ali'nin 12 kalemi var...", cevap=17.0),
               satir("s2", konu="Sözel problem", tr="Bozuk soru", cevap=5)],
              sutunlar=SUTUNLAR[:8], gerekce=[["s1", None], ["s2", "cevap şüpheli"]])
    pd.DataFrame({"soru_id": ["d2"], "soru_tr": ["3x = 9 ise x kaçtır?"]}).to_csv(
        tmp_path / "ceviriler.csv", index=False)
    kayitlar, secim, bekleyen, elenen = aso.ana_set(tmp_path, hucre=100)
    ids = [k["id"] for k in kayitlar]
    assert ids == ["s1", "d1", "d2", "d3"]  # sözel önce, sonra zorluk sırası
    d2 = next(k for k in kayitlar if k["id"] == "d2")
    assert d2["soru"] == "3x = 9 ise x kaçtır?" and d2["zorluk"] == 2 and d2["zorluk_etiket"] == "Orta"
    assert {"s2", "d4"} == set(elenen["soru_id"]) and bekleyen.empty
    assert kayitlar[0]["dogru_cevap"] == 17.0 and kayitlar[0]["tur"] == "sozel" and kayitlar[0]["dil"] == "tr"


def test_hucre_ici_sira_karisik_ve_sabit(tmp_path):
    """Deney hücrenin ilk N sorusunu aldığından sıra kaynağa/kimliğe göre olmamalı."""
    excel_yaz(tmp_path / "etiketleme_denklem.xlsx", [satir(f"d{i:02d}", tr=f"soru {i}") for i in range(30)])
    ids = [k["id"] for k in aso.ana_set(tmp_path)[0]]
    assert ids != sorted(ids) and ids == [k["id"] for k in aso.ana_set(tmp_path)[0]]


def test_cevirisi_olmayanlar_bekleyen_listesine(tmp_path):
    excel_yaz(tmp_path / "etiketleme_denklem.xlsx", [satir("d1"), satir("d2", tr=None, en="Solve 3x = 9.", cevap="3")])
    kayitlar, _, bekleyen, _ = aso.ana_set(tmp_path)
    assert [k["id"] for k in kayitlar] == ["d1"] and list(bekleyen["soru_id"]) == ["d2"]
    kayitlar, _, _, _ = aso.ana_set(tmp_path, ingilizce_dahil=True)
    en = next(k for k in kayitlar if k["id"] == "d2")
    assert en["dil"] == "en" and en["soru"] == "Solve 3x = 9."


def test_eksik_zorunlu_sutun_hata(tmp_path):
    excel_yaz(tmp_path / "etiketleme_x.xlsx", [satir("a")], sutunlar=["soru_id", "konu", "soru_tr"])
    with pytest.raises(ValueError, match="eksik sütun"):
        aso.ana_set(tmp_path)


# ---------- Etiket uyumu (Cohen kappa) ----------

def test_kappa_bilinen_degerler():
    a = pd.Series(["Kolay"] * 5 + ["Orta"] * 5 + ["Zor"] * 5)
    assert eu.kappa(a, a) == pytest.approx(1.0)
    # 15 sorunun 12'sinde uyum; beklenen uyum 1/3 → κ = (0.8 − 1/3) / (1 − 1/3) = 0.7
    b = pd.Series(["Kolay"] * 4 + ["Orta"] + ["Orta"] * 4 + ["Zor"] + ["Zor"] * 4 + ["Kolay"])
    assert eu.kappa(a, b) == pytest.approx(0.7)
    # ağırlıklı kappa: yalnız komşu seviyelerde (Kolay↔Orta, Orta↔Zor) anlaşmazlık varsa uyum daha yüksek çıkar
    komsu = pd.Series(["Kolay"] * 4 + ["Orta"] * 6 + ["Zor"] * 5)
    komsu.iloc[14] = "Orta"
    assert eu.kappa(a, komsu, agirlikli=True) > eu.kappa(a, komsu)


def test_uyum_dosyalardan(tmp_path):
    excel_yaz(tmp_path / "a.xlsx", [satir("1"), satir("2", zorluk="Orta"), satir("3", zorluk="Zor"), satir("4")])
    excel_yaz(tmp_path / "b.xlsx", [satir("1"), satir("2", zorluk="Zor"), satir("3", zorluk="Zor"), satir("9")])
    s = eu.uyum(eu.etiketleri_oku(tmp_path / "a.xlsx"), eu.etiketleri_oku(tmp_path / "b.xlsx"))
    assert s["ortak_soru"] == 3 and s["yuzde_uyum"] == pytest.approx(66.7)
    assert list(s["anlasmazlik"]["soru_id"]) == ["2"]
    assert s["karisiklik"].loc["Orta", "Zor"] == 1
    assert eu.yorum(0.9) == "çok iyi" and eu.yorum(0.65) == "iyi" and eu.yorum(0.1) == "çok zayıf"


# ---------- Deney alt kümesi ----------

def test_hucre_basina_sirayi_korur():
    ornekler = [{"id": i, "tur": t, "zorluk": z} for i, (t, z) in enumerate(
        [("sozel", 1)] * 3 + [("denklem", 1)] * 2 + [("sozel", 3)] * 3)]
    secilen = hucre_basina(ornekler, 2)
    assert [o["id"] for o in secilen] == [0, 1, 3, 4, 5, 6]


# ---------- Analiz ve Excel ----------

def ana_sonuclar(klasor):
    turler = ["sozel", "denklem", "fonksiyon", "sayilar"]
    adlar = {1: "Kolay", 2: "Orta", 3: "Zor"}
    for model in ("m1", "m2"):
        with open(klasor / f"{model}_cot.jsonl", "w", encoding="utf-8") as f:
            for i in range(48):
                tur, z = turler[i % 4], i // 16 + 1
                dogru = z < 3 or (model == "m2" and tur != "sayilar")
                f.write(json.dumps({"id": f"q{i}", "model": model, "yontem": "cot", "tur": tur, "zorluk": z,
                                    "zorluk_etiket": adlar[z], "yazim": "standart", "soru": f"s{i}",
                                    "dogru_cevap": 1, "tahmin": 1 if dogru else 0, "dogru_mu": dogru,
                                    "sure_sn": 1.0, "token": 10}, ensure_ascii=False) + "\n")


def test_konu_zorluk_tablosu_ve_grafikler(tmp_path):
    ana_sonuclar(tmp_path)
    df = analiz.yukle(tmp_path)
    assert analiz.zorluk_etiketleri(df) == {1: "Kolay", 2: "Orta", 3: "Zor"}
    tablolar = analiz.tablolari_hesapla(df)
    kz = tablolar["konu_zorluk"]
    assert list(kz["tur"].unique()) == ["sozel", "denklem", "fonksiyon", "sayilar"]
    assert len(kz) == 2 * 4 * 3 and set(kz["n"]) == {4}
    m1_zor = kz[(kz.model == "m1") & (kz.zorluk == 3)]["dogruluk"]
    assert (m1_zor == 0).all()
    assert tablolar["model_ozeti"]["zorluk_etiket"].tolist()[:3] == ["Kolay", "Orta", "Zor"]
    figs = analiz.grafikler(df, tablolar)
    assert {"konu_zorluk", "zorluk_egrisi", "soru_haritasi", "kirilim_tur"} <= set(figs)
    eksen = figs["zorluk_egrisi"].axes[0]
    assert [t.get_text() for t in eksen.get_xticklabels()] == ["Kolay", "Orta", "Zor"]
    assert [t.get_text() for t in figs["kirilim_tur"].axes[0].get_xticklabels()] == \
        ["Sözel", "Denklem", "Fonksiyon", "Sayılar"]


def test_excel_konu_zorluk_sayfasi(tmp_path):
    ana_sonuclar(tmp_path)
    df = analiz.normal_sorular(analiz.yukle(tmp_path))
    yol = kitap_olustur(df, tmp_path / "k.xlsx", tmp_path)
    wb = openpyxl.load_workbook(yol)
    assert "Konu × Zorluk" in wb.sheetnames
    ws = wb["Konu × Zorluk"]
    degerler = [c.value for r in ws.iter_rows() for c in r if c.value]
    assert "Sayılar" in degerler and "Kolay" in degerler and "n (Zor)" in degerler
    formul = next(v for v in degerler if isinstance(v, str) and v.startswith("=IFERROR"))
    assert '"sozel"' in formul
    z = wb["Zorluk"]
    assert [z.cell(5, j).value for j in range(3, 6)] == ["Kolay", "Orta", "Zor"]
    assert any("Etiketleme Kılavuzu" in str(c.value) for r in wb["Açıklama"].iter_rows() for c in r)


# ---------- Arayüz ----------

def test_api_ana_set_bilgisi_ve_soru(sahte_ollama, monkeypatch, tmp_path):
    from api import sunucu
    yol = tmp_path / "ana.jsonl"
    yol.write_text("\n".join(json.dumps(k, ensure_ascii=False) for k in [
        {"id": "a", "tur": "sozel", "zorluk": 1, "zorluk_etiket": "Kolay", "soru": "s", "dogru_cevap": 1},
        {"id": "b", "tur": "sayilar", "zorluk": 3, "zorluk_etiket": "Zor", "soru": "t", "dogru_cevap": 2},
    ]), encoding="utf-8")
    monkeypatch.setitem(sunucu.VERI_SETLERI, "ana", yol)
    istemci = TestClient(sunucu.uygulama)
    b = istemci.get("/api/veri-bilgisi?veri=ana").json()
    assert b["zorluklar"] == [{"deger": 1, "ad": "Kolay"}, {"deger": 3, "ad": "Zor"}]
    assert b["turler"] == ["sayilar", "sozel"]
    q = istemci.get("/api/test-sorusu?veri=ana&zorluk=3&tur=sayilar").json()
    assert q["id"] == "b" and q["zorluk_etiket"] == "Zor"
    assert istemci.get("/api/test-sorusu?veri=ana&tur=denklem").status_code == 404
