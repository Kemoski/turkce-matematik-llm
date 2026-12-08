"""
Rapor için web arayüzünün ekran görüntüleri (Edge, başsız mod + DevTools protokolü).

Ön koşul: Ollama açık ve web sunucusu çalışıyor (python -m api.sunucu).
    python docs/teslim/ekran_goruntuleri.py   → docs/teslim/sekiller/web_*.png
    --yalniz-diller : soru çözdürmeden yalnızca Diller sekmesi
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
GENISLIK = 1120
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
            if self.js(f"!!({kosul})"):  # DOM nesnesi boş sözlük döner, mantıksal değere çevrilir
                return True
            time.sleep(0.5)
        raise TimeoutError(kosul)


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


SORU = "fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?"


def kirp(s, ad, bas, son, bosluk=14, ust=None):
    """`bas` seçicisinin üstünden `son` seçicisinin altına kadar olan alanı kaydeder (ust: en fazla yükseklik, px)."""
    time.sleep(2.5)  # sayı ve çubuk animasyonları bitsin
    x, y, g, yuk = s.js(f"""(() => {{ const a = document.querySelector('{bas}').getBoundingClientRect();
        const e = [...document.querySelectorAll('{son}')].pop().getBoundingClientRect();
        const sol = Math.min(a.left, e.left), sag = Math.max(a.right, e.right);
        return [sol, a.top + scrollY, sag - sol, e.bottom - a.top]; }})()""")
    yuk = min(yuk, ust) if ust else yuk
    sol, ust_y = max(0, x - bosluk), max(0, y - bosluk)
    klip = {"x": sol, "y": ust_y, "width": min(GENISLIK, x + g + bosluk) - sol, "height": y + yuk + bosluk - ust_y, "scale": 1}
    r = s.cagir("Page.captureScreenshot", format="png", clip=klip, captureBeyondViewport=True)
    (CIKTI / ad).write_bytes(base64.b64decode(r["data"]))
    print("kaydedildi:", ad, round(g), "x", round(yuk))


def coz_goruntuleri(s):
    coz(s, SORU, "pal_dogrulama")
    s.js("scrollTo(0, 0)")
    kirp(s, "web_soru.png", "header", "#yontemler")
    kirp(s, "web_cevap.png", "#sonuc .sonuc-kart", "#sonuc .sonuc-kart")


def deney_goruntuleri(s):
    sekme_sec(s, "dil")
    s.bekle("document.querySelector('#d-icerik .istatistikler')")
    s.js("document.querySelector('#d-dil-secim button[data-hedef=zh]').click()")
    s.bekle("document.querySelector('#d-icerik .istatistikler') && document.querySelector('#d-icerik').innerText.includes('ZH − TR')")
    kirp(s, "web_diller.png", "#dil", "#d-icerik > .kart.panel:nth-child(2)")


def main():
    CIKTI.mkdir(parents=True, exist_ok=True)
    profil = tempfile.mkdtemp(prefix="edge_rapor_")
    edge = subprocess.Popen([EDGE, "--headless=new", f"--remote-debugging-port={PORT}", f"--user-data-dir={profil}",
                             "--window-size=1120,900", "--hide-scrollbars", "--force-device-scale-factor=2", "about:blank"])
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
        s.cagir("Emulation.setDeviceMetricsOverride", width=GENISLIK, height=900, deviceScaleFactor=2, mobile=False)
        s.cagir("Page.navigate", url=ADRES)
        s.bekle("document.querySelectorAll('#model option').length > 0 && document.querySelectorAll('.yontem').length > 0", 60)
        s.js(f"document.querySelector('#model').value = '{MODEL}'; document.querySelector('#model').dispatchEvent(new Event('change'))")

        # Sabit üst çubuk görüntünün ortasına düşmesin
        s.js("document.querySelector('header').style.position = 'static'")
        if "--yalniz-diller" not in sys.argv:
            coz_goruntuleri(s)
        deney_goruntuleri(s)
    finally:
        edge.terminate()


if __name__ == "__main__":
    main()
