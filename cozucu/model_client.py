"""
Ollama istemcisi. Hata durumunda istisna fırlatmaz; sonucu sözlükte "hata" alanıyla döndürür.
Böylece deney betiği tek bir soruda takılınca çökmez, hatayı kayda geçirip devam eder.
"""
import time

import requests

from cozucu import ayarlar
from cozucu.ayarlar import ISTEK_ZAMAN_ASIMI, OLLAMA_URL

GOMME_ISARETLERI = ("embed", "bge", "minilm")  # sohbet edemeyen gömme (embedding) modelleri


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
    secenekler = {"temperature": ayarlar.SICAKLIK if sicaklik is None else sicaklik}
    if tohum is not None:
        secenekler["seed"] = tohum
    govde = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "think": ayarlar.DUSUNME if dusunme is None else dusunme,
        "options": secenekler,
    }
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
            "sure_sn": round(time.perf_counter() - baslangic, 2), "hata": hata}


def uret_n(model: str, prompt: str, n: int, sicaklik: float, tohum: int | None = None) -> list[dict]:
    """
    Aynı prompt'tan n örnek üretir (öz-tutarlılık için). Ollama'da tek istekte n yok;
    çağrılar sıralı yapılır. Her örneğe farklı tohum verilir, yoksa aynı çıktı tekrarlanır.
    """
    return [uret(model, prompt, sicaklik=sicaklik, tohum=None if tohum is None else tohum + i)
            for i in range(n)]
