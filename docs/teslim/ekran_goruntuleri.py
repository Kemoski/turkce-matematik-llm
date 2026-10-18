"""
Rapor için web arayüzünün ekran görüntüleri (Edge, başsız mod + DevTools protokolü).

Ön koşul: Ollama açık ve web sunucusu çalışıyor (python -m api.sunucu).
    python docs/teslim/ekran_goruntuleri.py   → docs/teslim/sekiller/ui_*.png
"""
import base64
import json
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import websocket

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
PORT = 9333
ADRES = "http://127.0.0.1:8000"
MODEL = "qwen3.5:4b"
CIKTI = Path(__file__).parent / "sekiller"


class Sekme:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=600, suppress_origin=True)
        self.no = 0

    def cagir(self, metot, **param):
        self.no += 1
        self.ws.send(json.dumps({"id": self.no, "method": metot, "params": param}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.no:
                return m.get("result", {})

    def js(self, ifade):
        r = self.cagir("Runtime.evaluate", expression=ifade, awaitPromise=True, returnByValue=True)
        return r.get("result", {}).get("value")

    def bekle(self, kosul, sure=600):
        bitis = time.time() + sure
        while time.time() < bitis:
            if self.js(kosul):
                return True
            time.sleep(0.5)
        raise TimeoutError(kosul)

    def goruntu(self, ad, secici=None, tam=True):
        time.sleep(1.0)  # MathJax / animasyonlar
        if secici:
            kutu = self.js(f"(() => {{ const r = document.querySelector('{secici}').getBoundingClientRect();"
                           " return [r.x, r.y + scrollY, r.width, r.height]; })()")
            klip = {"x": kutu[0], "y": kutu[1], "width": kutu[2], "height": kutu[3], "scale": 1}
            r = self.cagir("Page.captureScreenshot", format="png", clip=klip, captureBeyondViewport=True)
        else:
            r = self.cagir("Page.captureScreenshot", format="png", captureBeyondViewport=tam)
        (CIKTI / ad).write_bytes(base64.b64decode(r["data"]))
        print("kaydedildi:", ad)


def yontem_sec(s, ad):
    s.js(f"document.querySelector('.yontem[data-yontem=\"{ad}\"]').click()")


def sekme_sec(s, ad):
    s.js(f"document.querySelector('.sekme[data-sekme=\"{ad}\"]').click()")


def coz(s, soru, yontem):
    sekme_sec(s, "coz")
    yontem_sec(s, yontem)
    s.js(f"document.querySelector('#soru').value = {json.dumps(soru, ensure_ascii=False)}")
    s.js("document.querySelector('#coz-dugme').click()")
    time.sleep(1)
    s.bekle("!document.querySelector('#coz-dugme').disabled && !document.querySelector('#sonuc .yukleniyor')")


def sorulari_coz(s):
    # 1) Kendi sorum + pal_dogrulama (demo senaryosu)
    coz(s, "fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?", "pal_dogrulama")
    s.goruntu("ui_pal_dogrulama.png")
    # 2) Aynı soru zero_shot
    coz(s, "fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?", "zero_shot")
    s.goruntu("ui_zero_shot.png")
    # 3) Tanımsız fonksiyon soran soru → ön kontrol
    coz(s, "f(x) = 2x + 1 olduğuna göre g(3) değeri nedir?", "pal_dogrulama")
    s.goruntu("ui_on_kontrol.png")
    # 4) Sözel problem + cot_sc
    coz(s, "Ayşe'nin 12 kalemi var. Kardeşine 3 kalem verdi, sonra her biri 4 kalem içeren 2 kutu daha aldı. "
           "Ayşe'nin şimdi kaç kalemi var?", "cot_sc")
    s.goruntu("ui_cot_sc.png")


def main():
    CIKTI.mkdir(parents=True, exist_ok=True)
    profil = tempfile.mkdtemp(prefix="edge_rapor_")
    edge = subprocess.Popen([EDGE, "--headless=new", f"--remote-debugging-port={PORT}", f"--user-data-dir={profil}",
                             "--window-size=1280,900", "--hide-scrollbars", "--force-device-scale-factor=1.5", "about:blank"])
    try:
        for _ in range(40):
            try:
                hedefler = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
                break
            except OSError:
                time.sleep(0.5)
        sayfa = next(h for h in hedefler if h["type"] == "page")
        s = Sekme(sayfa["webSocketDebuggerUrl"])
        s.cagir("Page.enable")
        s.cagir("Emulation.setDeviceMetricsOverride", width=1280, height=900, deviceScaleFactor=1.5, mobile=False)
        s.cagir("Page.navigate", url=ADRES)
        s.bekle("document.querySelectorAll('#model option').length > 0 && document.querySelectorAll('.yontem').length > 0", 60)
        s.js(f"document.querySelector('#model').value = '{MODEL}'; document.querySelector('#model').dispatchEvent(new Event('change'))")

        if "--yalniz-sonuclar" not in sys.argv:
            sorulari_coz(s)
        # 5) Sonuçlar sekmesi
        sekme_sec(s, "sonuclar")
        s.js("document.querySelector('#s-yenile').click()")
        time.sleep(1)
        s.bekle("document.querySelector('#s-icerik').innerText.length > 100", 60)
        s.cagir("Emulation.setDeviceMetricsOverride", width=1280, height=900, deviceScaleFactor=1.5, mobile=False)
        s.goruntu("ui_sonuclar.png", tam=False)  # tablo çok geniş: yalnızca görünen alan
    finally:
        edge.terminate()


if __name__ == "__main__":
    main()
