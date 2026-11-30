"""
Dil deneyi için ana setin Arapça ve Çince sürümlerini yerel bir modelle çevirir.

    python -m data.cevir --dil ar                     # data/ana_set_en.jsonl → data/ana_set_ar.jsonl
    python -m data.cevir --dil zh --model qwen3.5:9b
    python -m data.cevir --dil ar --n 20              # deneme: ilk 20 soru

Kaynak İngilizce settir (GSM8K, MATH ve DeepMind sorularının asıl dili). Çeviriler sıcaklık 0 ile yapılır ve
her biri otomatik denetlenir:
  - İngilizce metindeki her sayı çeviride de bulunmalı (Arapça/Çince rakamlar ASCII'ye çevrilerek bakılır),
  - LaTeX komutları (frac, sqrt, pi ...) aynı olmalı; formülün $ içine alınıp alınmaması önemsizdir,
  - metin hedef dilin yazısını içermeli (Arapça harf / Çince karakter).
Denetimden geçmeyen çeviri bir kez daha (daha katı bir talimatla) denenir; yine geçmezse kayda
`ceviri_kontrol: false` yazılır ve data/ana_set_<dil>_kontrol.csv dosyasında listelenir.
Kesinti sorun değildir: çevrilenler data/ana_set_<dil>.parca.jsonl dosyasına anında yazılır, aynı komut
kaldığı yerden devam eder; hepsi bitince sıralı son dosya yazılır.
Elle denetimde bulunan hatalar data/ana_set_<dil>_duzeltme.json dosyasında tutulur ve son dosya her yazıldığında
uygulanır (modelin ilk çevirisi "ceviri_ilk" alanında kalır). Çeviri bitmişse aynı komut model çağırmadan yalnızca
son dosyayı düzeltmelerle yeniden yazar.
Çeviriler insan tarafından denetlenmemiştir; raporda sınırlılık olarak belirtilmelidir.
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

from tqdm import tqdm

from cozucu.ayarlar import ANA_SET_EN, ana_set_yolu
from cozucu.cevap import rakamlari_duzelt
from cozucu.model_client import uret
from cozucu.veri import jsonl_oku

DIL_ADI = {"ar": "Arabic", "zh": "Simplified Chinese"}
YAZI = {"ar": re.compile(r"[؀-ۿ]"), "zh": re.compile(r"[一-鿿]")}
SAYI = re.compile(r"\d+(?:\.\d+)?")
LATEX = re.compile(r"\\(?:[dt]?frac|sqrt|sum|prod|int|log|ln|sin|cos|tan|cdot|times|div|pi|le|ge|neq|binom|lfloor|rfloor|lceil|rceil)(?![a-zA-Z])")

TALIMAT = """Translate the following math problem from English into {dil}.
Rules:
- Keep every number, variable name, mathematical expression and LaTeX code ($...$, \\frac{{..}}{{..}}, etc.) exactly as it is.
- Write numbers with Western digits (0-9).
- Do not solve the problem and do not add any explanation or notes.
- Output only the translated problem.

Problem:
{soru}"""

KATI_EK = """

Important: your previous translation changed or dropped some numbers or formulas. Copy every number and every
formula from the English text unchanged, and translate only the words."""


def temizle(metin: str) -> str:
    """Modelin eklediği kod çiti, 'Translation:' gibi önekleri ve düşünme bloğunu atar."""
    metin = re.sub(r"<think>.*?</think>", "", metin or "", flags=re.S).strip()
    metin = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", metin).strip()
    metin = re.sub(r"^(translation|traducción|الترجمة|翻译|译文)\s*[:：]\s*", "", metin, flags=re.I).strip()
    return metin


def denetle(kaynak: str, ceviri: str, dil: str) -> list[str]:
    """Bulunan sorunların listesi (boşsa çeviri geçerlidir)."""
    sorunlar = []
    if not ceviri:
        return ["boş çeviri"]
    hedef = rakamlari_duzelt(ceviri).replace(",", "")
    eksik = [s for s in SAYI.findall(kaynak.replace(",", "")) if s not in SAYI.findall(hedef)]
    if eksik:
        sorunlar.append("eksik sayı: " + " ".join(sorted(set(eksik))[:6]))
    # Formülün $...$ içine alınması ya da √ → \sqrt yazılması zararsızdır; kaynaktaki bir LaTeX komutunun düşmesi değil
    dusen = set(LATEX.findall(kaynak)) - set(LATEX.findall(ceviri))
    if dusen:
        sorunlar.append("formül değişti: " + " ".join(sorted(dusen)))
    if not YAZI[dil].search(ceviri):
        sorunlar.append("hedef dilde değil")
    return sorunlar


def cevir_bir(soru: str, dil: str, model: str) -> tuple[str, list[str], bool]:
    """(çeviri, sorunlar, yeniden denendi mi)."""
    istem = TALIMAT.format(dil=DIL_ADI[dil], soru=soru)
    y = uret(model, istem, sicaklik=0.0, dusunme=False)
    ceviri = temizle(y["metin"])
    sorunlar = [f"model hatası: {y['hata']}"] if y["hata"] else denetle(soru, ceviri, dil)
    if not sorunlar:
        return ceviri, [], False
    y2 = uret(model, istem + KATI_EK, sicaklik=0.0, dusunme=False)
    ceviri2 = temizle(y2["metin"])
    sorunlar2 = [f"model hatası: {y2['hata']}"] if y2["hata"] else denetle(soru, ceviri2, dil)
    if len(sorunlar2) <= len(sorunlar) and ceviri2:
        return ceviri2, sorunlar2, True
    return ceviri, sorunlar, True


def duzeltmeleri_uygula(kayitlar: list[dict], yol: Path) -> list[dict]:
    """
    Elle denetimde bulunan çeviri hatalarının düzeltmeleri (data/ana_set_<dil>_duzeltme.json):
    {id: {"neden": ..., "soru": tam metin}} ya da {id: {"neden": ..., "degistir": [[eski, yeni], ...]}}.
    Modelin ilk çevirisi "ceviri_ilk" alanında saklanır. Eşleşmeyen bir değişiklik hata verir.
    """
    if not yol.exists():
        return kayitlar
    duzeltmeler = json.loads(yol.read_text(encoding="utf-8"))
    sonuc = []
    for k in kayitlar:
        d = duzeltmeler.get(k["id"])
        if d and "soru" not in d and "degistir" not in d:  # okunup doğru bulunan (yanlış alarm)
            k = {**k, "ceviri_kontrol": True, "ceviri_onay": d.get("neden", "elle onaylandı")}
        elif d:
            yeni = d.get("soru", k["soru"])
            for eski, yerine in d.get("degistir", []):
                if eski not in yeni:
                    sys.exit(f"{yol.name}: {k['id']} içinde '{eski}' bulunamadı")
                yeni = yeni.replace(eski, yerine)
            k = {**k, "soru": yeni, "ceviri_ilk": k["soru"], "ceviri_duzeltme": d.get("neden", "elle"),
                 "ceviri_kontrol": True, "ceviri_sorun": None}
        sonuc.append(k)
    eksik = set(duzeltmeler) - {k["id"] for k in kayitlar}
    if eksik and len(kayitlar) > len(duzeltmeler):
        print(f"Uyarı: düzeltme dosyasında sette olmayan id'ler: {sorted(eksik)[:5]}")
    return sonuc


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Ana setin Arapça / Çince sürümünü yerel modelle çevirir.")
    ap.add_argument("--dil", choices=sorted(DIL_ADI), required=True)
    ap.add_argument("--model", default="gemma4:e4b", help="çeviri modeli (Ollama adı)")
    ap.add_argument("--kaynak", type=Path, default=ANA_SET_EN)
    ap.add_argument("--cikti", type=Path, default=None, help="varsayılan: data/ana_set_<dil>.jsonl")
    ap.add_argument("--n", type=int, default=None, help="yalnızca ilk N soru (deneme)")
    a = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):  # Windows konsolu cp1254 olabilir; Arapça/Çince/oklar çökertmesin
        sys.stdout.reconfigure(errors="replace")
    cikti = a.cikti or ana_set_yolu(a.dil)
    parca = cikti.with_suffix(".parca.jsonl")
    if not a.kaynak.exists():
        sys.exit(f"Kaynak set yok: {a.kaynak}. Önce: python -m data.ana_set_olustur --dil en")
    kaynak = jsonl_oku(a.kaynak)
    if a.n:
        kaynak = kaynak[:a.n]
    yapilan = {k["id"]: k for k in jsonl_oku(parca)} if parca.exists() else {}
    kalan = [q for q in kaynak if q["id"] not in yapilan]
    print(f"{a.dil}: {len(kaynak)} soru, {len(yapilan)} çevrilmiş, {len(kalan)} kalan · model {a.model}")
    with open(parca, "a", encoding="utf-8", newline="\n") as f:
        for q in tqdm(kalan, desc=f"çeviri → {a.dil}", unit="soru"):
            ceviri, sorunlar, tekrar = cevir_bir(q["soru"], a.dil, a.model)
            if any(s.startswith("model hatası") for s in sorunlar) and not ceviri:
                print(f"\n{q['id']}: {sorunlar[0]} — atlandı, aynı komutla yeniden denenir.")
                continue
            kayit = {**q, "soru": ceviri, "dil": a.dil, "kaynak_metin_en": q["soru"], "ceviri_model": a.model,
                     "ceviri_kontrol": not sorunlar, "ceviri_sorun": "; ".join(sorunlar) or None,
                     "ceviri_tekrar": tekrar}
            f.write(json.dumps(kayit, ensure_ascii=False) + "\n")
            f.flush()
            yapilan[q["id"]] = kayit
    if len(yapilan) < len(kaynak):
        print(f"{len(kaynak) - len(yapilan)} soru çevrilemedi; aynı komutu tekrar çalıştırın.")
        return 1
    sirali = duzeltmeleri_uygula([yapilan[q["id"]] for q in kaynak], cikti.with_name(f"{cikti.stem}_duzeltme.json"))
    with open(cikti, "w", encoding="utf-8", newline="\n") as f:
        for k in sirali:
            f.write(json.dumps(k, ensure_ascii=False) + "\n")
    sorunlu = [k for k in sirali if not k["ceviri_kontrol"]]
    rapor = cikti.with_name(f"{cikti.stem}_kontrol.csv")
    with open(rapor, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "sorun", "ingilizce", "ceviri"])
        for k in sorunlu:
            w.writerow([k["id"], k["ceviri_sorun"], k["kaynak_metin_en"], k["soru"]])
    duzeltilen = sum("ceviri_duzeltme" in k for k in sirali)
    onaylanan = sum("ceviri_onay" in k for k in sirali)
    print(f"Yazıldı: {cikti} ({len(sirali)} soru) · elle düzeltilen: {duzeltilen} · elle onaylanan: {onaylanan}"
          f" · denetimden geçmeyen: {len(sorunlu)} → {rapor}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
