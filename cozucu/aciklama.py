"""
Çözüm açıklaması: model soruyu çözdükten sonra çözümün nasıl yapıldığını kullanıcıya göstermek için.

Üç katman:
  1. adimlara_bol   — modelin adım adım çözümünü numaralı adımlara ayırır (ek model çağrısı yok).
  2. ara_degerler   — PAL kodunun sandbox'ta gerçekten hesapladığı değişkenler (kod_calistir döndürür);
                      bunlar modelin anlatımı değil, bilgisayarın hesabıdır.
  3. aciklama_uret  — isteğe bağlı ek model çağrısı: çözümü bir öğrenciye anlatır gibi sade dille açıklar.
                      Model yanlış bir çözümü de ikna edici anlatabilir; arayüz bu yüzden güven
                      etiketini açıklamanın yanında gösterir.
"""
import re

from cozucu.cevap import dusunceyi_sil
from cozucu.model_client import uret

ADIM_BASI = re.compile(
    r"^\s*(?:\*\*|#+\s*)?(?:Adım\s*\d+|\d+\s*[.)]\s|\d+\.\s*Adım)", re.IGNORECASE)

ACIKLAMA_PROMPTU = """Aşağıda bir matematik sorusu ve bir çözüm var. Bu çözümü, konuyu yeni öğrenen bir
öğrenciye anlatır gibi kısa ve sade bir Türkçeyle açıkla:
- Önce sorunun ne istediğini bir cümleyle söyle.
- Sonra çözümün her adımında ne yapıldığını ve neden yapıldığını anlat.
- Sonucun neden mantıklı olduğunu bir cümleyle kontrol et.
Çözümde bir hata görürsen bunu açıkça belirt. En fazla 8 cümle yaz.

Soru: {soru}

Çözüm:
{cozum}

Bulunan cevap: {cevap}"""


def adimlara_bol(metin: str | None) -> list[str]:
    """
    Çözüm metnini adımlara ayırır. "Adım 1", "1." ya da "**Adım 2:**" ile başlayan satırlar yeni
    adım başlatır; böyle işaret yoksa boş satırlarla ayrılmış paragraflar adım sayılır.
    \\boxed{} içeren son satır ayrı bir "sonuç" adımı olarak kalır.
    """
    metin = dusunceyi_sil(metin or "").strip()
    if not metin:
        return []
    satirlar = metin.splitlines()
    if any(ADIM_BASI.match(s) for s in satirlar):
        adimlar, guncel = [], []
        for s in satirlar:
            if ADIM_BASI.match(s) and guncel:
                adimlar.append("\n".join(guncel).strip())
                guncel = []
            guncel.append(s)
        adimlar.append("\n".join(guncel).strip())
    else:
        adimlar = [p.strip() for p in re.split(r"\n\s*\n", metin)]
    return [a for a in adimlar if a]


def cozum_metni(sonuc: dict) -> str:
    """Açıklama için çözümün okunabilir hâli: CoT metni, yoksa PAL kodu ve ara değerleri."""
    parcalar = []
    if sonuc.get("cot_cikti") or (sonuc.get("ham_cikti") and not sonuc.get("kod")):
        parcalar.append(dusunceyi_sil(sonuc.get("cot_cikti") or sonuc.get("ham_cikti")))
    if sonuc.get("kod"):
        parcalar.append("Python kodu:\n" + sonuc["kod"])
        if sonuc.get("ara_degerler"):
            parcalar.append("Kodun hesapladığı ara değerler: " +
                            ", ".join(f"{ad} = {deger}" for ad, deger in sonuc["ara_degerler"]))
    return "\n\n".join(parcalar).strip()


def aciklama_uret(model: str, soru: str, sonuc: dict) -> dict:
    """Ek model çağrısı. Dönüş: {"metin", "sure_sn", "token", "hata"}."""
    if sonuc.get("tanimsiz"):
        cevap = "Soru çözülemez (tanımsız)"
    else:
        cevap = "bulunamadı" if sonuc.get("tahmin") is None else f"{sonuc['tahmin']:g}"
    prompt = (ACIKLAMA_PROMPTU.replace("{soru}", soru.strip())
              .replace("{cozum}", cozum_metni(sonuc) or "(çözüm metni yok)")
              .replace("{cevap}", cevap))
    yanit = uret(model.split("|")[0], prompt)
    return {"metin": dusunceyi_sil(yanit["metin"]).strip(), "sure_sn": yanit["sure_sn"],
            "token": yanit["token"], "hata": yanit["hata"]}
