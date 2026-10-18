// Türkçe Matematik Çözücü — ön yüz. Tüm hesap /api/* uç noktalarında (api/sunucu.py) yapılır.
"use strict";

const $ = (s) => document.querySelector(s);
const durum = { yontem: "pal_dogrulama", yontemler: [], modeller: [], testOrnegi: null, sonKlasor: null };
const GUVEN = {
  yuksek: ["iyi", "Yüksek güven"], orta: ["orta", "Orta güven"], dusuk: ["kotu", "Düşük güven"],
};
const GRAFIK_ADLARI = {
  konu_zorluk: "Konu × zorluk", zorluk_egrisi: "Zorluğa göre doğruluk", dogruluk_cubuk: "Yöntem × model doğruluk",
  kirilim_alt_tur: "Soru tipine göre", kirilim_tur: "Soru türüne göre", kirilim_yazim: "Yazım biçimine göre",
  guven_dogruluk: "Güven etiketine göre", kalibrasyon: "Kalibrasyon", soru_haritasi: "Soru bazında harita",
  sure_dogruluk: "Süre – doğruluk", sure_dagilimi: "Süre dağılımı", token: "Ortalama token",
};

// ---------- Yardımcılar ----------
function kacis(m) {
  return String(m ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function sayi(v) {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("tr-TR", { maximumFractionDigits: 4 }) : kacis(v);
}
// Basit markdown: **kalın**, *italik*, `kod`, satır sonları. Matematik ($…$) KaTeX'e bırakılır.
function md(metin) {
  // \boxed{33} matematik sınırlayıcısı dışında kalırsa KaTeX işlemez; $ içermeyen satırlarda sar
  metin = String(metin ?? "").split("\n")
    .map((s) => (s.includes("$") ? s : s.replace(/\\boxed\{([^{}]*)\}/g, "\\(\\boxed{$1}\\)"))).join("\n");
  return kacis(metin)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br>");
}
function matematik(kok) {
  if (window.renderMathInElement) {
    renderMathInElement(kok, {
      delimiters: [
        { left: "$$", right: "$$", display: true }, { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false },
      ],
      throwOnError: false,
    });
  }
}
async function api(yol, secenekler = {}) {
  const yanit = await fetch(yol, { headers: { "Content-Type": "application/json" }, ...secenekler });
  if (!yanit.ok) {
    let mesaj = `${yanit.status}`;
    try { mesaj = (await yanit.json()).detail || mesaj; } catch (_) { /* metin değil */ }
    throw new Error(mesaj);
  }
  return yanit.json();
}
function sayac(el) {
  const bas = performance.now();
  const id = setInterval(() => { el.textContent = `${((performance.now() - bas) / 1000).toFixed(0)} sn…`; }, 500);
  return () => { clearInterval(id); el.textContent = ""; };
}
function yukleniyor(el, metin) {
  el.innerHTML = `<div class="sonuc-kart"><div class="yukleniyor"><div class="donen"></div>${kacis(metin)}</div></div>`;
}

// ---------- Başlangıç ----------
async function baslat() {
  try {
    const { modeller, varsayilan } = await api("/api/modeller");
    durum.modeller = modeller;
    const d = $("#ollama-durum");
    d.className = "durum " + (modeller.length ? "acik" : "kapali");
    d.lastElementChild.textContent = modeller.length ? `Ollama açık · ${modeller.length} model` : "Ollama'ya ulaşılamadı";
    const secenekler = (modeller.length ? modeller : [varsayilan]).map((m) => `<option>${kacis(m)}</option>`).join("");
    for (const id of ["#model", "#k-model-a", "#k-model-b"]) {
      $(id).innerHTML = secenekler;
      if (modeller.includes(varsayilan)) $(id).value = varsayilan;
    }
  } catch (e) {
    $("#ollama-durum").className = "durum kapali";
    $("#ollama-durum").lastElementChild.textContent = "Sunucuya ulaşılamadı";
  }
  durum.yontemler = await api("/api/yontemler");
  $("#yontemler").innerHTML = durum.yontemler.map((y) =>
    `<button class="yontem${y.ad === durum.yontem ? " secili" : ""}" data-yontem="${y.ad}" role="radio">
       <b>${kacis(y.baslik)} <code>${y.ad}</code></b><span>${kacis(y.aciklama)}</span></button>`).join("");
  const yontemSecenek = durum.yontemler.map((y) => `<option value="${y.ad}">${kacis(y.baslik)} (${y.ad})</option>`).join("");
  $("#k-yontem-a").innerHTML = yontemSecenek; $("#k-yontem-a").value = "pal_dogrulama";
  $("#k-yontem-b").innerHTML = yontemSecenek; $("#k-yontem-b").value = "zero_shot";
}

// ---------- Sonuç kartı ----------
function sonucKarti(s, kompakt = false) {
  const rozetler = [];
  if (s.dogru_mu === true) rozetler.push(`<span class="rozet iyi">✓ Doğru</span>`);
  if (s.dogru_mu === false) rozetler.push(`<span class="rozet kotu">✗ Yanlış</span>`);
  if (s.guven && GUVEN[s.guven]) {
    const [sinif, ad] = GUVEN[s.guven];
    rozetler.push(`<span class="rozet ${sinif}">${ad}${s.guven_skoru != null ? ` · ${Number(s.guven_skoru).toFixed(2)}` : ""}</span>`);
  }
  const cevap = s.tanimsiz
    ? `<div class="cevap tanimsiz">Bu soru çözülemez</div>`
    : `<div class="cevap">${s.tahmin == null ? "—" : sayi(s.tahmin)}</div>`;
  let h = `<div class="sonuc-kart"><div class="sonuc-ust"><div><div class="cevap-etiket">Cevap</div>${cevap}`;
  if (s.dogru_cevap != null) h += `<div class="soluk">Doğru cevap: ${sayi(s.dogru_cevap)}</div>`;
  if (s.beklenen === "tanimsiz") h += `<div class="soluk">Beklenen: soru çözülemez (tuzak soru)</div>`;
  h += `</div><div class="rozetler">${rozetler.join("")}</div></div>`;
  h += `<div class="meta"><span>⏱ ${Number(s.sure_sn || 0).toFixed(1)} sn</span><span>Üretilen token: ${s.token ?? 0}</span>`;
  if (s.girdi_token) h += `<span>Girdi token: ${s.girdi_token}</span>`;
  if (s.duzeltme) h += `<span>Kod bir kez düzeltildi</span>`;
  if (s.cot_model) h += `<span>Çapraz: ${kacis(s.cot_model)} + ${kacis(s.pal_model)}</span>`;
  h += `</div>`;

  if (s.hata) h += `<div class="uyari kotu">Model hatası: ${kacis(s.hata)}</div>`;
  if (s.on_kontrol) h += `<div class="uyari orta">${kacis(s.on_kontrol)} <small>(model çağrılmadan kural tabanlı ön kontrolle bulundu)</small></div>`;
  else if (s.tanimsiz) h += `<div class="uyari orta">Model bu sorunun eksik, çelişkili ya da tanımsız olduğunu söyledi. Gerekçe aşağıdaki çözümde.</div>`;
  if (s.guven === "dusuk" && !s.tanimsiz) h += `<div class="uyari kotu"><b>Emin değilim.</b> Bağımsız kontroller bu cevabı doğrulayamadı; elle kontrol etmeniz önerilir.</div>`;
  if (s.hata || s.on_kontrol || s.tanimsiz || s.guven === "dusuk") h += `<div style="height:14px"></div>`;

  if ("cot_cevap" in s) {
    const isaret = (v) => (v == null ? "—" : v ? "✓" : "✗");
    const cevapYaz = (v, t) => (t ? "Tanımsız" : v == null ? "—" : sayi(v));
    h += `<div class="dogrulama">
      <div><small>Adım adım çözüm (CoT)</small><b>${cevapYaz(s.cot_cevap, s.cot_tanimsiz)}</b></div>
      <div><small>Kod (PAL)</small><b>${cevapYaz(s.pal_cevap, s.pal_tanimsiz)}</b></div>
      <div><small>Uzlaşma</small><b>${isaret(s.uzlasma)}</b></div>
      <div><small>Yerine koyma</small><b>${isaret(s.yerine_koyma)}</b></div></div>`;
  }
  if (s.oy_dagilimi) {
    h += `<div class="bolum"><h3>Oylar</h3>${Object.entries(s.oy_dagilimi).map(([c, o]) => `<span class="rozet notr">${kacis(c)}: ${o} oy</span>`).join(" ")}</div>`;
  }
  if (s.adimlar && s.adimlar.length) {
    h += `<div class="bolum"><h3>Çözüm adımları</h3><ol class="adimlar">${s.adimlar.map((a) => `<li>${md(a)}</li>`).join("")}</ol></div>`;
  }
  if (s.ara_degerler && s.ara_degerler.length) {
    h += `<div class="bolum"><h3>Kodun hesapladığı ara değerler</h3>
      <p class="soluk" style="margin:0 0 8px;font-size:13px">Bunlar modelin anlatımı değil, bilgisayarın kodu çalıştırarak bulduğu değerlerdir.</p>
      <div class="tablo-kutu"><table><tr><th>Değişken</th><th class="sayi">Değer</th></tr>
      ${s.ara_degerler.map(([a, d]) => `<tr><td><code>${kacis(a)}</code></td><td class="sayi">${kacis(d)}</td></tr>`).join("")}</table></div></div>`;
  }
  if (s.kod) {
    h += `<div class="bolum"><h3>Çalıştırılan kod</h3><pre><code>${kacis(s.kod)}</code></pre>`;
    if (s.kod_hatasi) h += `<div class="uyari kotu" style="margin:10px 0 0">Kod hatası: ${kacis(s.kod_hatasi)}</div>`;
    else if (s.kod_ciktisi) h += `<details><summary>Kod çıktısı</summary><pre>${kacis(s.kod_ciktisi)}</pre></details>`;
    h += `</div>`;
  }
  if (!kompakt && !s.on_kontrol && !s.hata) {
    h += `<div class="bolum aciklama-bolum"><button class="ikincil acikla-dugme">Sade dille açıkla</button>
      <span class="soluk" style="font-size:12.5px;margin-left:8px">Modele ek bir istek gönderir (birkaç saniye).</span>
      <div class="aciklama-sonuc"></div></div>`;
  }
  if (s.ham_cikti && !s.on_kontrol) h += `<div class="bolum"><details><summary>Modelin ham çıktısı</summary><pre>${kacis(s.ham_cikti)}</pre></details></div>`;
  return h + `</div>`;
}

function sonucuGoster(kap, s, soru, model, kompakt = false) {
  kap.innerHTML = sonucKarti(s, kompakt);
  matematik(kap);
  const dugme = kap.querySelector(".acikla-dugme");
  if (!dugme) return;
  dugme.addEventListener("click", async () => {
    const hedef = kap.querySelector(".aciklama-sonuc");
    dugme.disabled = true;
    hedef.innerHTML = `<div class="yukleniyor"><div class="donen"></div>Açıklama hazırlanıyor…</div>`;
    try {
      const a = await api("/api/acikla", { method: "POST", body: JSON.stringify({ model, soru, sonuc: s }) });
      const uyari = s.guven === "dusuk" ? `<div class="uyari kotu" style="margin:10px 0 0">Bu cevabın güveni düşük: açıklama yanlış bir çözümü de anlatıyor olabilir.</div>` : "";
      hedef.innerHTML = a.hata ? `<div class="uyari kotu" style="margin:10px 0 0">${kacis(a.hata)}</div>`
        : `${uyari}<div class="aciklama-metin" style="margin-top:10px">${md(a.metin)}</div>`;
      matematik(hedef);
    } catch (e) {
      hedef.innerHTML = `<div class="uyari kotu" style="margin:10px 0 0">${kacis(e.message)}</div>`;
    } finally { dugme.disabled = false; }
  });
}

// ---------- Soru çöz ----------
async function coz() {
  const soru = $("#soru").value.trim();
  if (!soru) return $("#soru").focus();
  const model = $("#model").value;
  const ornek = durum.testOrnegi && durum.testOrnegi.soru === soru ? durum.testOrnegi : null;
  const dugme = $("#coz-dugme");
  dugme.disabled = true;
  const dur = sayac($("#coz-sayac"));
  yukleniyor($("#sonuc"), `${model} · ${durum.yontem} çözüyor… (ilk soruda model yüklenirken 1 dakikayı bulabilir)`);
  try {
    const s = await api("/api/coz", {
      method: "POST",
      body: JSON.stringify({ model, yontem: durum.yontem, soru, sicaklik: Number($("#sicaklik").value),
        ornek_id: ornek?.id, veri: ornek?.veri }),
    });
    sonucuGoster($("#sonuc"), s, soru, model);
  } catch (e) {
    $("#sonuc").innerHTML = `<div class="sonuc-kart"><div class="uyari kotu" style="margin:16px">${kacis(e.message)}</div></div>`;
  } finally { dugme.disabled = false; dur(); }
}

const TUR_ADLARI = { sozel: "Sözel", denklem: "Denklem", fonksiyon: "Fonksiyon", sayilar: "Sayılar", tuzak: "Tuzak" };

// Seçilen setin zorluk seviyeleri (ana sette Kolay/Orta/Zor, v2'de 1–5) ve konuları filtrelere yüklenir
async function veriBilgisiYukle() {
  const veri = $("#test-veri").value;
  try {
    const b = await api(`/api/veri-bilgisi?veri=${veri}`);
    $("#test-zorluk").innerHTML = `<option value="">Her zorluk</option>` +
      b.zorluklar.map((z) => `<option value="${z.deger}">${kacis(z.ad)}</option>`).join("");
    $("#test-tur").innerHTML = `<option value="">Her konu</option>` +
      b.turler.map((t) => `<option value="${t}">${kacis(TUR_ADLARI[t] || t)}</option>`).join("");
  } catch (e) {  // set henüz oluşturulmamış olabilir (ör. ana set)
    $("#test-zorluk").innerHTML = `<option value="">Her zorluk</option>`;
    $("#test-tur").innerHTML = `<option value="">Her konu</option>`;
  }
}

async function testSorusuGetir() {
  const veri = $("#test-veri").value;
  const zorluk = $("#test-zorluk").value;
  const tur = $("#test-tur").value;
  try {
    const q = await api(`/api/test-sorusu?veri=${veri}${zorluk ? `&zorluk=${zorluk}` : ""}${tur ? `&tur=${tur}` : ""}`);
    durum.testOrnegi = q;
    $("#soru").value = q.soru;
    const bilgi = $("#soru-bilgi");
    bilgi.classList.remove("gizli");
    const zorlukMetni = q.zorluk_etiket ? ` · ${kacis(q.zorluk_etiket)}` : (q.zorluk ? ` · zorluk ${q.zorluk}` : "");
    bilgi.innerHTML = `<b>${kacis(q.id)}</b> · ${kacis(TUR_ADLARI[q.alt_tur || q.tur] || q.alt_tur || q.tur)}${zorlukMetni} · ${kacis(q.yazim)}`
      + ` · doğru cevap çözümden sonra gösterilir`;
  } catch (e) { alert(e.message); }
}

// ---------- Karşılaştır ----------
async function karsilastir() {
  const soru = $("#k-soru").value.trim();
  if (!soru) return;
  const dugme = $("#k-dugme");
  dugme.disabled = true;
  const dur = sayac($("#k-sayac"));
  for (const taraf of ["a", "b"]) {
    const model = $(`#k-model-${taraf}`).value, yontem = $(`#k-yontem-${taraf}`).value;
    const kap = $(`#k-sonuc-${taraf}`);
    yukleniyor(kap, `${model} · ${yontem} çözüyor…`);
    try {  // sıralı: tek GPU'da paralel istek hızlandırmaz
      const s = await api("/api/coz", { method: "POST", body: JSON.stringify({ model, yontem, soru }) });
      sonucuGoster(kap, s, soru, model, true);
      kap.insertAdjacentHTML("afterbegin", `<h3>${kacis(model)} · ${kacis(yontem)}</h3>`);
    } catch (e) { kap.innerHTML = `<div class="uyari kotu">${kacis(e.message)}</div>`; }
  }
  dugme.disabled = false; dur();
}

// ---------- Sonuçlar ----------
function tabloHtml(satirlar, sutunlar) {
  if (!satirlar.length) return `<p class="soluk">Veri yok.</p>`;
  sutunlar = sutunlar || Object.keys(satirlar[0]);
  const sayisal = (v) => typeof v === "number";
  return `<div class="tablo-kutu"><table><tr>${sutunlar.map((c) => `<th>${kacis(c)}</th>`).join("")}</tr>${
    satirlar.map((r) => `<tr>${sutunlar.map((c) => `<td class="${sayisal(r[c]) ? "sayi" : ""}">${sayisal(r[c]) ? sayi(r[c]) : kacis(r[c] ?? "—")}</td>`).join("")}</tr>`).join("")
  }</table></div>`;
}
function isiRengi(yuzde) {
  if (yuzde == null) return "";
  const t = Math.max(0, Math.min(1, yuzde / 100));
  return `background: hsl(${Math.round(t * 120)}, 65%, ${document.body && matchMedia("(prefers-color-scheme: dark)").matches ? 28 : 85}%)`;
}
function zorlukTablosu(model_ozeti) {
  if (!model_ozeti.length) return "";
  const zorluklar = [...new Set(model_ozeti.map((r) => r.zorluk))].sort();
  const zAdi = (z) => (model_ozeti.find((r) => r.zorluk === z && r.zorluk_etiket) || {}).zorluk_etiket || `Zorluk ${z}`;
  const anahtar = (r) => `${r.model}|${r.yontem}`;
  const satirlar = [...new Set(model_ozeti.map(anahtar))];
  const bul = (k, z) => model_ozeti.find((r) => anahtar(r) === k && r.zorluk === z);
  return `<div class="panel"><h2>Zorluk seviyesine göre doğruluk</h2>
    <p class="soluk" style="margin-top:-6px;font-size:13px">Hücre: doğruluk % (doğru/soru sayısı · toplam süre). 1 = en kolay, 5 = en zor.</p>
    <div class="tablo-kutu"><table><tr><th>Model</th><th>Yöntem</th>${zorluklar.map((z) => `<th class="sayi">${kacis(zAdi(z))}</th>`).join("")}</tr>
    ${satirlar.map((k) => { const [m, y] = k.split("|"); return `<tr><td>${kacis(m)}</td><td>${kacis(y)}</td>${zorluklar.map((z) => {
      const r = bul(k, z); return r ? `<td class="isi" style="${isiRengi(r.dogruluk)}" title="${r.dogru}/${r.n} doğru · ${r.toplam_sure_dk} dk">${r.dogruluk}%<br><small>${r.dogru}/${r.n} · ${r.toplam_sure_dk} dk</small></td>` : "<td>—</td>";
    }).join("")}</tr>`; }).join("")}</table></div></div>`;
}
function soruGezgini(matris) {
  if (!matris.length) return "";
  const dogruSutunlari = Object.keys(matris[0]).filter((c) => c.endsWith(" doğru"));
  const zorluklar = [...new Set(matris.map((r) => r.zorluk).filter((z) => z != null))].sort();
  const tipler = [...new Set(matris.map((r) => r.alt_tur ?? r.tur).filter(Boolean))].sort();
  const zAdi = (z) => (matris.find((r) => r.zorluk === z && r.zorluk_etiket) || {}).zorluk_etiket || z;
  return `<div class="panel"><h2>Soru gezgini</h2>
    <p class="soluk" style="margin-top:-6px;font-size:13px">Her satır bir soru; ✓ doğru, ✗ yanlış. "Çözen" kaç model/yöntemin doğru bildiğidir.</p>
    <div class="filtreler"><select id="g-zorluk"><option value="">Her zorluk</option>${zorluklar.map((z) => `<option value="${z}">${kacis(zAdi(z))}</option>`).join("")}</select>
    <select id="g-tip"><option value="">Her tip</option>${tipler.map((t) => `<option>${kacis(t)}</option>`).join("")}</select></div>
    <div class="tablo-kutu" id="g-tablo"></div></div>`;
  // tablo, filtre olaylarıyla soruGezginiCiz tarafından doldurulur
}
function soruGezginiCiz(matris) {
  const z = $("#g-zorluk")?.value, t = $("#g-tip")?.value;
  const dogruSutunlari = Object.keys(matris[0]).filter((c) => c.endsWith(" doğru"));
  const satirlar = matris.filter((r) => (!z || String(r.zorluk) === z) && (!t || (r.alt_tur ?? r.tur) === t));
  $("#g-tablo").innerHTML = `<table><tr><th>ID</th><th>Zorluk</th><th>Tip</th><th>Soru</th><th class="sayi">Doğru cevap</th>${
    dogruSutunlari.map((c) => `<th>${kacis(c.replace(" doğru", ""))}</th>`).join("")}<th class="sayi">Çözen</th></tr>${
    satirlar.map((r) => `<tr><td>${kacis(r.id)}</td><td>${kacis(r.zorluk_etiket ?? r.zorluk ?? "—")}</td><td>${kacis(r.alt_tur ?? r.tur ?? "")}</td>
      <td class="soru-metni">${kacis(r.soru)}</td><td class="sayi">${sayi(r.dogru_cevap)}</td>${
      dogruSutunlari.map((c) => r[c] === 1 ? `<td class="isaret-iyi">✓</td>` : r[c] === 0 ? `<td class="isaret-kotu">✗</td>` : "<td>—</td>").join("")
      }<td class="sayi">${r["çözen_sayısı"] ?? ""}</td></tr>`).join("")}</table>`;
}

async function sonuclariYukle() {
  const klasor = $("#s-klasor").value;
  const kap = $("#s-icerik");
  yukleniyor(kap, "Sonuçlar hesaplanıyor…");
  $("#s-excel").href = `/api/excel?klasor=${encodeURIComponent(klasor)}`;
  try {
    const v = await api(`/api/sonuclar?klasor=${encodeURIComponent(klasor)}`);
    const enIyi = [...v.ozet].sort((a, b) => b.dogruluk - a.dogruluk)[0];
    let h = `<div class="istatistikler">
      <div class="istatistik"><b>${v.kayit}</b><span>kayıt</span></div>
      <div class="istatistik"><b>${v.soru}</b><span>soru</span></div>
      <div class="istatistik"><b>${v.modeller.length}</b><span>model</span></div>
      <div class="istatistik"><b>${enIyi ? enIyi.dogruluk + "%" : "—"}</b><span>en iyi: ${enIyi ? kacis(enIyi.model + " · " + enIyi.yontem) : "—"}</span></div></div>`;
    h += zorlukTablosu(v.model_ozeti);
    h += `<div class="panel"><h2>Grafikler</h2><div class="filtreler"><select id="s-grafik">${
      v.grafikler.map((g) => `<option value="${g}">${GRAFIK_ADLARI[g] || g}</option>`).join("")}</select></div>
      <div class="grafik-kutu" id="s-grafik-kutu"></div></div>`;
    h += `<div class="panel"><h2>Model × yöntem özeti</h2>${tabloHtml(v.ozet)}</div>`;
    if (v.tanimsiz_tespiti.length) h += `<div class="panel"><h2>Çözülemez soruları tanıma</h2>${tabloHtml(v.tanimsiz_tespiti)}</div>`;
    if (v.guven_gruplari.length) h += `<div class="panel"><h2>Güven etiketine göre doğruluk</h2>${tabloHtml(v.guven_gruplari)}</div>`;
    h += soruGezgini(v.soru_matrisi);
    if (v.supheli_etiketler.length) h += `<div class="panel"><h2>Veri kalitesi: etiketi şüpheli sorular</h2>
      <p class="soluk" style="margin-top:-6px;font-size:13px">Modellerin çoğunluğu aynı cevapta birleşip veri setindeki cevapla çelişiyor; elle inceleyin.</p>${tabloHtml(v.supheli_etiketler)}</div>`;
    kap.innerHTML = h;
    const grafikCiz = () => {
      const ad = $("#s-grafik").value;
      $("#s-grafik-kutu").innerHTML = `<img alt="${kacis(GRAFIK_ADLARI[ad] || ad)}" src="/api/grafik?ad=${ad}&klasor=${encodeURIComponent(klasor)}" onerror="this.outerHTML='<p class=soluk>Bu grafik için veri yok.</p>'">`;
    };
    $("#s-grafik").addEventListener("change", grafikCiz);
    grafikCiz();
    if (v.soru_matrisi.length) {
      soruGezginiCiz(v.soru_matrisi);
      $("#g-zorluk").addEventListener("change", () => soruGezginiCiz(v.soru_matrisi));
      $("#g-tip").addEventListener("change", () => soruGezginiCiz(v.soru_matrisi));
    }
  } catch (e) {
    kap.innerHTML = `<div class="panel"><p class="soluk">${kacis(e.message)}</p></div>`;
  }
}

async function klasorleriYukle() {
  const klasorler = await api("/api/sonuclar/klasorler");
  $("#s-klasor").innerHTML = klasorler.map((k) => `<option value="${kacis(k.ad)}">${kacis(k.ad)} (${k.kayit_dosyasi} dosya)</option>`).join("");
  if (!klasorler.length) { $("#s-icerik").innerHTML = `<div class="panel soluk">Henüz deney sonucu yok.</div>`; return; }
  sonuclariYukle();
}

// ---------- Olaylar ----------
document.addEventListener("click", (e) => {
  const y = e.target.closest(".yontem");
  if (y) {
    durum.yontem = y.dataset.yontem;
    document.querySelectorAll(".yontem").forEach((b) => b.classList.toggle("secili", b === y));
  }
  const cip = e.target.closest(".cip");
  if (cip) { $("#soru").value = cip.dataset.ornek; durum.testOrnegi = null; $("#soru-bilgi").classList.add("gizli"); }
  const sekme = e.target.closest(".sekme");
  if (sekme) {
    document.querySelectorAll(".sekme").forEach((b) => b.classList.toggle("etkin", b === sekme));
    document.querySelectorAll(".sekme-icerik").forEach((s) => s.classList.toggle("etkin", s.id === sekme.dataset.sekme));
    if (sekme.dataset.sekme === "sonuclar" && !$("#s-klasor").options.length) klasorleriYukle();
  }
});
$("#sicaklik").addEventListener("input", (e) => { $("#sicaklik-deger").textContent = Number(e.target.value).toFixed(1); });
$("#coz-dugme").addEventListener("click", coz);
$("#soru").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) coz(); });
$("#test-getir").addEventListener("click", testSorusuGetir);
$("#test-veri").addEventListener("change", veriBilgisiYukle);
$("#k-dugme").addEventListener("click", karsilastir);
$("#s-yenile").addEventListener("click", sonuclariYukle);
$("#s-klasor").addEventListener("change", sonuclariYukle);
baslat();
veriBilgisiYukle();
