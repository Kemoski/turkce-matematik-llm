"""Streamlit arayüzü duman testi (streamlit.testing + sahte Ollama)."""
import pytest
import streamlit as st
from streamlit.testing.v1 import AppTest

from cozucu import ayarlar

UYGULAMA = str(ayarlar.PROJE_KOK / "app" / "streamlit_app.py")
PAL_33 = "```python\nx = 4\ncevap = x**2 + 3*x + 5\n```"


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


def test_ollama_kapaliyken_uyari(sahte_ollama):
    st.cache_data.clear()
    sahte_ollama.kapali = True
    at = AppTest.from_file(UYGULAMA, default_timeout=60)
    at.run()
    assert not at.exception
    assert any("Ollama'ya ulaşılamadı" in e.value for e in at.sidebar.error)
