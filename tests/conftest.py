"""
Sahte Ollama: cozucu.model_client içindeki requests.get/post çağrılarını taklit eder.

Kullanım:
    def test_x(sahte_ollama):
        sahte_ollama.yanitla(lambda prompt, govde: "\\boxed{5}")
        ...
        assert len(sahte_ollama.cagrilar) == 1
"""
import pytest
import requests

from cozucu import model_client


class SahteYanit:
    def __init__(self, veri: dict, durum: int = 200):
        self._veri, self.status_code = veri, durum
        self.text = str(veri)

    def json(self):
        return self._veri

    def raise_for_status(self):
        if self.status_code >= 400:
            hata = requests.HTTPError(f"{self.status_code}")
            hata.response = self
            raise hata


class SahteOllama:
    def __init__(self):
        self.modeller = ["qwen3.5:4b", "gemma4:e4b", "nomic-embed-text:latest"]
        self.cagrilar: list[dict] = []
        self.kapali = False
        self.zaman_asimi = False
        self._uretici = lambda prompt, govde: "Cevap: 0"

    def yanitla(self, uretici):
        """uretici(prompt, govde) -> str. Liste verilirse sırayla döndürülür."""
        if isinstance(uretici, list):
            sira = iter(uretici)
            self._uretici = lambda prompt, govde: next(sira)
        else:
            self._uretici = uretici

    def get(self, url, timeout=None, **kw):
        if self.kapali:
            raise requests.ConnectionError("kapalı")
        return SahteYanit({"models": [{"name": m} for m in self.modeller]})

    def post(self, url, json=None, timeout=None, **kw):
        if self.kapali:
            raise requests.ConnectionError("kapalı")
        if self.zaman_asimi:
            raise requests.Timeout("zaman aşımı")
        self.cagrilar.append(json)
        prompt = json["messages"][-1]["content"]
        metin = self._uretici(prompt, json)
        return SahteYanit({"message": {"role": "assistant", "content": metin},
                           "eval_count": len(metin.split()), "prompt_eval_count": len(prompt.split())})


@pytest.fixture(autouse=True)
def ayarlari_koru(monkeypatch):
    """Deney betiği ve arayüz bazı ayarları çalışma anında değiştirir; testler arası sızmasın."""
    from cozucu import ayarlar
    for ad in ("SICAKLIK", "DUSUNME", "ON_KONTROL", "PAL_DUZELTME", "COT_TABAN_GUVEN"):
        monkeypatch.setattr(ayarlar, ad, getattr(ayarlar, ad))


@pytest.fixture
def sahte_ollama(monkeypatch):
    sahte = SahteOllama()
    monkeypatch.setattr(model_client.requests, "get", sahte.get)
    monkeypatch.setattr(model_client.requests, "post", sahte.post)
    return sahte
