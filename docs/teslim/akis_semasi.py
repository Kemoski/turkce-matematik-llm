"""
Proje raporu için sistem akış şeması (Şekil 3.1).

    python docs/teslim/akis_semasi.py   → docs/teslim/sekiller/akis_semasi.png
"""
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

plt.rcParams["font.family"] = "Times New Roman"
CIKTI = Path(__file__).parent / "sekiller" / "akis_semasi.png"

KUTULAR = {  # ad: (x, y, genişlik, yükseklik, metin)
    "soru": (3.5, 11.0, 3.0, 0.9, "Soru\n(test seti veya kullanıcı)"),
    "on": (3.5, 9.6, 3.0, 0.9, "Kural tabanlı ön kontrol"),
    "tanimsiz": (7.4, 9.6, 2.6, 0.9, "\"Çözülemez\"\n(model çağrılmaz)"),
    "cot": (1.2, 7.9, 3.0, 1.0, "Adım adım çözüm (CoT)\nOllama /api/chat"),
    "pal": (5.8, 7.9, 3.0, 1.0, "Kod yazdırma (PAL)\nOllama /api/chat"),
    "ayikla": (1.2, 6.3, 3.0, 0.9, "Cevap ayıklama\n(\\boxed{}, TANIMSIZ)"),
    "sandbox": (5.8, 6.3, 3.0, 0.9, "AST denetimi +\nayrı süreçte çalıştırma"),
    "dogrula": (3.0, 4.6, 4.0, 1.0, "Uzlaşma + yerine koyma testi\n+ final cevap seçimi"),
    "guven": (3.5, 3.1, 3.0, 0.9, "Güven etiketi ve skoru"),
    "cikti": (1.0, 1.4, 3.6, 1.0, "Arayüz: cevap, adımlar,\nara değerler, açıklama"),
    "kayit": (5.4, 1.4, 3.6, 1.0, "Deney kaydı (JSONL)\n→ analiz, Excel"),
}
OKLAR = [("soru", "on"), ("on", "tanimsiz"), ("on", "cot"), ("on", "pal"), ("cot", "ayikla"),
         ("pal", "sandbox"), ("ayikla", "dogrula"), ("sandbox", "dogrula"), ("dogrula", "guven"),
         ("guven", "cikti"), ("guven", "kayit")]


def merkez(ad):
    x, y, g, h, _ = KUTULAR[ad]
    return x + g / 2, y + h / 2


def kenar_noktasi(ad, hedef):
    """Kutunun hedefe bakan kenarının ortası."""
    x, y, g, h, _ = KUTULAR[ad]
    cx, cy = merkez(ad)
    hx, hy = merkez(hedef)
    if abs(hy - cy) > abs(hx - cx) * 0.6:
        return (cx, y) if hy < cy else (cx, y + h)
    return (x + g, cy) if hx > cx else (x, cy)


def main():
    fig, ax = plt.subplots(figsize=(7.2, 7.6))
    ax.set_xlim(0.5, 10.5)
    ax.set_ylim(1.0, 12.3)
    ax.axis("off")
    for ad, (x, y, g, h, metin) in KUTULAR.items():
        ax.add_patch(FancyBboxPatch((x, y), g, h, boxstyle="round,pad=0.05,rounding_size=0.12",
                                    facecolor="#f2f2f2" if ad not in ("tanimsiz",) else "white",
                                    edgecolor="black", linewidth=0.9))
        ax.text(x + g / 2, y + h / 2, metin, ha="center", va="center", fontsize=9.5)
    for a, b in OKLAR:
        ax.add_patch(FancyArrowPatch(kenar_noktasi(a, b), kenar_noktasi(b, a), arrowstyle="-|>",
                                     mutation_scale=12, color="black", linewidth=0.9))
    ax.text(6.95, 10.15, "tanımsız\nfonksiyon", fontsize=7.5, ha="center", va="bottom", style="italic")
    CIKTI.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(CIKTI, dpi=200, bbox_inches="tight")
    print("Şekil:", CIKTI)


if __name__ == "__main__":
    main()
