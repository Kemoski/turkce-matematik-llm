"""Arapça ve Çince dil deneyi: prompt şablonları, rakam dönüşümü, çeviri betiği, --dil ar/zh parçaları."""
import json

import pytest

from cozucu import ayarlar
from cozucu.cevap import cevabi_ayikla, esit_mi, rakamlari_duzelt, tanimsiz_mi
from cozucu.solvers.promptlar import COT, PAL, PAL_DUZELTME, ZERO_SHOT, doldur
from cozucu.veri import jsonl_oku
from data import cevir
from eval import dil_karsilastir, partlar


@pytest.mark.parametrize("dil, etiket, yazi", [("ar", "السؤال:", "أنت معلم"), ("zh", "题目：", "数学老师")])
def test_sablonlar_hedef_dilde(dil, etiket, yazi):
    ayarlar.PROMPT_DILI = dil
    cot = doldur(COT, "Q")
    assert yazi in cot and etiket in cot and "\\boxed{" in cot and cot.rstrip().endswith("Q")
    for sablon in (ZERO_SHOT, PAL, PAL_DUZELTME):
        m = doldur(sablon, "Q", kod="x", hata="y")
        assert not any(t in m for t in ("Türkçe", "Soru:", "Örnek", "Question:"))
    assert "cevap" in doldur(PAL, "Q")  # kod değişkeni her dilde aynı


@pytest.mark.parametrize("metin, beklenen", [
    ("الجواب هو \\boxed{٤٢}", 42), ("\\boxed{٣٫٥}", 3.5), ("答案是 \\boxed{１２}", 12),
    ("所以答案：\\boxed{1,250}", 1250), ("\\boxed{-٧}", -7), ("الناتج ١٢٥٠ دولار", 1250),
])
def test_arapca_cince_rakamlar(metin, beklenen):
    assert esit_mi(cevabi_ayikla(metin), beklenen)


def test_cince_virgul_ondalik_sayilmaz():
    # "3，5" bir liste (3 ve 5); son sayı 5 okunmalı, 3.5 değil
    assert cevabi_ayikla("数字是 3，5") == 5
    assert rakamlari_duzelt("٫٬％") == ".,%"


def test_tanimsiz_hedef_dillerde():
    assert tanimsiz_mi("\\boxed{UNDEFINED}") and tanimsiz_mi("\\boxed{غير معرّف}") and tanimsiz_mi("\\boxed{未定义}")


@pytest.mark.parametrize("kaynak, ceviri, dil, sorun", [
    ("John has 12 apples and buys $3$ more.", "لدى جون 12 تفاحة ويشتري $3$ أخرى.", "ar", None),
    ("John has 12 apples.", "لدى جون ١٢ تفاحة.", "ar", None),  # Arapça rakam da kabul
    ("Find $f(2)$ if $f(x)=x^2+1$.", "若 $f(x)=x^2+1$，求 $f(2)$。", "zh", None),
    ("It costs 1,250 dollars.", "它花费1250美元。", "zh", None),
    ("John has 12 apples.", "لدى جون تفاحات.", "ar", "eksik sayı"),
    ("Find $x$.", "求 x。", "zh", None),  # $ işaretinin düşmesi zararsız
    ("Solve 2x = 4 for x.", "حل $2x = 4$ لإيجاد $x$.", "ar", None),
    ("Find $\\frac{1}{2} + \\sqrt{9}$.", "求 1/2 + $\\sqrt{9}$。", "zh", "formül değişti: \\frac"),
    ("John has 12 apples.", "John has 12 apples.", "zh", "hedef dilde değil"),
    ("x", "", "ar", "boş"),
])
def test_ceviri_denetimi(kaynak, ceviri, dil, sorun):
    s = cevir.denetle(kaynak, ceviri, dil)
    assert (not s) if sorun is None else any(sorun in x for x in s)


def test_temizle():
    assert cevir.temizle("<think>a</think>```\n翻译：求 x\n```") == "求 x"


def en_set(yol, n=4):
    satirlar = [{"id": f"q{i}", "tur": "sozel", "zorluk": 1, "zorluk_etiket": "Kolay", "dil": "en",
                 "soru": f"Ali has {i + 10} apples.", "dogru_cevap": i + 10, "yazim": "standart"} for i in range(n)]
    yol.write_text("\n".join(json.dumps(s) for s in satirlar), encoding="utf-8")
    return yol


def test_cevir_devam_eder_ve_denetler(sahte_ollama, tmp_path):
    kaynak, cikti = en_set(tmp_path / "en.jsonl"), tmp_path / "ana_set_ar.jsonl"
    # q2 sayıyı düşürür (iki denemede de) → işaretlenir; diğerleri doğru çevrilir
    sahte_ollama.yanitla(lambda p, g: "لدى علي تفاحات." if "12 apples" in p else
                         "لدى علي " + p.split("Ali has ")[1].split(" ")[0] + " تفاحة.")
    assert cevir.main(["--dil", "ar", "--kaynak", str(kaynak), "--cikti", str(cikti), "--model", "m", "--n", "2"]) == 0
    assert len(sahte_ollama.cagrilar) == 2
    # aynı çıktıya tam çalıştırma: ilk 2 soru parça dosyasından gelir, yalnızca 2 yeni soru çevrilir
    assert cevir.main(["--dil", "ar", "--kaynak", str(kaynak), "--cikti", str(cikti), "--model", "m"]) == 0
    assert len(sahte_ollama.cagrilar) == 2 + 1 + 2  # q3 bir kez, q2 iki kez (tekrar denemesi)
    kayit = jsonl_oku(cikti)
    assert [k["id"] for k in kayit] == ["q0", "q1", "q2", "q3"]
    assert all(k["dil"] == "ar" and k["kaynak_metin_en"].startswith("Ali has") for k in kayit)
    assert [k["ceviri_kontrol"] for k in kayit] == [True, True, False, True]
    assert kayit[2]["ceviri_tekrar"] and "eksik sayı: 12" in kayit[2]["ceviri_sorun"]
    assert "q2" in (tmp_path / "ana_set_ar_kontrol.csv").read_text(encoding="utf-8-sig")
    assert all(g["options"]["temperature"] == 0 for g in sahte_ollama.cagrilar)


def test_elle_duzeltmeler_uygulanir(sahte_ollama, tmp_path):
    kaynak, cikti = en_set(tmp_path / "en.jsonl", n=3), tmp_path / "ana_set_ar.jsonl"
    sahte_ollama.yanitla(lambda p, g: "لدى علي " + p.split("Ali has ")[1].split(" ")[0] + " تفاحة.")
    (tmp_path / "ana_set_ar_duzeltme.json").write_text(json.dumps({
        "q0": {"neden": "x", "soru": "نص جديد 10"}, "q1": {"neden": "y", "degistir": [["تفاحة", "تفاحات"]]},
        "q2": {"neden": "doğru"}}, ensure_ascii=False), encoding="utf-8")
    assert cevir.main(["--dil", "ar", "--kaynak", str(kaynak), "--cikti", str(cikti), "--model", "m"]) == 0
    k = jsonl_oku(cikti)
    assert k[0]["soru"] == "نص جديد 10" and k[0]["ceviri_ilk"] == "لدى علي 10 تفاحة." and k[0]["ceviri_duzeltme"] == "x"
    assert k[1]["soru"] == "لدى علي 11 تفاحات." and k[2]["ceviri_onay"] == "doğru" and "ceviri_ilk" not in k[2]
    # çeviri bitmişse yeniden çalıştırma model çağırmaz, eşleşmeyen değişiklik açıkça hata verir
    n = len(sahte_ollama.cagrilar)
    (tmp_path / "ana_set_ar_duzeltme.json").write_text(json.dumps({"q1": {"degistir": [["yok", "x"]]}}), encoding="utf-8")
    with pytest.raises(SystemExit):
        cevir.main(["--dil", "ar", "--kaynak", str(kaynak), "--cikti", str(cikti), "--model", "m"])
    assert len(sahte_ollama.cagrilar) == n


def test_partlar_cince_calisir(sahte_ollama, tmp_path):
    satirlar = [{"id": f"{t}{z}_{i}", "tur": t, "zorluk": z, "zorluk_etiket": {1: "Kolay", 3: "Zor"}[z],
                 "soru": f"题目 {t} {z} {i}", "dil": "zh", "dogru_cevap": 5, "yazim": "standart"}
                for t in ("sozel", "denklem") for z in (1, 3) for i in range(3)]
    veri = tmp_path / "zh.jsonl"
    veri.write_text("\n".join(json.dumps(s, ensure_ascii=False) for s in satirlar), encoding="utf-8")
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 5\n```" if "Python" in p else "答案 \\boxed{５}")
    cikti = tmp_path / "zh_sonuc"
    assert partlar.main(["hepsi", "--dil", "zh", "--model", "qwen3.5:4b", "--veri", str(veri), "--cikti", str(cikti)]) == 48
    istemler = [c["messages"][-1]["content"] for c in sahte_ollama.cagrilar]
    assert all("题目：" in m and "Soru:" not in m and "Question:" not in m for m in istemler)
    kayit = [k for d in cikti.glob("*.jsonl") for k in jsonl_oku(d)]
    assert {k["yontem"] for k in kayit} == {"zero_shot", "cot", "pal", "pal_dogrulama"}
    assert all(k["dogru_mu"] for k in kayit)  # tam genişlikli "５" de doğru okunur


def test_partlar_eksik_set_ceviri_komutunu_soyler(tmp_path, capsys):
    with pytest.raises(SystemExit) as e:
        partlar.main(["hepsi", "--dil", "ar", "--veri", str(tmp_path / "yok.jsonl"), "--cikti", str(tmp_path / "x")])
    assert "python -m data.cevir --dil ar" in str(e.value)


def test_tum_diller_ozeti(tmp_path):
    def yaz(klasor, dogrular):
        klasor.mkdir()
        satirlar = [{"id": f"s{i}", "model": "m", "yontem": "cot", "tur": "sozel", "zorluk": 1,
                     "dogru_mu": d, "tahmin": 1, "dogru_cevap": 1, "ham_cikti": "x"} for i, d in enumerate(dogrular)]
        (klasor / "k.jsonl").write_text("\n".join(json.dumps(s) for s in satirlar), encoding="utf-8")
    yaz(tmp_path / "tr", [True, False, True, False])
    yaz(tmp_path / "ar", [True, True, False])  # 4. soru yok → ortak 3 soru
    t = dil_karsilastir.tum_diller({"tr": tmp_path / "tr", "en": tmp_path / "yok", "ar": tmp_path / "ar"})
    r = t.iloc[0]
    assert r["n"] == 3 and r["tr"] == pytest.approx(66.7) and r["ar"] == pytest.approx(66.7) and "en" not in t
    dil_karsilastir.tum_grafik(t, tmp_path / "g.png")
    assert (tmp_path / "g.png").exists()
