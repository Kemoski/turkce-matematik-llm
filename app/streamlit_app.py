"""
Streamlit arayüzü: Türkçe matematik sorusu çözme ve cevap doğrulama.

    streamlit run app/streamlit_app.py
"""
import random
import sys
from pathlib import Path

# `streamlit run app/...` yalnızca app/ klasörünü yola ekler; çekirdek paket proje kökünde.
PROJE_KOK = Path(__file__).resolve().parent.parent
if str(PROJE_KOK) not in sys.path:
    sys.path.insert(0, str(PROJE_KOK))

import pandas as pd
import streamlit as st

from cozucu import ayarlar
from cozucu.cevap import esit_mi
from cozucu.model_client import modelleri_listele
from cozucu.solvers import YONTEMLER
from cozucu.veri import ornekleri_yukle

YONTEM_ACIKLAMALARI = {
    "zero_shot": "Doğrudan cevap (baseline), 1 çağrı",
    "cot": "Düşünce zinciri: adım adım çözüm, 1 çağrı",
    "cot_sc": f"Öz-tutarlılık: {ayarlar.COT_SC_M} CoT örneği + çoğunluk oyu, {ayarlar.COT_SC_M} çağrı",
    "pal": "Program yazdırma: model Python kodu yazar, kod çalışır, 1 çağrı",
    "pal_dogrulama": "CoT + PAL + uzlaşma + yerine koyma + güven skoru, 2 çağrı",
}
GUVEN_ROZETLERI = {"yuksek": "🟢 Yüksek güven", "orta": "🟡 Orta güven", "dusuk": "🔴 Düşük güven"}
TUR_ADLARI = {"sozel": "Sözel", "fonksiyon": "Fonksiyon", "denklem": "Denklem", "sayilar": "Sayılar"}
VERI_SECENEKLERI = {
    "Pilot test seti (100 soru)": ayarlar.PILOT_SET,
    "Ana set (4 konu × 3 zorluk)": ayarlar.ANA_SET,
    "gsm8k_tr_v02 (1317 soru)": ayarlar.VERI_KOK / "gsm8k_tr_v02",
}
DEMO_SORUSU = "fx fonksiyonu x^2 + 3X + 5'tir, f(4) kaçtır?"

st.set_page_config(page_title="Türkçe Matematik Çözücü", page_icon="🧮", layout="wide")


# ---------- Yardımcılar ----------

@st.cache_data(ttl=30, show_spinner=False)
def modeller_al() -> list[str]:
    return modelleri_listele()


@st.cache_data(show_spinner="Veri seti yükleniyor...")
def ornekler_al(yol: str) -> list[dict]:
    return ornekleri_yukle(Path(yol))


def bicimle(deger) -> str:
    if deger is None:
        return "—"
    return f"{deger:g}" if isinstance(deger, (int, float)) else str(deger)


def isaret(deger: bool | None) -> str:
    return "—" if deger is None else ("✅" if deger else "❌")


def coz_ve_kaydet(model: str, yontem: str, soru: str, ornek: dict | None) -> dict:
    with st.spinner(f"{model} · {yontem} çözüyor..."):
        sonuc = YONTEMLER[yontem](model, soru, ornek)
    dogru_cevap = (ornek or {}).get("dogru_cevap")
    st.session_state.oturum.append({
        "model": model, "yontem": yontem, "id": (ornek or {}).get("id", "serbest"),
        "soru": soru, "dogru_cevap": dogru_cevap, "tahmin": sonuc.get("tahmin"),
        "dogru_mu": esit_mi(sonuc.get("tahmin"), dogru_cevap) if dogru_cevap is not None else None,
        "guven": sonuc.get("guven"), "sure_sn": sonuc.get("sure_sn"), "token": sonuc.get("token"),
    })
    return sonuc


def sonuc_goster(sonuc: dict, ornek: dict | None = None) -> None:
    """Tüm yöntemler için ortak gösterim; yöntemde olmayan alanlar atlanır."""
    if sonuc.get("hata"):
        st.error(f"Model hatası: {sonuc['hata']}")

    dogru_cevap = (ornek or {}).get("dogru_cevap")
    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Modelin cevabı", bicimle(sonuc.get("tahmin")))
    k2.metric("Doğru cevap", bicimle(dogru_cevap) if dogru_cevap is not None else "bilinmiyor")
    k3.metric("Süre", f"{sonuc.get('sure_sn', 0):.1f} sn")
    k4.metric("Token", sonuc.get("token", 0))

    if dogru_cevap is not None:
        if esit_mi(sonuc.get("tahmin"), dogru_cevap):
            st.success("✅ Doğru")
        else:
            st.error("❌ Yanlış")

    if sonuc.get("guven"):
        st.markdown(f"### {GUVEN_ROZETLERI[sonuc['guven']]}  (skor: {sonuc.get('guven_skoru', 0):.2f})")
        if sonuc["guven"] == "dusuk":
            st.warning("⚠️ **Emin değilim.** Bağımsız kontroller bu cevabı doğrulayamadı; "
                       "sonucu elle kontrol etmeniz önerilir.")

    if "cot_cevap" in sonuc:
        d1, d2, d3, d4 = st.columns(4)
        d1.metric("CoT cevabı", bicimle(sonuc["cot_cevap"]))
        d2.metric("PAL cevabı", bicimle(sonuc["pal_cevap"]))
        d3.metric("Uzlaşma", isaret(sonuc["uzlasma"]))
        d4.metric("Yerine koyma", isaret(sonuc["yerine_koyma"]))
        if sonuc["yerine_koyma"] is None:
            st.caption("Yerine koyma testi yalnızca test setindeki üretilmiş fonksiyon/denklem "
                       "sorularında yapılır (serbest sorularda `dogrulama` bilgisi yoktur).")

    if "oy_dagilimi" in sonuc:
        st.markdown(f"**Oy dağılımı:** {sonuc['oy_dagilimi'] or '—'} · oy oranı {sonuc['oy_orani']:.2f}")

    if "kod" in sonuc:
        st.markdown("**Çalıştırılan kod**")
        st.code(sonuc["kod"] or "# Model çıktısında kod bulunamadı", language="python")
        if sonuc.get("kod_hatasi"):
            st.error(f"Kod hatası: {sonuc['kod_hatasi']}")
        elif sonuc.get("kod_ciktisi"):
            st.text(f"Kod çıktısı:\n{sonuc['kod_ciktisi']}")

    with st.expander("Modelin çözümü", expanded="kod" not in sonuc):
        st.markdown(sonuc.get("cot_cikti") or sonuc.get("ham_cikti") or "_(boş çıktı)_")
        if "cot_cikti" in sonuc:
            st.markdown("---\n**PAL ham çıktısı**")
            st.text(sonuc.get("ham_cikti", "").split("### PAL çıktısı\n")[-1])


# ---------- Kenar çubuğu ----------

if "oturum" not in st.session_state:
    st.session_state.oturum = []

st.sidebar.title("⚙️ Ayarlar")
modeller = modeller_al()
if modeller:
    varsayilan = modeller.index(ayarlar.VARSAYILAN_MODEL) if ayarlar.VARSAYILAN_MODEL in modeller else 0
    model = st.sidebar.selectbox("Model", modeller, index=varsayilan)
else:
    st.sidebar.error("Ollama'ya ulaşılamadı. `ollama serve` çalışıyor mu?")
    model = st.sidebar.text_input("Model adı", ayarlar.VARSAYILAN_MODEL)
yontem = st.sidebar.selectbox("Yöntem", list(YONTEMLER), index=list(YONTEMLER).index("pal_dogrulama"))
st.sidebar.caption(YONTEM_ACIKLAMALARI[yontem])
ayarlar.SICAKLIK = st.sidebar.slider("Sıcaklık", 0.0, 1.0, 0.0, 0.1,
                                     help="Deneylerde 0 kullanılır. cot_sc örneklemesi her zaman "
                                          f"{ayarlar.COT_SC_SICAKLIK} sıcaklıkla yapılır.")
veri_secimi = st.sidebar.radio("Veri seti", list(VERI_SECENEKLERI))
veri_yolu = VERI_SECENEKLERI[veri_secimi]

st.title("🧮 Türkçe Matematik Sorusu Çözme ve Doğrulama")
st.caption("Yerel LLM'ler (Ollama) · zero-shot, CoT, öz-tutarlılık, PAL ve PAL + doğrulama")

sekme_test, sekme_serbest, sekme_karsilastir, sekme_sonuc, sekme_toplu = st.tabs(
    ["📚 Test setinden soru", "✍️ Kendi sorum", "⚖️ Karşılaştırma", "📊 Sonuçlar", "🧪 Toplu test"])

# ---------- Test setinden soru ----------

with sekme_test:
    try:
        ornekler = ornekler_al(str(veri_yolu))
    except (FileNotFoundError, ValueError) as e:
        ornekler = []
        st.error(f"Veri seti yüklenemedi: {e}")
    if ornekler:
        # Seçenekler doğrudan görünen metindir (format_func streamlit.testing ile uyumsuz).
        tur_etiketleri = {"Hepsi": None} | {TUR_ADLARI.get(t, t): t for t in
                                            sorted({o.get("tur") for o in ornekler if o.get("tur")})}
        tur = tur_etiketleri[st.selectbox("Soru türü", list(tur_etiketleri))]
        filtreli = [o for o in ornekler if tur is None or o.get("tur") == tur]
        if st.button("🎲 Rastgele soru"):
            st.session_state.secili_id = random.choice(filtreli)["id"]
        idler = [o["id"] for o in filtreli]
        secili = st.session_state.get("secili_id")
        etiketler = [f"{o['id']} · {o['soru'][:90]}" for o in filtreli]
        etiket = st.selectbox("Soru", etiketler, index=idler.index(secili) if secili in idler else 0)
        ornek = filtreli[etiketler.index(etiket)]
        st.info(ornek["soru"])
        if ornek.get("yazim") == "gayriresmi":
            st.caption("Bu soru gayriresmî yazımlıdır (fx, büyük X, ^ veya boşluksuz).")
        if st.button("Çöz", key="coz_test", type="primary"):
            st.session_state.test_sonucu = (coz_ve_kaydet(model, yontem, ornek["soru"], ornek), ornek)
        if "test_sonucu" in st.session_state:
            sonuc, cozulen = st.session_state.test_sonucu
            if cozulen["id"] == ornek["id"]:
                sonuc_goster(sonuc, cozulen)

# ---------- Kendi sorum ----------

with sekme_serbest:
    soru = st.text_area("Sorunuzu yazın", DEMO_SORUSU, height=100)
    if st.button("Çöz", key="coz_serbest", type="primary") and soru.strip():
        st.session_state.serbest_sonucu = coz_ve_kaydet(model, yontem, soru, None)
    if "serbest_sonucu" in st.session_state:
        sonuc_goster(st.session_state.serbest_sonucu)

# ---------- Karşılaştırma ----------

with sekme_karsilastir:
    st.write("Aynı soruyu iki farklı model veya yöntemle yan yana çözün.")
    soru_k = st.text_area("Soru", DEMO_SORUSU, key="soru_karsilastir", height=80)
    sol, sag = st.columns(2)
    model_listesi = modeller or [model]
    secimler = []
    for kolon, ad, vy in ((sol, "A", "pal_dogrulama"), (sag, "B", "zero_shot")):
        with kolon:
            m = st.selectbox(f"Model {ad}", model_listesi, key=f"model_{ad}",
                             index=model_listesi.index(model) if model in model_listesi else 0)
            y = st.selectbox(f"Yöntem {ad}", list(YONTEMLER), key=f"yontem_{ad}",
                             index=list(YONTEMLER).index(vy))
            secimler.append((kolon, m, y))
    if st.button("İkisini de çöz", key="coz_karsilastir", type="primary") and soru_k.strip():
        st.session_state.karsilastirma = [(m, y, coz_ve_kaydet(m, y, soru_k, None)) for _, m, y in secimler]
    if "karsilastirma" in st.session_state:
        for (kolon, *_), (m, y, sonuc) in zip(secimler, st.session_state.karsilastirma):
            with kolon:
                st.subheader(f"{m} · {y}")
                sonuc_goster(sonuc)

# ---------- Sonuçlar ----------

with sekme_sonuc:
    st.subheader("Bu oturumdaki çözümler")
    if st.session_state.oturum:
        oturum_df = pd.DataFrame(st.session_state.oturum)
        st.dataframe(oturum_df, use_container_width=True)
        st.download_button("CSV indir (oturum)", oturum_df.to_csv(index=False).encode("utf-8-sig"),
                           "oturum_sonuclari.csv", "text/csv")
    else:
        st.caption("Henüz çözüm yok.")

    st.subheader("Deney kayıtları")
    # results/ ve içinde kayıt bulunan alt klasörler (ör. results/v2)
    klasorler = [ayarlar.SONUC_KLASORU] + sorted(
        k for k in ayarlar.SONUC_KLASORU.glob("*") if k.is_dir() and any(k.glob("*.jsonl")))
    klasor_adlari = [str(k.relative_to(ayarlar.SONUC_KLASORU.parent)) for k in klasorler]
    secili_klasor = klasorler[klasor_adlari.index(
        st.selectbox("Sonuç klasörü", klasor_adlari, key="sonuc_klasoru"))]
    try:
        import matplotlib.pyplot as plt

        from eval import analiz
        kayitlar = analiz.yukle(secili_klasor)
        tablolar = analiz.tablolari_hesapla(kayitlar)
        ozet = tablolar["ozet"]
        st.caption(f"{len(kayitlar)} kayıt · {kayitlar['model'].nunique()} model · "
                   f"{kayitlar['yontem'].nunique()} yöntem (deney sürerken sayfayı yenileyince güncellenir)")
        st.dataframe(ozet, use_container_width=True)
        st.download_button("CSV indir (deney özeti)", ozet.to_csv(index=False).encode("utf-8-sig"),
                           "deney_ozeti.csv", "text/csv")

        st.markdown("**Grafikler**")
        GRAFIK_SECENEKLERI = {
            "Doğruluk: yöntem × model": lambda: analiz.dogruluk_grafigi(ozet),
            "Doğruluk: soru türüne göre": lambda: analiz.kirilim_grafigi(
                kayitlar, "tur", ["sozel", "denklem", "fonksiyon", "sayilar"], "Soru türüne göre doğruluk"),
            "Doğruluk: yazım biçimine göre": lambda: analiz.kirilim_grafigi(
                kayitlar, "yazim", ["standart", "gayriresmi"], "Yazım biçimine göre doğruluk"),
            "Güven etiketine göre doğruluk": lambda: analiz.guven_grafigi(tablolar["guven_gruplari"]),
            "Kalibrasyon diyagramı": lambda: analiz.kalibrasyon_grafigi(kayitlar),
            "Süre – doğruluk dengesi": lambda: analiz.sure_dogruluk_grafigi(ozet),
            "Süre dağılımı": lambda: analiz.sure_dagilimi_grafigi(kayitlar),
            "Ortalama token": lambda: analiz.token_grafigi(ozet),
        }
        if "model_ozeti" in tablolar:  # zorluk bilgisi olan (v2) sonuçlar: zorluk grafikleri başa
            GRAFIK_SECENEKLERI = {
                "Zorluk seviyesine göre doğruluk": lambda: analiz.zorluk_egrisi_grafigi(tablolar["model_ozeti"]),
                "Soru tipine göre doğruluk": lambda: analiz.kirilim_grafigi(
                    kayitlar, "alt_tur", ["sozel", "deger", "denklem", "ters", "bileske", "bileske_denklem"],
                    "Soru tipine göre doğruluk"),
                "Soru bazında sonuçlar (ısı haritası)": lambda: analiz.soru_haritasi_grafigi(tablolar["soru_matrisi"]),
            } | GRAFIK_SECENEKLERI
        secilen = st.selectbox("Grafik", list(GRAFIK_SECENEKLERI), key="grafik_secimi")
        fig = GRAFIK_SECENEKLERI[secilen]()
        if fig is None:
            st.info("Bu grafik için henüz veri yok (güven grafikleri cot_sc veya pal_dogrulama sonuçları gerektirir).")
        else:
            st.pyplot(fig, use_container_width=True)
            plt.close(fig)

        if "model_ozeti" in tablolar:
            st.markdown("**Model özeti: zorluk seviyesine göre kaç soru, kaç doğru, ne kadar sürede**")
            st.dataframe(tablolar["model_ozeti"], use_container_width=True)

            st.markdown("**Soru gezgini**: her soruda hangi model/yöntem doğru (✅) veya yanlış (❌) yaptı")
            matris = tablolar["soru_matrisi"]
            g1, g2 = st.columns(2)
            zorluk_filtre = g1.multiselect("Zorluk", sorted(matris["zorluk"].dropna().astype(int).unique()),
                                           key="gezgin_zorluk")
            tip_filtre = g2.multiselect("Soru tipi", sorted(matris["alt_tur"].dropna().unique()), key="gezgin_tip")
            maske = pd.Series(True, index=matris.index)
            if zorluk_filtre:
                maske &= matris["zorluk"].isin(zorluk_filtre)
            if tip_filtre:
                maske &= matris["alt_tur"].isin(tip_filtre)
            gorunum = matris[maske]
            dogru_sutunlari = [s for s in matris.columns if s.endswith(" doğru")]
            st.dataframe(gorunum[["id", "zorluk", "alt_tur", "soru", "dogru_cevap", "çözen_sayısı"] + dogru_sutunlari]
                         .assign(**{s: gorunum[s].map({1: "✅", 0: "❌"}) for s in dogru_sutunlari}),
                         use_container_width=True, hide_index=True)
            st.download_button("CSV indir (soru matrisi)", matris.to_csv(index=False).encode("utf-8-sig"),
                               "soru_matrisi.csv", "text/csv")

            mc = tablolar["mcnemar"]
            if not mc.empty:
                with st.expander("Model farkları anlamlı mı? (McNemar testi)"):
                    st.caption("p < 0,05 ise iki modelin bu sorulardaki doğruluk farkı tesadüfle açıklanamaz.")
                    st.dataframe(mc, use_container_width=True, hide_index=True)

        if "tanimsiz_tespiti" in tablolar:
            st.markdown("**Çözülemez soruları tanıma** — tuzak sorularda yakalama ve normal sorularda yanlış alarm")
            st.dataframe(tablolar["tanimsiz_tespiti"], use_container_width=True, hide_index=True)

        sup = tablolar["supheli_etiketler"]
        if not sup.empty:
            with st.expander(f"Veri kalitesi: etiketi şüpheli {len(sup)} soru"):
                st.caption("Modellerin çoğunluğu aynı cevapta birleşip veri setindeki doğru cevapla çelişiyor. "
                           "Etiket hatası olabilir, ortak bir model yanılgısı da olabilir; elle inceleyin.")
                st.dataframe(sup, use_container_width=True, hide_index=True)

        gg = tablolar["guven_gruplari"]
        if not gg.empty:
            st.markdown("**Güven etiketine göre doğruluk** — doğrulama işe yarıyorsa yüksek > orta > düşük")
            st.dataframe(gg, use_container_width=True)
        st.caption("Tüm grafikleri PNG olarak kaydetmek için: `python -m eval.analiz`")
    except FileNotFoundError:
        st.caption("Henüz deney kaydı yok. `python -m eval.calistir --model ... --yontem ...` ile başlatın.")

# ---------- Toplu test ----------

with sekme_toplu:
    st.write("Seçili model ve yöntemle test setinin ilk N sorusunu çözer. Kalıcı deneyler için "
             "`eval/calistir.py` kullanın (kayıt ve kaldığı yerden devam onda).")
    if ornekler:
        n = st.slider("Soru sayısı", 1, min(len(ornekler), 100), min(10, len(ornekler)))
        if st.button("Toplu testi başlat", key="toplu"):
            ilerleme, satirlar = st.progress(0.0), []
            for i, o in enumerate(ornekler[:n], start=1):
                s = YONTEMLER[yontem](model, o["soru"], o)
                satirlar.append({"id": o["id"], "tur": o.get("tur"), "dogru_cevap": o.get("dogru_cevap"),
                                 "tahmin": s.get("tahmin"), "dogru_mu": esit_mi(s.get("tahmin"), o.get("dogru_cevap")),
                                 "guven": s.get("guven"), "sure_sn": s.get("sure_sn")})
                ilerleme.progress(i / n, text=f"{i}/{n}")
            df = pd.DataFrame(satirlar)
            st.metric("Doğruluk", f"%{df['dogru_mu'].mean() * 100:.1f}", help=f"{df['dogru_mu'].sum()}/{n} doğru")
            st.dataframe(df, use_container_width=True)
