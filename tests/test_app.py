"""Streamlit arayüzü duman testi (streamlit.testing + sahte Ollama)."""
import pytest
import streamlit as st
from streamlit.testing.v1 import AppTest

from cozucu import ayarlar

UYGULAMA = str(ayarlar.PROJE_KOK / "app" / "streamlit_app.py")
PAL_33 = "```python\nx = 4\ncevap = x**2 + 3*x + 5\n```"


@pytest.fixture(autouse=True)
def gecici_sonuc_klasoru(monkeypatch, tmp_path):
    """Testler gerçek results/ klasörünü (deney sürüyor olabilir) okumasın."""
    klasor = tmp_path / "results"
    klasor.mkdir()
    monkeypatch.setattr(ayarlar, "SONUC_KLASORU", klasor)
    return klasor


@pytest.fixture
def uygulama(sahte_ollama):
    st.cache_data.clear()
    sahte_ollama.yanitla(lambda p, g: PAL_33 if "Python programı" in p else "16+12+5 \\boxed{33}")
    at = AppTest.from_file(UYGULAMA, default_timeout=60)
    at.run()
    yield at
    ayarlar.SICAKLIK = 0.0  # arayüz sıcaklığı değiştirebiliyor; testler arası sızmasın


def metinler(at) -> str:
    return "\n".join(m.value for m in at.markdown) + "\n".join(m.value for m in at.caption)


def test_uygulama_hatasiz_acilir(uygulama):
    assert not uygulama.exception
    assert uygulama.title[0].value.startswith("🧮")
    assert uygulama.sidebar.selectbox[0].options == ["gemma4:e4b", "qwen3.5:4b"]
    assert uygulama.sidebar.selectbox[0].value == "qwen3.5:4b"
    assert uygulama.sidebar.selectbox[1].value == "pal_dogrulama"


@pytest.mark.skipif(not ayarlar.PILOT_SET.exists(), reason="pilot_test.jsonl yok")
def test_test_setinden_soru_cozulur(uygulama):
    uygulama.button(key="coz_test").click().run()
    assert not uygulama.exception
    # İlk soru sözel (gsm_0001); sahte model 33 diyor → yanlış ama gösterim eksiksiz olmalı
    assert any(m.label == "Modelin cevabı" and m.value == "33" for m in uygulama.metric)
    assert any(m.label == "Uzlaşma" and m.value == "✅" for m in uygulama.metric)
    assert uygulama.code and "cevap = x**2" in uygulama.code[0].value
    assert len(uygulama.session_state.oturum) == 1


def test_kendi_sorum_guven_rozeti(uygulama):
    uygulama.button(key="coz_serbest").click().run()
    assert not uygulama.exception
    assert "🟢 Yüksek güven" in metinler(uygulama)
    assert any(m.label == "Yerine koyma" and m.value == "—" for m in uygulama.metric)


def test_dusuk_guvende_emin_degilim(uygulama, sahte_ollama):
    sahte_ollama.yanitla(lambda p, g: "```python\ncevap = 30\n```" if "Python programı" in p else "\\boxed{33}")
    uygulama.button(key="coz_serbest").click().run()
    assert "🔴 Düşük güven" in metinler(uygulama)
    assert any("Emin değilim" in w.value for w in uygulama.warning)


def test_sonuclar_sekmesi_grafik_gosterir(sahte_ollama, gecici_sonuc_klasoru):
    import json
    with open(gecici_sonuc_klasoru / "2026-10-10_m_pal_dogrulama.jsonl", "w", encoding="utf-8") as f:
        for i in range(6):
            f.write(json.dumps({"id": f"s{i}", "model": "m", "yontem": "pal_dogrulama", "tur": "sozel",
                                "yazim": "standart", "dogru_mu": i % 2 == 0, "sure_sn": 5.0 + i, "token": 300,
                                "guven": "yuksek" if i % 2 == 0 else "dusuk",
                                "guven_skoru": 1.0 if i % 2 == 0 else 0.0}) + "\n")
    st.cache_data.clear()
    at = AppTest.from_file(UYGULAMA, default_timeout=60)
    at.run()
    assert not at.exception
    secim = at.selectbox(key="grafik_secimi")
    assert len(secim.options) == 8
    for secenek in secim.options:  # her grafik hatasız çizilmeli
        secim.set_value(secenek).run()
        assert not at.exception, secenek
        assert at.get("imgs"), secenek


def test_v2_klasoru_zorluk_grafikleri_ve_soru_gezgini(sahte_ollama, gecici_sonuc_klasoru):
    import sys
    sys.path.insert(0, str(ayarlar.PROJE_KOK / "tests"))
    from test_analiz_zorluk import v2_sonuclari
    v2 = gecici_sonuc_klasoru / "v2"
    v2.mkdir()
    v2_sonuclari(v2)
    st.cache_data.clear()
    at = AppTest.from_file(UYGULAMA, default_timeout=60)
    at.run()
    at.selectbox(key="sonuc_klasoru").set_value("results\\v2" if "\\" in str(v2) else "results/v2").run()
    assert not at.exception
    secim = at.selectbox(key="grafik_secimi")
    assert len(secim.options) == 11 and secim.options[0] == "Zorluk seviyesine göre doğruluk"
    for secenek in secim.options[:3]:
        at.selectbox(key="grafik_secimi").set_value(secenek).run()
        assert not at.exception, secenek
        assert at.get("imgs"), secenek
    at.multiselect(key="gezgin_zorluk").set_value([5]).run()
    assert not at.exception
    gezgin = [d for d in at.dataframe if "çözen_sayısı" in d.value.columns]
    assert gezgin and len(gezgin[0].value) == 10 and set(gezgin[0].value["zorluk"]) == {5}


def test_ollama_kapaliyken_uyari(sahte_ollama):
    st.cache_data.clear()
    sahte_ollama.kapali = True
    at = AppTest.from_file(UYGULAMA, default_timeout=60)
    at.run()
    assert not at.exception
    assert any("Ollama'ya ulaşılamadı" in e.value for e in at.sidebar.error)
