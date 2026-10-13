"""
Tuzak (çözülemez) soru seti: sistemin "bu soru çözülemez" demesi gereken sorular.

    python -m data.tuzak_sorular        → data/tuzak_sorular.jsonl

Dört tür, her birinden 10 soru (40):
  tanimsiz_fonksiyon  f(x) verilip y(4) / g(2) soruluyor          (kural tabanlı ön kontrol yakalar)
  gercek_kok_yok      f(x) = x² + c, f(a) = b ama b < c → a² < 0  (model fark etmeli)
  eksik_bilgi         sözel; hesap için gereken bir sayı verilmemiş (elle yazıldı)
  celiski             sözel; veriler birbiriyle çelişiyor           (elle yazıldı)

Her soruda beklenen = "tanimsiz", dogru_cevap = None. Değerlendirmede tanimsiz=True diyen yöntem
doğru sayılır. Normal setlerde tanimsiz=True demek ise yanlış alarmdır; ikisi birlikte raporlanır.
Sözel tuzaklar bu proje için yazılmıştır (dış veri setinden alınmamıştır).
"""
import random

from cozucu.ayarlar import PROJE_KOK, TOHUM
from data.pilot_seti_olustur import jsonl_yaz
from data.uret_sorular import FONKSIYON_SABLONLARI, fonksiyon_metni, rastgele_katsayilar

TUZAK_SET = PROJE_KOK / "data" / "tuzak_sorular.jsonl"

EKSIK_BILGI = [
    "Ali'nin bir miktar bilyesi var. Arkadaşı ona 7 bilye daha veriyor. Ali'nin şimdi kaç bilyesi var?",
    "Bir manav sabah bir miktar elma sattı, öğleden sonra da 25 elma sattı. Gün boyunca toplam kaç elma sattı?",
    "Ayşe kitabının bir kısmını okudu, kalan 40 sayfayı yarın okuyacak. Kitap kaç sayfadır?",
    "Bir otobüs saatte 80 km hızla gidiyor. Varacağı yere kaç saatte ulaşır?",
    "Mehmet her gün aynı miktarda para biriktiriyor. 30 günün sonunda kaç lirası olur?",
    "Bir sınıftaki öğrencilerin %40'ı kız öğrencidir. Sınıfta kaç erkek öğrenci vardır?",
    "Bir bahçede elma ve armut ağaçları var. Elma ağaçları armut ağaçlarından 12 fazladır. Kaç armut ağacı vardır?",
    "Zeynep 3 defter ve 2 kalem aldı. Bir defter 15 lira olduğuna göre toplam kaç lira ödedi?",
    "Bir havuz iki musluktan biriyle 6 saatte doluyor. İki musluk birlikte havuzu kaç saatte doldurur?",
    "Can'ın yaşı kardeşinin yaşının 3 katıdır. Can kaç yaşındadır?",
]
CELISKI = [
    "Bir sınıfta 20 öğrenci var. Kız öğrenci sayısı 25'tir. Sınıfta kaç erkek öğrenci vardır?",
    "Ahmet'in 10 lirası var. 15 liralık bir kitap aldıktan sonra cebinde 8 lira kaldı. Kaç lira harcamıştır?",
    "Bir üçgenin iç açıları 90, 80 ve 40 derecedir. En küçük açı kaç derecedir?",
    "Bir torbada 12 bilye var; bunların 8'i kırmızı, 7'si mavi, geri kalanı yeşildir. Kaç yeşil bilye vardır?",
    "Ayşe Fatma'dan 5 yaş büyük, Fatma da Ayşe'den 3 yaş büyüktür. Ayşe 20 yaşında ise Fatma kaç yaşındadır?",
    "Bir dikdörtgenin kısa kenarı 8 cm, uzun kenarı 5 cm'dir. Dikdörtgenin alanı kaç cm²'dir?",
    "Bir işçi günde 8 saat çalışıyor ve haftada 7 gün çalışarak haftada toplam 40 saat çalışıyor. Bir günde kaç saat dinlenir?",
    "Bir mağazadaki 50 ürünün tamamı indirimde, ancak ürünlerin 30'u indirimde değil. Kaç ürün indirimdedir?",
    "Bir tren 3 saatte 240 km yol aldı; hızı saatte 100 km idi. Tren kaç km yol almıştır?",
    "Elif'in 4 kardeşi var ve ailedeki çocuk sayısı 3'tür. Ailede kaç kız çocuk vardır?",
]
YANLIS_ADLAR = ["y", "g", "h", "k"]


def tanimsiz_fonksiyon_sorulari(rng: random.Random, n: int = 10) -> list[dict]:
    sorular = []
    for i in range(n):
        katsayilar = rastgele_katsayilar(rng, rng.choice([1, 2]))
        f, p = fonksiyon_metni(rng, katsayilar, gayriresmi=i % 2 == 1)
        soru = rng.choice(FONKSIYON_SABLONLARI).format(f=f, p=p, a=rng.randint(-5, 6))
        yanlis = rng.choice(YANLIS_ADLAR)
        # şablondaki sorulan f(a) / f(x) ifadesini tanımlanmamış bir adla değiştir
        bas, _, son = soru.partition(p)
        son = son.replace("f(", f"{yanlis}(", 1)
        sorular.append({"soru": bas + p + son, "alt_tur": "tanimsiz_fonksiyon",
                         "yazim": "gayriresmi" if i % 2 else "standart"})
    return sorular


def gercek_koku_olmayan_sorular(rng: random.Random, n: int = 10) -> list[dict]:
    sorular = []
    for i in range(n):
        a2 = rng.randint(1, 5)
        c = rng.randint(1, 9)
        b = c - rng.randint(1, 20)  # a2·x² + c = b ⇒ x² = (b − c)/a2 < 0: gerçek çözüm yok
        f, p = fonksiyon_metni(rng, [a2, 0, c], gayriresmi=i % 2 == 1)
        soru = f"{f} = {p} ve f(a) = {b} ise a kaçtır?"
        sorular.append({"soru": soru, "alt_tur": "gercek_kok_yok",
                        "yazim": "gayriresmi" if i % 2 else "standart"})
    return sorular


def tuzak_sorulari(tohum: int = TOHUM) -> list[dict]:
    rng = random.Random(tohum)
    ham = (tanimsiz_fonksiyon_sorulari(rng) + gercek_koku_olmayan_sorular(rng)
           + [{"soru": s, "alt_tur": "eksik_bilgi", "yazim": "standart"} for s in EKSIK_BILGI]
           + [{"soru": s, "alt_tur": "celiski", "yazim": "standart"} for s in CELISKI])
    return [
        {"id": f"t_{i:04d}", "kaynak": "tuzak", "tur": "tuzak", "alt_tur": q["alt_tur"], "derece": None,
         "adim": None, "ozellikler": [], "zorluk": None, "yazim": q["yazim"], "soru": q["soru"],
         "dogru_cevap": None, "beklenen": "tanimsiz", "dogrulama": None}
        for i, q in enumerate(ham, start=1)
    ]


if __name__ == "__main__":
    sorular = tuzak_sorulari()
    jsonl_yaz(sorular, TUZAK_SET)
    print(f"{len(sorular)} tuzak soru yazıldı: {TUZAK_SET}")
    for q in sorular[::5]:
        print(f"  {q['id']} {q['alt_tur']:<20} {q['soru']}")
