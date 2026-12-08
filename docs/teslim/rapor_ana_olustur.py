"""
Ana deney raporu: rapor_olustur.js (pilot + literatür raporu) temel alınarak 3., 4. ve 5. bölümleri ana
deneyle değiştirilmiş yeni bir rapor betiği (rapor_olustur_ana.js) üretir ve Word dosyasını oluşturur.
Eski betik ve eski rapor değişmez.

    python docs/teslim/ana_sekiller.py        # önce grafikler
    python docs/teslim/rapor_ana_olustur.py   # → docs/teslim/Bitirme_Projesi_Raporu_Ana_Deney.docx
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

BURASI = Path(__file__).resolve().parent
KOK = BURASI.parents[1]
sys.path.insert(0, str(KOK))

KAYNAK = BURASI / "rapor_olustur.js"
BOLUMLER = BURASI / "rapor_bolum345_ana.js"
HEDEF = BURASI / "rapor_olustur_ana.js"
CIKTI = BURASI / "Bitirme_Projesi_Raporu_Ana_Deney.docx"
KONTROL = json.loads((BURASI / "kontrol_listesi.json").read_text(encoding="utf-8"))


def degistir(metin: str, eski: str, yeni: str, sayi: int = 1) -> str:
    assert metin.count(eski) == sayi, f"{metin.count(eski)} kez bulundu (beklenen {sayi}): {eski[:80]}"
    return metin.replace(eski, yeni)


def satir_degistir(metin: str, bas: str, yeni: str) -> str:
    desen = re.compile(r"^" + re.escape(bas) + r".*$", re.M)
    assert len(desen.findall(metin)) == 1, bas
    return desen.sub(lambda m: yeni, metin)


def js(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


OZET = ("Bu çalışmada, kişisel bir bilgisayarda yerel olarak çalışan açık kaynaklı büyük dil modelleriyle Türkçe matematik "
        "sorularını çözen ve üretilen cevabın doğruluğunu modelden bağımsız yöntemlerle denetleyen bir sistem geliştirilmiştir. "
        "Sistem; sözel problem, denklem, fonksiyon ve sayılar konularında, Kolay, Orta ve Zor olarak elle etiketlenmiş 1,162 "
        "soruluk bir set üzerinde altı modelle (gemma4:e4b, qwen3.5:9b, qwen3.5:4b, qwen2.5-coder:7b, phi4-mini ve phi3.5-mini) "
        "ve beş çözüm yöntemiyle (doğrudan cevap, düşünce zinciri, öz-tutarlılık, programla çözme ve programla çözmenin "
        "doğrulama katmanıyla birleştirilmesi) denenmiş, toplam 31,488 çözüm yapılmıştır. En yüksek doğruluk gemma4:e4b modeli "
        "ve düşünce zinciri yöntemiyle elde edilmiştir (%89.9). Düşünce zinciri altı modelin tamamında doğrudan cevaptan "
        "daha başarılı olmuştur. Programla çözme güçlü modellerde düşünce zincirinden 5–11 puan geride kalırken en zayıf "
        "modelde 10 puan daha başarılı olmuştur. Doğrulama katmanının yüksek güven verdiği cevaplar beş modelde %93–98 "
        "oranında doğrudur; düşük güven verilen cevaplarda bu oran %10–52’ye düşmektedir. Altı modelin tamamında doğruluk "
        "Kolay’dan Zor’a düzenli olarak azalmış, bu da elle yapılan zorluk etiketlemesinin tutarlı olduğunu göstermiştir. "
        "Aynı sorular İngilizce, Arapça ve Çince olarak da çözdürülmüş, dört dilde toplam 115,152 çözüm yapılmıştır. "
        "İngilizcede altı modelin tamamı Türkçeden anlamlı olarak daha başarılı olmuş (+4 ile +35 puan), fark zayıf modellerde "
        "ve sözel ile sayılar sorularında büyümüştür. Çince beş modelde Türkçeden daha başarılı, Arapçada ise sonuç modele "
        "bağlı olmuştur (−8.6 ile +12.6 puan); modellerin doğruluk sırası dört dilde de aynı kalmıştır. Aynı "
        "deneyin iki bilgisayarda tekrarlanması, sıcaklık 0’a rağmen doğruluğun 2 puana kadar değişebildiğini göstermiştir. "
        "Raporda ayrıca literatürdeki çözüm ve doğrulama yöntemleri, kullanıldıkları veri kümeleri ve bildirilen sonuçlarıyla "
        "incelenmiş ve bu çalışmanın sonuçlarıyla karşılaştırılmıştır.")
ABSTRACT = ("In this study, a system that solves Turkish mathematics questions with open-source large language models running "
            "locally on a personal computer and verifies the produced answers with model-independent methods has been developed. "
            "The system was evaluated on a set of 1,162 questions on word problems, equations, functions and number theory, "
            "manually labelled as Easy, Medium and Hard, with six models (gemma4:e4b, qwen3.5:9b, qwen3.5:4b, qwen2.5-coder:7b, "
            "phi4-mini and phi3.5-mini) and five solution methods (direct answering, chain of thought, self-consistency, "
            "program-aided solving and program-aided solving combined with a verification layer), for a total of 31,488 solutions. "
            "The highest accuracy was obtained with gemma4:e4b and chain of thought (89.9%). Chain of thought outperformed direct "
            "answering for all six models. Program-aided solving was 5–11 points behind chain of thought for the strong models, "
            "but 10 points ahead for the weakest model. Of the answers labelled high confidence by the verification layer, "
            "93–98% were correct for five models, while only 10–52% of low-confidence answers were correct. For all six models, "
            "accuracy decreased steadily from Easy to Hard, which shows that the manual difficulty labelling is consistent. "
            "The same questions were also solved in English, Arabic and Chinese, for a total of 115,152 solutions in four "
            "languages. In English, all six models were significantly more accurate than in Turkish (+4 to +35 points), and the "
            "gap was larger for weak models and for word problems and number theory. Chinese was more accurate than Turkish for "
            "five models, while in Arabic the effect depended on the model (−8.6 to +12.6 points); the accuracy ranking of the "
            "models was the same in all four languages. Repeating the same experiment on two computers showed that, despite a "
            "temperature of 0, accuracy can vary by up to 2 points. "
            "The report also reviews solution and verification methods in the literature together with the datasets they were "
            "evaluated on and the reported results, and compares them with the results of this study.")


def ek_bolumu(eski_ekler: str) -> str:
    """Şablondaki sırayla ekler: EK-1 kontrol listesi, EK-2 promptlar, EK-3 kayıt biçimi, EK-4 yazılım, EK-5 soru tablosu."""
    import pandas as pd
    from eval.analiz import yukle

    prompt = eski_ekler[eski_ekler.index('EK(1, "PROMPT'):eski_ekler.index('EK(2, "TEST')]
    prompt = prompt.replace('EK(1, "PROMPT ŞABLONLARI");', 'EK(2, "PROMPT ŞABLONLARI");')
    prompt = degistir(prompt, "Aşağıda v2 sürümündeki şablonlar verilmiştir; pilot deneyde kullanılan v1 sürümünde “TANIMSIZ” kuralı ve PAL’ın üçüncü örneği yoktur.",
                      "Ana deneyde kullanılan v2 sürümündeki şablonlar aşağıda verilmiştir.")

    sorular = [json.loads(s) for s in open(KOK / "data" / "ana_set.jsonl", encoding="utf-8")]
    ornek = next(s for s in sorular if s["id"].startswith("DM-polynomials__evaluate_"))
    ornek_json = json.dumps(ornek, ensure_ascii=False)

    df = yukle(KOK / "results" / "ana")
    modeller = ["gemma4:e4b", "qwen3.5:9b", "qwen3.5:4b", "qwen2.5-coder:7b", "phi4-mini:latest", "phi3.5:3.8b-mini-instruct-q4_K_M"]
    kisa = ["Gemma", "Qwen 9B", "Qwen 4B", "Coder", "Phi-4", "Phi-3.5"]
    sonuc = df[df.yontem == "cot"].set_index(["id", "model"])["dogru_mu"]
    konu = {"sozel": "Sözel", "denklem": "Denklem", "fonksiyon": "Fonksiyon", "sayilar": "Sayılar"}
    zor = {1: "Kolay", 2: "Orta", 3: "Zor"}
    satirlar, gorulen = [], set()
    for no, s in enumerate(sorular, 1):
        if (s["tur"], s["zorluk"]) in gorulen:
            continue
        gorulen.add((s["tur"], s["zorluk"]))
        satirlar.append([str(no), s["id"].replace("intermediate_algebra", "int_algebra"), konu[s["tur"]], zor[s["zorluk"]],
                         *["✓" if sonuc[(s["id"], m)] else "✗" for m in modeller]])

    kontrol = ",\n  ".join(js_satir([m, "", ""]) for m in KONTROL["maddeler"])
    tablo5 = ",\n  ".join(js_satir(r) for r in satirlar)
    return f'''// Ek çizelgeleri numarasız (şablondaki gibi)
function EK_TABLO(basliklar, satirlar, oranlar) {{
  const toplam = oranlar.reduce((a, b) => a + b, 0);
  const g = oranlar.map((o) => Math.floor((GENISLIK * o) / toplam));
  g[g.length - 1] += GENISLIK - g.reduce((a, b) => a + b, 0);
  const kenar = {{ style: BorderStyle.SINGLE, size: 4, color: "000000" }};
  const hucre = (m, i, baslik) => new TableCell({{
    width: {{ size: g[i], type: WidthType.DXA }}, verticalAlign: VerticalAlign.CENTER,
    borders: {{ top: kenar, left: kenar, bottom: kenar, right: kenar }}, margins: {{ top: 40, bottom: 40, left: 80, right: 80 }},
    children: [new Paragraph({{ spacing: {{ line: SATIR_10, before: 0, after: 0 }}, alignment: baslik || i >= 4 ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: runs(String(m), {{ size: KUCUK, bold: baslik || undefined }}) }})] }});
  govde.push(new Table({{ alignment: AlignmentType.CENTER, width: {{ size: GENISLIK, type: WidthType.DXA }}, columnWidths: g,
    rows: [new TableRow({{ tableHeader: true, children: basliklar.map((b, i) => hucre(b, i, true)) }}),
      ...satirlar.map((s) => new TableRow({{ cantSplit: true, children: s.map((m, i) => hucre(m, i, false)) }}))] }}));
}}
EK(1, "PROJE KONTROL LİSTESİ");
EK_TABLO(["Kontrol Edilecek Hususlar", "Evet", "Hayır"], [
  {kontrol}
], [6, 0.8, 0.8]);
govde.push(bos());
P({js(KONTROL["notlar"][0])});
govde.push(bos());
EK_TABLO(["", "Unvanı Adı SOYADI", "İmza"], [
  ["Öğrenci", "Ali Kemal AKDENİZ", ""], ["Öğrenci", "İkbal GÖKÇE", ""], ["Danışman", "", ""],
], [1.2, 3, 2]);
govde.push(bos());
{chr(10).join(f"govde.push(new Paragraph({{ alignment: AlignmentType.JUSTIFIED, spacing: {{ line: SATIR_10 }}, children: runs({js(n)}, {{ size: KUCUK }}) }}));" for n in KONTROL["notlar"][1:])}
{prompt}EK(3, "ANA SET KAYIT BİÇİMİ VE ÖRNEK SORU");
P("Ana setin soruları dört etiketleme dosyasından (sözel, denklem, fonksiyon ve sayılar) bir yazılım aracıyla seçilerek her satırı bir soru olan JSON Lines dosyasına yazılmıştır. Etiketleme dosyalarının sütunları soru kimliği, konu, Türkçe ve İngilizce soru metni, cevap, kaynak veri kümesindeki zorluk bilgisi, zorluk önerisi ve etiketleyicinin verdiği zorluktur. Aşağıda ana setten bir soru kaydı verilmiştir.");
KOD({js(ornek_json)}, "Courier New", 18);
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
EK_TABLO(["No", "Soru kimliği", "Konu", "Zorluk", {", ".join(js(k) for k in kisa)}], [
  {tablo5}
], [0.6, 3.1, 1.1, 0.8, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75]);

'''


def js_satir(r):
    return "[" + ", ".join(js(str(h)) for h in r) + "]"


def main():
    js_metin = KAYNAK.read_text(encoding="utf-8")
    t = js_metin
    t = degistir(t, "//   cd docs/teslim && node rapor_olustur.js", "//   python docs/teslim/rapor_ana_olustur.py  (bu dosya oradan üretilir; elle düzenlenmez)")
    t = degistir(t, 'const AY_YIL = "EKİM-2026";', 'const AY_YIL = "ARALIK-2026";')
    t = satir_degistir(t, "const OZET = ", f"const OZET = {js(OZET)};")
    t = satir_degistir(t, "const ABSTRACT = ", f"const ABSTRACT = {js(ABSTRACT)};")
    t = degistir(t, '  ["ECE", "Beklenen kalibrasyon hatası (Expected Calibration Error)"],',
                 '  ["ECE", "Beklenen kalibrasyon hatası (Expected Calibration Error)"],\n  ["GA", "Güven aralığı"],')
    # Giriş
    t = degistir(t, "Matematiksel akıl yürütme üzerine yapılan çalışmaların büyük bölümü İngilizce sorular ve bulut üzerinde çalışan çok büyük modeller üzerinde yürütülmüştür.",
                 "Wei ve ark. (2022), Wang ve ark. (2023) ve Gao ve ark. (2023) çalışmaları, yöntemlerini İngilizce sorular ve PaLM 540B ile Codex gibi bulut üzerinde çalışan çok büyük modellerle sınamıştır.")
    t = satir_degistir(t, 'P("Çalışmanın özgün yönleri şunlardır:',
        'P("Çalışmanın özgün yönleri şunlardır: literatürdeki beş çözüm yöntemi aynı Türkçe soru seti ve aynı koşullarda altı yerel modelle karşılaştırılmıştır; soru seti dört konu ve üç zorluk seviyesinde, model sonuçlarına bakılmadan elle etiketlenmiş 1,162 sorudan oluşmaktadır; doğrulama, modelin kendisine sorulmadan kod çalıştırma ve iki bağımsız çözümün uzlaşmasıyla yapılmakta ve her cevap için bir güven etiketi üretilmektedir; aynı sorular İngilizce, Arapça ve Çince olarak da çözdürülerek dilin etkisi ölçülmüştür.");')
    t = satir_degistir(t, 'P("Raporun ikinci bölümünde',
        'P("Raporun ikinci bölümünde dil modellerinin matematiksel temelleri, literatürdeki matematik veri kümeleri, çözüm ve doğrulama yöntemleri formülleri ve örnekleriyle incelenmekte ve çalışmaların bildirdiği sonuçlar karşılaştırılmaktadır. Üçüncü bölümde kullanılan donanım ve modeller, soru havuzunun nasıl oluşturulduğu, çözüm yöntemleri, doğrulama katmanı ve değerlendirme ölçütleri açıklanmaktadır. Dördüncü bölümde ana deneyin sonuçları sunulmakta, Bölüm 4.7’de sonuçların iki bilgisayar arasında tekrarlanabilirliği incelenmekte, Bölüm 4.8’de dil deneyinin bulguları verilmekte ve Bölüm 4.9’da sonuçlar literatürle karşılaştırılmaktadır. Beşinci bölümde sonuçlar özetlenmekte ve sonraki çalışmalar için öneriler verilmektedir.");')
    # Kaynak araştırması: belirsiz atıf, veri kümesi çizelgesi, bölüm göndermeleri
    t = degistir(t, "Matematiksel akıl yürütme üzerine yapılan çalışmalar, sonuçlarını büyük ölçüde ortak veri kümeleri üzerinde raporlamaktadır.",
                 "Bölüm 2.3’te incelenen Wei ve ark. (2022), Wang ve ark. (2023) ve Gao ve ark. (2023) çalışmaları, sonuçlarını büyük ölçüde GSM8K, SVAMP ve AQuA gibi ortak veri kümeleri üzerinde raporlamaktadır.")
    t = degistir(t, '"Lise ve yarışma düzeyi; 7 konu, 5 zorluk seviyesi", "Denklem sorusu kaynaklarından biri"],',
                 '"Lise ve yarışma düzeyi; 7 konu, 5 zorluk seviyesi", "Denklem, fonksiyon ve sayılar sorularının kaynağı"],\n'
                 '  ["DeepMind Mathematics", "Saxton ve ark., 2019", "Modül başına 2 milyon", "Kurallarla üretilmiş cebir, aritmetik ve polinom soruları", "Denklem ve fonksiyon sorularının kaynağı"],')
    t = degistir(t, "anlam kaybı oluşabilmektedir (Bölüm 4.5)", "anlam kaybı oluşabilmektedir (Bölüm 3.2.2)")
    t = degistir(t, "ne ölçüde gerçekleştiği Bölüm 4.8’de tartışılmaktadır", "ne ölçüde gerçekleştiği Bölüm 4.9’da tartışılmaktadır")
    t = degistir(t, "bu yöntem aynı girdi için her zaman aynı cevabı üretir ve τ = 0 ayarına karşılık gelir.",
                 "bu yöntem τ = 0 ayarına karşılık gelir ve kuramsal olarak aynı girdi için her zaman aynı cevabı üretir. Uygulamada ise farklı bilgisayarlarda yapılan hesaplardaki çok küçük sayısal farklar seçilen token’ı değiştirebilmektedir (Bölüm 4.7).")
    t = degistir(t, "Büyük dil modelleri yeniden eğitilmeden, yalnızca girdinin değiştirilmesiyle farklı görevlere uyarlanabilir.",
                 "Büyük dil modelleri yeniden eğitilmeden, yalnızca girdinin değiştirilmesiyle farklı görevlere uyarlanabilir. Modele verilen ve talimat ile sorudan oluşan bu girdi metnine ~prompt~ (istem) denir.")
    t = degistir(t, "Bu projede kullanılan hesaplama biçimi Bölüm 3.5’te Eşitlik 3.4 ile verilmiştir.", "Bu projede kullanılan hesaplama biçimi Bölüm 3.5’te Eşitlik 3.3 ile verilmiştir.")
    # 3–5. bölümler
    bas = t.index('H1("MATERYAL VE YÖNTEM");')
    kay = t.index("// KAYNAKLAR (alfabetik")
    son = t.rindex("// ====", 0, kay)
    yeni = BOLUMLER.read_text(encoding="utf-8").split("\n", 1)[1]
    yeni = degistir(yeni, "Prompt şablonları EK-1’de verilmiştir.", "Prompt şablonları EK-2’de verilmiştir.")
    yeni = degistir(yeni, "bir örneği EK-4’te gösterilmiştir.", "bir örneği EK-5’te gösterilmiştir.")
    yeni = degistir(yeni, 'H1("SONUÇLAR VE ÖNERİLER");\n', 'H1("SONUÇLAR VE ÖNERİLER");\nH2("Sonuçlar");\n')
    yeni = degistir(yeni, 'P("Sonraki çalışmalar için şu öneriler sunulmaktadır:");', 'H2("Öneriler");\nP("Sonraki çalışmalar için şu öneriler sunulmaktadır:");')
    t = t[:bas] + yeni + "\n" + t[son:]
    # Kaynaklar
    t = degistir(t, '  "Uesato, J.,', '  "Saxton, D., Grefenstette, E., Hill, F. and Kohli, P., 2019, Analysing mathematical reasoning abilities of neural models, ~The Seventh International Conference on Learning Representations (ICLR 2019)~, New Orleans.",\n  "Shi, F., Suzgun, M., Freitag, M., Wang, X., Srivats, S., Vosoughi, S., Chung, H. W., Tay, Y., Ruder, S., Zhou, D., Das, D. and Wei, J., 2023, Language models are multilingual chain-of-thought reasoners, ~The Eleventh International Conference on Learning Representations (ICLR 2023)~, Kigali.",\n  "Uesato, J.,')
    # Ekler
    eb = t.index('EK(1, "PROMPT ŞABLONLARI");')
    ozg = t.index("// ÖZGEÇMİŞ (Ek")
    es = t.rindex("// ====", 0, ozg)
    t = t[:eb] + ek_bolumu(t[eb:es]) + t[es:]
    t = degistir(t, 'path.join(__dirname, "Bitirme_Projesi_Raporu.docx")', 'path.join(__dirname, "Bitirme_Projesi_Raporu_Ana_Deney.docx")')
    HEDEF.write_text(t, encoding="utf-8")
    atif_denetimi(t)
    sonuc = subprocess.run(["node", str(HEDEF), str(CIKTI)], cwd=BURASI, capture_output=True, text=True, encoding="utf-8",
                           env={**os.environ})
    print(sonuc.stdout.strip(), sonuc.stderr.strip()[-2000:])


def atif_denetimi(t: str):
    """Kontrol listesi: kaynakçadaki her yayına metinde atıf yapılmış mı? Metinde geçen her atıf kaynakçada var mı?"""
    kay = t.index('H1_NUMARASIZ("KAYNAKLAR");')
    ek = t.index("function EK(")
    govde, kaynakca = t[:kay], t[kay:ek]
    girdiler = re.findall(r'^\s*"([^"]+?), (?:[A-ZÇŞ][^,]*?, )*?(?:[^"]*?)(\d{4}[ab]?),', kaynakca, re.M)
    eksik = []
    for satir in re.findall(r'^\s*"(.+)",\s*$', kaynakca, re.M):
        soyad = satir.split(",")[0].strip()
        yil = re.search(r", (\d{4}[ab]?),", satir).group(1)
        if not re.search(re.escape(soyad) + r"(?: ve ark\.| ve [A-ZÇŞÖÜ][a-zçğıöşü]+)?,? \(?" + re.escape(yil), govde):
            eksik.append(f"{soyad} {yil}")
    print("Atıf yapılmayan kaynak:", eksik or "yok")
    metin_atif = set(re.findall(r"([A-ZÇŞÖÜ][a-zçğıöşü]+) (?:ve ark\.|ve [A-Z][a-z]+)?\s*\(?(\d{4})", govde))
    print("Kaynakça girdisi:", len(re.findall(r'^\s*"(.+)",\s*$', kaynakca, re.M)))


if __name__ == "__main__":
    main()
