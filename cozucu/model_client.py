"""
Ollama istemcisi. Hata durumunda istisna fırlatmaz; sonucu sözlükte "hata" alanıyla döndürür.
Böylece deney betiği tek bir soruda takılınca çökmez, hatayı kayda geçirip devam eder.
"""
import hashlib
import json
import time
from pathlib import Path

import requests

from cozucu import ayarlar
from cozucu.ayarlar import ISTEK_ZAMAN_ASIMI, OLLAMA_URL

GOMME_ISARETLERI = ("embed", "bge", "minilm")  # sohbet edemeyen gömme (embedding) modelleri

# Yanıt önbelleği (yalnızca eval.partlar açar). Sıcaklık 0'da aynı istek aynı yanıtı verdiği için
# pal_dogrulama, cot ve pal'ın zaten alınmış yanıtlarını kullanır; model yeniden çalışmaz.
_onbellek: dict[str, dict] = {}
_onbellek_dosyasi: Path | None = None

# Geçici hatalar: kayıt tamamlanmış sayılmaz, soru yeniden denenir
BOS_YANIT = "Boş yanıt: model metin üretmedi"
GECICI_HATA_ISARETLERI = ("bağlanılamadı", "Zaman aşımı", "HTTP hatası: 429", "HTTP hatası: 5", "Boş yanıt")
# Modelin kendi başarısızlığı: sıcaklık 0'da tekrar denense de aynı sonuç çıkar. Ollama döngüye giren
# üretimi bu mesajla (HTTP 500) keser; kayıt cevapsız (yanlış) olarak kalır, soru yeniden denenmez.
HEMEN_DURDU = "Model cevap yazmadan durdu (yeniden yüklemeden sonra da boş)"
KALICI_HATA_ISARETLERI = ("token repeat limit", "cevap yazmadan durdu")


def gecici_hata(hata: str | None) -> bool:
    """Ollama kapalı, zaman aşımı, istek limiti (429), sunucu hatası (5xx) ya da boş yanıt; döngü hariç."""
    hata = hata or ""
    if any(i in hata for i in KALICI_HATA_ISARETLERI):
        return False
    return any(i in hata for i in GECICI_HATA_ISARETLERI)


def onbellek_ac(klasor: Path) -> None:
    """klasor/yanitlar.jsonl dosyasını yükler ve bundan sonraki yanıtları oraya ekler."""
    global _onbellek_dosyasi
    klasor = Path(klasor)
    klasor.mkdir(parents=True, exist_ok=True)
    _onbellek_dosyasi = klasor / "yanitlar.jsonl"
    _onbellek.clear()
    if _onbellek_dosyasi.exists():
        for satir in _onbellek_dosyasi.read_text(encoding="utf-8").splitlines():
            try:
                k = json.loads(satir)
                if (k["yanit"].get("metin") or "").strip():  # eskiden saklanmış boş yanıtlar kullanılmaz
                    _onbellek[k["anahtar"]] = k["yanit"]
            except (ValueError, KeyError):  # kesintide yarım kalmış satır
                continue


def onbellek_kapat() -> None:
    global _onbellek_dosyasi
    _onbellek_dosyasi = None
    _onbellek.clear()


def _onbellek_anahtari(govde: dict) -> str | None:
    """Yalnızca sıcaklık 0 ve tohumsuz çağrılar önbelleğe girer (cot_sc örnekleri girmez)."""
    if _onbellek_dosyasi is None or govde["options"]["temperature"] != 0 or "seed" in govde["options"]:
        return None
    ham = json.dumps([govde["model"], govde["messages"], govde["think"]], ensure_ascii=False)
    return hashlib.sha256(ham.encode("utf-8")).hexdigest()


def _onbellege_yaz(anahtar: str, yanit: dict) -> None:
    _onbellek[anahtar] = yanit
    with open(_onbellek_dosyasi, "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps({"anahtar": anahtar, "yanit": yanit}, ensure_ascii=False) + "\n")


def modelleri_listele(url: str = OLLAMA_URL) -> list[str]:
    """Ollama'da kurulu sohbet modellerini /api/tags uç noktasından alır. Ollama kapalıysa []."""
    try:
        yanit = requests.get(f"{url}/api/tags", timeout=5)
        yanit.raise_for_status()
        adlar = [m["name"] for m in yanit.json().get("models", [])]
    except (requests.RequestException, ValueError, KeyError):
        return []
    return sorted(a for a in adlar if not any(i in a.lower() for i in GOMME_ISARETLERI))


def uret(model: str, prompt: str, sicaklik: float | None = None, tohum: int | None = None,
         dusunme: bool | None = None, zaman_asimi: float = ISTEK_ZAMAN_ASIMI,
         url: str = OLLAMA_URL) -> dict:
    """
    Tek bir model çağrısı (/api/chat, akışsız).
    sicaklik / dusunme verilmezse çağrı anındaki ayarlar.SICAKLIK / ayarlar.DUSUNME kullanılır
    (arayüz sıcaklığı, deney betiği --dusunme ile düşünme modunu değiştirebilir).
    Dönüş: {"metin", "token" (üretilen), "girdi_token" (prompt), "sure_sn", "hata"}
    """
    secenekler = {"temperature": ayarlar.SICAKLIK if sicaklik is None else sicaklik,
                  "num_predict": ayarlar.MAKS_TOKEN}
    if tohum is not None:
        secenekler["seed"] = tohum
    govde = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "think": ayarlar.DUSUNME if dusunme is None else dusunme,
        "options": secenekler,
    }
    anahtar = _onbellek_anahtari(govde)
    if anahtar in _onbellek:
        return dict(_onbellek[anahtar])  # sure_sn, yanıtın ilk üretildiği çağrının gerçek süresidir
    sonuc = _istek(govde, url, zaman_asimi)
    if supheli_mi(sonuc):
        # Uzun çalışmalarda Ollama'nın model süreci bozulabiliyor (11/2026, phi4-mini: boş, anlamsız ya da
        # döngüye giren çıktılar; yeni başlatılınca aynı sorular düzgün çözüldü). Model bellekten
        # boşaltılıp istek bir kez tekrarlanır. Sıcaklık 0'da sağlıklı model aynı cevabı verir.
        model_bosalt(model, url)
        sonuc = {**_istek(govde, url, zaman_asimi), "yeniden_yuklendi": True}
    if not sonuc["hata"] and not sonuc["metin"].strip():
        return {**sonuc, "hata": HEMEN_DURDU}  # yeniden yüklemeden sonra da boş: modelin kendi cevabı
    if anahtar and not sonuc["hata"]:
        _onbellege_yaz(anahtar, sonuc)
    return sonuc


def dejenere_mi(metin: str, pencere: int = 200, en_az_farkli: int = 20) -> bool:
    """Son `pencere` kelimede `en_az_farkli`'dan az farklı kelime: "Mark Mark Mark…" gibi bozuk çıktı."""
    kelimeler = metin.split()
    return len(kelimeler) >= pencere and len(set(kelimeler[-pencere:])) < en_az_farkli


def supheli_mi(sonuc: dict) -> bool:
    """Boş yanıt, Ollama'nın döngü kesmesi, token sınırına dayanma ya da anlamsız tekrar."""
    if sonuc["hata"]:
        return "token repeat limit" in sonuc["hata"]
    return (not sonuc["metin"].strip() or sonuc.get("bitis") == "length" or dejenere_mi(sonuc["metin"]))


def model_bosalt(model: str, url: str = OLLAMA_URL) -> None:
    """Modeli Ollama belleğinden boşaltır; sonraki istek modeli temiz bir süreçte yeniden yükler."""
    try:
        requests.post(f"{url}/api/generate", json={"model": model, "keep_alive": 0}, timeout=60)
    except requests.RequestException:
        pass


def _istek(govde: dict, url: str, zaman_asimi: float) -> dict:
    govde = dict(govde)
    baslangic = time.perf_counter()
    try:
        yanit = requests.post(f"{url}/api/chat", json=govde, timeout=zaman_asimi)
        if yanit.status_code == 400 and "think" in yanit.text.lower():
            # Düşünme modunu desteklemeyen modeller "think" alanını reddedebilir.
            govde.pop("think")
            yanit = requests.post(f"{url}/api/chat", json=govde, timeout=zaman_asimi)
        yanit.raise_for_status()
        veri = yanit.json()
        return {
            "metin": veri.get("message", {}).get("content", ""),
            "token": int(veri.get("eval_count") or 0),
            "girdi_token": int(veri.get("prompt_eval_count") or 0),
            "sure_sn": round(time.perf_counter() - baslangic, 2),
            "hata": None,
            "bitis": veri.get("done_reason"),
        }
    except requests.Timeout:
        hata = f"Zaman aşımı ({zaman_asimi} sn)"
    except requests.ConnectionError:
        hata = f"Ollama'ya bağlanılamadı ({url}). 'ollama serve' çalışıyor mu?"
    except requests.HTTPError as e:
        hata = f"Ollama HTTP hatası: {e.response.status_code} {e.response.text[:200]}"
    except (requests.RequestException, ValueError) as e:
        hata = f"Ollama isteği başarısız: {e}"
    return {"metin": "", "token": 0, "girdi_token": 0,
            "sure_sn": round(time.perf_counter() - baslangic, 2), "hata": hata, "bitis": None}


def uret_n(model: str, prompt: str, n: int, sicaklik: float, tohum: int | None = None) -> list[dict]:
    """
    Aynı prompt'tan n örnek üretir (öz-tutarlılık için). Ollama'da tek istekte n yok;
    çağrılar sıralı yapılır. Her örneğe farklı tohum verilir, yoksa aynı çıktı tekrarlanır.
    """
    return [uret(model, prompt, sicaklik=sicaklik, tohum=None if tohum is None else tohum + i)
            for i in range(n)]
