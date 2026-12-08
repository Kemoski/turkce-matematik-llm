// Türkçe Matematik Çözücü — ön yüz. Tüm hesap /api/* uç noktalarında (api/sunucu.py) yapılır.
"use strict";

const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => [...k.querySelectorAll(s)];
const durum = { yontem: "pal_dogrulama", dil: "tr", yontemler: [], modeller: [], testOrnegi: null, dilVerisi: null, dilHedef: "en" };
const GUVEN = { yuksek: ["iyi", "Yüksek güven"], orta: ["orta", "Orta güven"], dusuk: ["kotu", "Düşük güven"] };
const GRAFIK_ADLARI = {
  konu_zorluk: "Konu × zorluk", zorluk_egrisi: "Zorluğa göre doğruluk", dogruluk_cubuk: "Yöntem × model doğruluk",
  kirilim_alt_tur: "Soru tipine göre", kirilim_tur: "Soru türüne göre", kirilim_yazim: "Yazım biçimine göre",
  guven_dogruluk: "Güven etiketine göre", kalibrasyon: "Kalibrasyon", soru_haritasi: "Soru bazında harita",
  sure_dogruluk: "Süre – doğruluk", sure_dagilimi: "Süre dağılımı", token: "Ortalama token",
};
const YONTEM_ADLARI = { zero_shot: "Doğrudan cevap", cot: "Düşünce zinciri", cot_sc: "Öz-tutarlılık", pal: "Programla çözme", pal_dogrulama: "PAL + doğrulama" };
const TUR_ADLARI = { sozel: "Sözel", denklem: "Denklem", fonksiyon: "Fonksiyon", sayilar: "Sayılar", tuzak: "Tuzak" };
const hareketAz = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
      delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }],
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
  const id = setInterval(() => { el.textContent = `${((performance.now() - bas) / 1000).toFixed(0)} sn`; }, 250);
  return () => { clearInterval(id); el.textContent = ""; };
}
function yukleniyor(el, metin) {
  el.innerHTML = `<div class="kart sonuc-kart giris"><div class="yukleniyor">
    <div class="yuk-baslik"><span class="noktalar"><span></span><span></span><span></span></span>${kacis(metin)}<span class="sayac soluk"></span></div>
    <div class="iskelet genis"></div><div class="iskelet" style="width:92%"></div><div class="iskelet" style="width:76%"></div><div class="iskelet" style="width:84%"></div>
  </div></div>`;
  return sayac(el.querySelector(".sayac"));
}
function oku(anahtar) { try { return localStorage.getItem(anahtar); } catch (_) { return null; } }
function yaz(anahtar, deger) { try { localStorage.setItem(anahtar, deger); } catch (_) { /* gizli pencere */ } }

// Cevabı sayarak göster (tam sayı ve ondalıklar için)
function sayarakGoster(el, hedef) {
  const n = Number(hedef);
  if (!Number.isFinite(n) || hareketAz || Math.abs(n) > 1e9) { el.textContent = sayi(hedef); return; }
  const ondalik = Number.isInteger(n) ? 0 : Math.min(4, (String(n).split(".")[1] || "").length);
  const bas = performance.now(), sure = 700;
  const adim = (t) => {
    const p = Math.min(1, (t - bas) / sure), e = 1 - Math.pow(1 - p, 3);
    el.textContent = (n * e).toLocaleString("tr-TR", { minimumFractionDigits: p < 1 ? 0 : 0, maximumFractionDigits: ondalik });
    if (p < 1) requestAnimationFrame(adim); else el.textContent = sayi(hedef);
  };
  requestAnimationFrame(adim);
}

// ---------- Tema ----------
function temaUygula(tema) {
  document.documentElement.dataset.tema = tema;
  $("#tema-dugme").setAttribute("aria-label", tema === "koyu" ? "Açık moda geç" : "Karanlık moda geç");
  yaz("tema", tema);
}
function temaDegistir(olay) {
  const yeni = document.documentElement.dataset.tema === "koyu" ? "acik" : "koyu";
  if (!document.startViewTransition || hareketAz) return temaUygula(yeni);
  const r = $("#tema-dugme").getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const yaricap = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const kok = document.documentElement.style;
  kok.setProperty("--tema-x", `${x}px`); kok.setProperty("--tema-y", `${y}px`); kok.setProperty("--tema-r", `${yaricap}px`);
  document.startViewTransition(() => temaUygula(yeni));
}

// ---------- Sekmeler ----------
function gostergeyiTasi() {
  const etkin = $(".sekme.etkin"), g = $(".sekme-gosterge");
  if (!etkin || !g) return;
  g.style.width = `${etkin.offsetWidth}px`;
  g.style.transform = `translateX(${etkin.offsetLeft}px)`;
}
function sekmeAc(ad) {
  $$(".sekme").forEach((b) => { const e = b.dataset.sekme === ad; b.classList.toggle("etkin", e); b.setAttribute("aria-selected", e); });
  $$(".sekme-icerik").forEach((s) => {
    const e = s.id === ad;
    s.classList.toggle("etkin", e);
    if (e) $$(".giris", s).forEach((el) => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
  });
  gostergeyiTasi();
  history.replaceState(null, "", `#${ad}`);
  if (ad === "sonuclar" && !$("#s-klasor").options.length) klasorleriYukle();
  if (ad === "dil" && !durum.dilVerisi) dilYukle();
}

// ---------- Başlangıç ----------
async function baslat() {
  try {
    const { modeller, varsayilan } = await api("/api/modeller");
    durum.modeller = modeller;
    const d = $("#ollama-durum");
    d.className = "durum " + (modeller.length ? "acik" : "kapali");
    d.lastElementChild.textContent = modeller.length ? `${modeller.length} model hazır` : "Ollama kapalı";
    const secenekler = (modeller.length ? modeller : [varsayilan]).map((m) => `<option>${kacis(m)}</option>`).join("");
    for (const id of ["#model", "#k-model-a", "#k-model-b"]) {
      $(id).innerHTML = secenekler;
      const kayitli = oku("model");
      $(id).value = id === "#model" && kayitli && modeller.includes(kayitli) ? kayitli : (modeller.includes(varsayilan) ? varsayilan : $(id).value);
    }
  } catch (_) {
    $("#ollama-durum").className = "durum kapali";
    $("#ollama-durum").lastElementChild.textContent = "Sunucuya ulaşılamadı";
  }
  durum.yontemler = await api("/api/yontemler");
  durum.yontem = oku("yontem") || durum.yontem;
  $("#yontemler").innerHTML = durum.yontemler.map((y) =>
    `<button class="yontem${y.ad === durum.yontem ? " secili" : ""}" data-yontem="${y.ad}" role="radio" aria-checked="${y.ad === durum.yontem}">
       <b>${kacis(y.baslik)}</b><code>${y.ad}</code><span>${kacis(y.aciklama)}</span></button>`).join("");
  const yontemSecenek = durum.yontemler.map((y) => `<option value="${y.ad}">${kacis(y.baslik)}</option>`).join("");
  $("#k-yontem-a").innerHTML = yontemSecenek; $("#k-yontem-a").value = "pal_dogrulama";
  $("#k-yontem-b").innerHTML = yontemSecenek; $("#k-yontem-b").value = "zero_shot";
}

// ---------- Sonuç kartı ----------
function akis(s) {
  const deger = (v, t) => (t ? "Tanımsız" : v == null ? "—" : sayi(v));
  const adim = (i, ikon, sinif, etiket, metin) =>
    `<div class="akis-adim" style="--i:${i}"><div class="akis-ikon ${sinif}">${ikon}</div><small>${etiket}</small><b>${metin}</b></div>`;
  const uz = s.uzlasma === true ? ["✓", "iyi", "Aynı cevap"] : s.uzlasma === false ? ["✗", "kotu", "Farklı"] : ["—", "", "—"];
  const g = GUVEN[s.guven] || ["", "—"];
  return `<div class="akis">
    ${adim(0, "1", "", "Adım adım çözüm", deger(s.cot_cevap, s.cot_tanimsiz))}
    ${adim(1, "2", s.kod_hatasi ? "orta" : "", "Python kodu", deger(s.pal_cevap, s.pal_tanimsiz))}
    ${adim(2, uz[0], uz[1], "Uzlaşma", uz[2])}
    ${adim(3, s.guven === "yuksek" ? "✓" : s.guven === "dusuk" ? "!" : "~", g[0], "Güven", g[1].replace(" güven", ""))}
  </div>`;
}

function sonucKarti(s, kompakt = false) {
  const rozetler = [];
  if (s.dogru_mu === true) rozetler.push(`<span class="rozet iyi" style="animation-delay:.25s">✓ Doğru</span>`);
  if (s.dogru_mu === false) rozetler.push(`<span class="rozet kotu" style="animation-delay:.25s">✗ Yanlış</span>`);
  if (s.guven && GUVEN[s.guven]) {
    const [sinif, ad] = GUVEN[s.guven];
    rozetler.push(`<span class="rozet ${sinif}" style="animation-delay:.35s">${ad}${s.guven_skoru != null ? ` · ${Number(s.guven_skoru).toFixed(2)}` : ""}</span>`);
  }
  const cevap = s.tanimsiz ? `<div class="cevap tanimsiz">Bu soru çözülemez</div>`
    : `<div class="cevap" data-sayi="${s.tahmin ?? ""}">${s.tahmin == null ? "—" : sayi(s.tahmin)}</div>`;
  let h = `<div class="kart sonuc-kart giris"><div class="sonuc-ust"><div><div class="cevap-etiket">Cevap</div>${cevap}`;
  if (s.dogru_cevap != null) h += `<div class="dogru-cevap">Doğru cevap: <b>${sayi(s.dogru_cevap)}</b></div>`;
  if (s.beklenen === "tanimsiz") h += `<div class="dogru-cevap">Beklenen: soru çözülemez (tuzak soru)</div>`;
  h += `</div><div class="rozetler">${rozetler.join("")}</div></div>`;
  h += `<div class="meta"><span>${Number(s.sure_sn || 0).toFixed(1)} sn</span><span>${s.token ?? 0} token</span>`;
  if (s.duzeltme) h += `<span>Kod bir kez düzeltildi</span>`;
  if (s.cot_model) h += `<span>Çapraz: ${kacis(s.cot_model)} + ${kacis(s.pal_model)}</span>`;
  h += `</div>`;

  if (s.hata) h += `<div class="uyari kotu">Model hatası: ${kacis(s.hata)}</div>`;
  if (s.on_kontrol) h += `<div class="uyari orta">${kacis(s.on_kontrol)} <small>(model çağrılmadan kural tabanlı ön kontrolle bulundu)</small></div>`;
  else if (s.tanimsiz) h += `<div class="uyari orta">Model bu sorunun eksik, çelişkili ya da tanımsız olduğunu söyledi. Gerekçe aşağıdaki çözümde.</div>`;
  if (s.guven === "dusuk" && !s.tanimsiz) h += `<div class="uyari kotu"><b>Emin değilim.</b> İki bağımsız çözüm farklı cevap buldu; elle kontrol etmeniz önerilir.</div>`;
  if (s.hata || s.on_kontrol || s.tanimsiz || s.guven === "dusuk") h += `<div style="height:16px"></div>`;

  if ("cot_cevap" in s) h += akis(s);
  if (s.oy_dagilimi) {
    h += `<div class="bolum"><h3>Oylar</h3><div class="rozetler">${Object.entries(s.oy_dagilimi).map(([c, o]) => `<span class="rozet notr">${kacis(c)} · ${o} oy</span>`).join("")}</div></div>`;
  }
  if (s.adimlar && s.adimlar.length) {
    h += `<div class="bolum"><h3>Çözüm adımları</h3><ol class="adimlar">${s.adimlar.map((a, i) => `<li dir="auto" style="--i:${i}">${md(a)}</li>`).join("")}</ol></div>`;
  }
  if (s.ara_degerler && s.ara_degerler.length) {
    h += `<div class="bolum"><h3>Kodun hesapladığı ara değerler</h3>
      <div class="tablo-kutu"><table><thead><tr><th>Değişken</th><th class="sayi">Değer</th></tr></thead><tbody>
      ${s.ara_degerler.map(([a, d]) => `<tr><td><code>${kacis(a)}</code></td><td class="sayi">${kacis(d)}</td></tr>`).join("")}</tbody></table></div></div>`;
  }
  if (s.kod) {
    h += `<div class="bolum"><h3>Çalıştırılan kod</h3><div class="kod-kutu"><button class="kopyala">Kopyala</button><pre><code>${kacis(s.kod)}</code></pre></div>`;
    if (s.kod_hatasi) h += `<div class="uyari kotu" style="margin:12px 0 0">Kod hatası: ${kacis(s.kod_hatasi)}</div>`;
    else if (s.kod_ciktisi) h += `<details style="margin-top:12px"><summary>Kod çıktısı</summary><pre>${kacis(s.kod_ciktisi)}</pre></details>`;
    h += `</div>`;
  }
  if (!kompakt && !s.on_kontrol && !s.hata) {
    h += `<div class="bolum"><button class="ikincil acikla-dugme">Sade dille açıkla</button>
      <span class="soluk" style="font-size:12.5px;margin-left:10px">Modele ek bir istek gönderir.</span><div class="aciklama-sonuc"></div></div>`;
  }
  if (s.ham_cikti && !s.on_kontrol) h += `<div class="bolum"><details><summary>Modelin ham çıktısı</summary><pre dir="auto">${kacis(s.ham_cikti)}</pre></details></div>`;
  return h + `</div>`;
}

function sonucuGoster(kap, s, soru, model, kompakt = false, baslik = "") {
  kap.innerHTML = (baslik ? `<div class="k-baslik">${baslik}</div>` : "") + sonucKarti(s, kompakt);
  matematik(kap);
  const c = $(".cevap[data-sayi]", kap);
  if (c && c.dataset.sayi !== "") sayarakGoster(c, c.dataset.sayi);
  $$(".kopyala", kap).forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(s.kod); b.textContent = "Kopyalandı"; setTimeout(() => (b.textContent = "Kopyala"), 1400); } catch (_) { /* izin yok */ }
  }));
  const dugme = $(".acikla-dugme", kap);
  if (!dugme) return;
  dugme.addEventListener("click", async () => {
    const hedef = $(".aciklama-sonuc", kap);
    dugme.disabled = true;
    hedef.innerHTML = `<div class="yuk-baslik" style="margin:14px 0 0"><span class="noktalar"><span></span><span></span><span></span></span>Açıklama hazırlanıyor</div>`;
    try {
      const a = await api("/api/acikla", { method: "POST", body: JSON.stringify({ model, soru, sonuc: s }) });
      const uyari = s.guven === "dusuk" ? `<div class="uyari kotu" style="margin:12px 0 0">Bu cevabın güveni düşük: açıklama yanlış bir çözümü de anlatıyor olabilir.</div>` : "";
      hedef.innerHTML = a.hata ? `<div class="uyari kotu" style="margin:12px 0 0">${kacis(a.hata)}</div>` : `${uyari}<div class="aciklama-metin">${md(a.metin)}</div>`;
      matematik(hedef);
    } catch (e) {
      hedef.innerHTML = `<div class="uyari kotu" style="margin:12px 0 0">${kacis(e.message)}</div>`;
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
  const dur = yukleniyor($("#sonuc"), `${model} · ${YONTEM_ADLARI[durum.yontem] || durum.yontem} çözüyor`);
  $("#sonuc").scrollIntoView({ behavior: hareketAz ? "auto" : "smooth", block: "start" });
  try {
    const s = await api("/api/coz", {
      method: "POST",
      body: JSON.stringify({ model, yontem: durum.yontem, soru, dil: durum.dil, sicaklik: Number($("#sicaklik").value),
        ornek_id: ornek?.id, veri: ornek?.veri }),
    });
    dur();
    sonucuGoster($("#sonuc"), s, soru, model);
  } catch (e) {
    dur();
    $("#sonuc").innerHTML = `<div class="kart sonuc-kart giris"><div class="uyari kotu" style="margin:20px">${kacis(e.message)}</div></div>`;
  } finally { dugme.disabled = false; }
}

function dilSec(dil) {
  durum.dil = dil;
  $$("#dil-secim button").forEach((b) => { const e = b.dataset.dil === dil; b.classList.toggle("secili", e); b.setAttribute("aria-checked", e); });
}

async function veriBilgisiYukle() {
  const veri = $("#test-veri").value;
  const m = /^ana(?:_(en|ar|zh))?$/.exec(veri);
  if (m) dilSec(m[1] || "tr");
  try {
    const b = await api(`/api/veri-bilgisi?veri=${veri}`);
    $("#test-zorluk").innerHTML = `<option value="">Her zorluk</option>` + b.zorluklar.map((z) => `<option value="${z.deger}">${kacis(z.ad)}</option>`).join("");
    $("#test-tur").innerHTML = `<option value="">Her konu</option>` + b.turler.map((t) => `<option value="${t}">${kacis(TUR_ADLARI[t] || t)}</option>`).join("");
  } catch (_) {
    $("#test-zorluk").innerHTML = `<option value="">Her zorluk</option>`;
    $("#test-tur").innerHTML = `<option value="">Her konu</option>`;
  }
}

async function testSorusuGetir() {
  const veri = $("#test-veri").value, zorluk = $("#test-zorluk").value, tur = $("#test-tur").value;
  const bilgi = $("#soru-bilgi");
  try {
    const q = await api(`/api/test-sorusu?veri=${veri}${zorluk ? `&zorluk=${zorluk}` : ""}${tur ? `&tur=${tur}` : ""}`);
    durum.testOrnegi = q;
    $("#soru").value = q.soru;
    const zorlukMetni = q.zorluk_etiket ? ` · ${kacis(q.zorluk_etiket)}` : (q.zorluk ? ` · zorluk ${q.zorluk}` : "");
    bilgi.innerHTML = `<b>${kacis(q.id)}</b> · ${kacis(TUR_ADLARI[q.alt_tur || q.tur] || q.alt_tur || q.tur)}${zorlukMetni} · doğru cevap çözümden sonra gösterilir`;
  } catch (e) {
    bilgi.innerHTML = `<span style="color:var(--kotu)">${kacis(e.message)}</span>`;
  }
  bilgi.classList.remove("gizli");
  bilgi.classList.remove("giris"); void bilgi.offsetWidth; bilgi.classList.add("giris");
}

// ---------- Karşılaştır ----------
async function karsilastir() {
  const soru = $("#k-soru").value.trim();
  if (!soru) return;
  const dugme = $("#k-dugme");
  dugme.disabled = true;
  const dur = sayac($("#k-sayac"));
  for (const taraf of ["a", "b"]) {  // sıralı: tek GPU'da paralel istek hızlandırmaz
    const model = $(`#k-model-${taraf}`).value, yontem = $(`#k-yontem-${taraf}`).value;
    const kap = $(`#k-sonuc-${taraf}`);
    const durK = yukleniyor(kap, `${model} · ${YONTEM_ADLARI[yontem] || yontem}`);
    try {
      const s = await api("/api/coz", { method: "POST", body: JSON.stringify({ model, yontem, soru, dil: durum.dil }) });
      durK();
      sonucuGoster(kap, s, soru, model, true, `${taraf.toUpperCase()} · ${kacis(model)} · ${kacis(YONTEM_ADLARI[yontem] || yontem)}`);
    } catch (e) { durK(); kap.innerHTML = `<div class="uyari kotu">${kacis(e.message)}</div>`; }
  }
  dugme.disabled = false; dur();
}

// ---------- Sonuçlar ----------
function tabloHtml(satirlar, sutunlar, adlar = {}) {
  if (!satirlar.length) return `<p class="soluk">Veri yok.</p>`;
  sutunlar = sutunlar || Object.keys(satirlar[0]);
  const sayisal = (v) => typeof v === "number";
  return `<div class="tablo-kutu"><table><thead><tr>${sutunlar.map((c) => `<th>${kacis(adlar[c] || c)}</th>`).join("")}</tr></thead><tbody>${
    satirlar.map((r) => `<tr>${sutunlar.map((c) => `<td class="${sayisal(r[c]) ? "sayi" : ""}">${sayisal(r[c]) ? sayi(r[c]) : kacis(r[c] ?? "—")}</td>`).join("")}</tr>`).join("")
  }</tbody></table></div>`;
}
// Tek renkli ısı: doğruluk arttıkça hücre yazı rengine (açık temada siyaha) yaklaşır
function isi(yuzde) {
  if (yuzde == null) return ["", ""];
  const t = Math.max(0, Math.min(1, yuzde / 100));
  return [`background: color-mix(in srgb, var(--yazi) ${Math.round(6 + t * 82)}%, var(--zemin))`, t > 0.55 ? "koyu" : ""];
}
function zorlukTablosu(model_ozeti) {
  if (!model_ozeti.length) return "";
  const zorluklar = [...new Set(model_ozeti.map((r) => r.zorluk))].sort();
  const zAdi = (z) => (model_ozeti.find((r) => r.zorluk === z && r.zorluk_etiket) || {}).zorluk_etiket || `Zorluk ${z}`;
  const anahtar = (r) => `${r.model}|${r.yontem}`;
  const satirlar = [...new Set(model_ozeti.map(anahtar))];
  const bul = (k, z) => model_ozeti.find((r) => anahtar(r) === k && r.zorluk === z);
  return `<div class="kart panel giris" style="--i:2"><h3>Zorluk seviyesine göre doğruluk</h3>
    <p class="panel-aciklama">Hücre koyulaştıkça doğruluk artar. Üzerine gelince doğru/soru sayısı görünür.</p>
    <div class="tablo-kutu"><table><thead><tr><th>Model</th><th>Yöntem</th>${zorluklar.map((z) => `<th class="sayi">${kacis(zAdi(z))}</th>`).join("")}</tr></thead><tbody>
    ${satirlar.map((k) => { const [m, y] = k.split("|"); return `<tr><td>${kacis(m)}</td><td>${kacis(YONTEM_ADLARI[y] || y)}</td>${zorluklar.map((z) => {
      const r = bul(k, z); if (!r) return "<td>—</td>";
      const [stil, sinif] = isi(r.dogruluk);
      return `<td class="isi ${sinif}" style="${stil}" title="${r.dogru}/${r.n} doğru · ${r.toplam_sure_dk} dk">${r.dogruluk}%</td>`;
    }).join("")}</tr>`; }).join("")}</tbody></table></div></div>`;
}
function soruGezgini(matris) {
  if (!matris.length) return "";
  const zorluklar = [...new Set(matris.map((r) => r.zorluk).filter((z) => z != null))].sort();
  const tipler = [...new Set(matris.map((r) => r.alt_tur ?? r.tur).filter(Boolean))].sort();
  const zAdi = (z) => (matris.find((r) => r.zorluk === z && r.zorluk_etiket) || {}).zorluk_etiket || z;
  return `<div class="kart panel giris" style="--i:6"><h3>Soru gezgini</h3>
    <p class="panel-aciklama">Her satır bir soru; ✓ doğru, ✗ yanlış. “Çözen” kaç model/yöntemin doğru bildiğidir (ilk 500 soru).</p>
    <div class="filtreler"><select id="g-zorluk"><option value="">Her zorluk</option>${zorluklar.map((z) => `<option value="${z}">${kacis(zAdi(z))}</option>`).join("")}</select>
    <select id="g-tip"><option value="">Her konu</option>${tipler.map((t) => `<option value="${kacis(t)}">${kacis(TUR_ADLARI[t] || t)}</option>`).join("")}</select></div>
    <div class="tablo-kutu" id="g-tablo"></div></div>`;
}
function soruGezginiCiz(matris) {
  const z = $("#g-zorluk")?.value, t = $("#g-tip")?.value;
  const sutunlar = Object.keys(matris[0]).filter((c) => c.endsWith(" doğru"));
  const satirlar = matris.filter((r) => (!z || String(r.zorluk) === z) && (!t || (r.alt_tur ?? r.tur) === t));
  $("#g-tablo").innerHTML = `<table><thead><tr><th>ID</th><th>Zorluk</th><th>Konu</th><th>Soru</th><th class="sayi">Cevap</th>${
    sutunlar.map((c) => `<th>${kacis(c.replace(" doğru", ""))}</th>`).join("")}<th class="sayi">Çözen</th></tr></thead><tbody>${
    satirlar.map((r) => `<tr><td>${kacis(r.id)}</td><td>${kacis(r.zorluk_etiket ?? r.zorluk ?? "—")}</td><td>${kacis(TUR_ADLARI[r.alt_tur ?? r.tur] || r.alt_tur || r.tur || "")}</td>
      <td class="soru-metni">${kacis(r.soru)}</td><td class="sayi">${sayi(r.dogru_cevap)}</td>${
      sutunlar.map((c) => r[c] === 1 ? `<td class="isaret-iyi">✓</td>` : r[c] === 0 ? `<td class="isaret-kotu">✗</td>` : "<td>—</td>").join("")
      }<td class="sayi">${r["çözen_sayısı"] ?? ""}</td></tr>`).join("")}</tbody></table>`;
}

async function sonuclariYukle() {
  const klasor = $("#s-klasor").value;
  const kap = $("#s-icerik");
  const dur = yukleniyor(kap, "Sonuçlar hesaplanıyor");
  $("#s-excel").href = `/api/excel?klasor=${encodeURIComponent(klasor)}`;
  try {
    const v = await api(`/api/sonuclar?klasor=${encodeURIComponent(klasor)}`);
    dur();
    if (klasor !== $("#s-klasor").value) return;  // bu arada başka deney seçildi: eski yanıtı gösterme
    const enIyi = [...v.ozet].sort((a, b) => b.dogruluk - a.dogruluk)[0];
    let h = `<div class="istatistikler">
      <div class="kart istatistik giris" style="--i:0"><b data-say="${v.kayit}">${v.kayit}</b><span>çözüm kaydı</span></div>
      <div class="kart istatistik giris" style="--i:1"><b data-say="${v.soru}">${v.soru}</b><span>soru</span></div>
      <div class="kart istatistik giris" style="--i:2"><b data-say="${v.modeller.length}">${v.modeller.length}</b><span>model</span></div>
      <div class="kart istatistik giris" style="--i:3"><b>${enIyi ? sayi(enIyi.dogruluk) + "%" : "—"}</b><span>en iyi: ${enIyi ? kacis(enIyi.model + " · " + (YONTEM_ADLARI[enIyi.yontem] || enIyi.yontem)) : "—"}</span></div></div>`;
    h += zorlukTablosu(v.model_ozeti);
    h += `<div class="kart panel giris" style="--i:3"><h3>Grafikler</h3><div class="filtreler"><select id="s-grafik">${
      v.grafikler.map((g) => `<option value="${g}">${GRAFIK_ADLARI[g] || g}</option>`).join("")}</select></div>
      <div class="grafik-kutu" id="s-grafik-kutu"></div></div>`;
    const ozetAd = { model: "Model", yontem: "Yöntem", n: "Soru", dogru: "Doğru", dogruluk: "Doğruluk %", ga_alt: "GA alt", ga_ust: "GA üst",
      ort_sure_sn: "Süre (sn)", ort_token: "Token", kod_hata_orani: "Kod hatası %", dongu: "Döngü", dongu_orani: "Döngü %" };
    h += `<div class="kart panel giris" style="--i:4"><h3>Model × yöntem özeti</h3>${tabloHtml(v.ozet, null, ozetAd)}</div>`;
    if (v.guven_gruplari.length) h += `<div class="kart panel giris" style="--i:5"><h3>Güven etiketine göre doğruluk</h3>${tabloHtml(v.guven_gruplari)}</div>`;
    if (v.tanimsiz_tespiti.length) h += `<div class="kart panel giris" style="--i:5"><h3>Çözülemez soruları tanıma</h3>${tabloHtml(v.tanimsiz_tespiti)}</div>`;
    h += soruGezgini(v.soru_matrisi);
    if (v.supheli_etiketler.length) h += `<div class="kart panel giris" style="--i:7"><h3>Etiketi şüpheli sorular</h3>
      <p class="panel-aciklama">Modellerin çoğunluğu aynı cevapta birleşip veri setindeki cevapla çelişiyor; elle inceleyin.</p>${tabloHtml(v.supheli_etiketler)}</div>`;
    kap.innerHTML = h;
    $$("[data-say]", kap).forEach((b) => sayarakGoster(b, b.dataset.say));
    const grafikCiz = () => {
      const ad = $("#s-grafik").value;
      $("#s-grafik-kutu").innerHTML = `<img alt="${kacis(GRAFIK_ADLARI[ad] || ad)}" src="/api/grafik?ad=${ad}&klasor=${encodeURIComponent(klasor)}" onerror="this.outerHTML='<p style=&quot;color:#8a8a8a&quot;>Bu grafik için veri yok.</p>'">`;
    };
    $("#s-grafik").addEventListener("change", grafikCiz);
    grafikCiz();
    if (v.soru_matrisi.length) {
      soruGezginiCiz(v.soru_matrisi);
      $("#g-zorluk").addEventListener("change", () => soruGezginiCiz(v.soru_matrisi));
      $("#g-tip").addEventListener("change", () => soruGezginiCiz(v.soru_matrisi));
    }
  } catch (e) {
    dur();
    if (klasor !== $("#s-klasor").value) return;
    kap.innerHTML = `<div class="kart giris"><p class="soluk">${kacis(e.message)}</p></div>`;
  }
}

async function klasorleriYukle() {
  const klasorler = await api("/api/sonuclar/klasorler");
  const ad = (k) => ({ results: "Pilot deney", ana: "Ana deney · Türkçe", ana_en: "Ana deney · İngilizce", ana_ar: "Ana deney · Arapça", ana_zh: "Ana deney · Çince", v2: "Zorluk deneyi (v2)" }[k.ad] || k.ad);
  $("#s-klasor").innerHTML = klasorler.map((k) => `<option value="${kacis(k.ad)}">${kacis(ad(k))}</option>`).join("");
  if (!klasorler.length) { $("#s-icerik").innerHTML = `<div class="kart soluk">Henüz deney sonucu yok.</div>`; return; }
  if (klasorler.some((k) => k.ad === "ana")) $("#s-klasor").value = "ana";  // asıl deney varsayılan
  sonuclariYukle();
}

// ---------- Türkçe ↔ başka dil ----------
const DIL_KISA = { en: "EN", ar: "AR", zh: "ZH" };
function farkHtml(f) {
  const n = Number(f);
  return `<span class="fark ${n > 0 ? "arti" : n < 0 ? "eksi" : ""}">${n > 0 ? "+" : ""}${sayi(n)}</span>`;
}
function dilCubuklari(yontem) {
  const v = durum.dilVerisi;
  const k = DIL_KISA[v.dil] || v.dil;
  const satirlar = v.ozet.filter((r) => r.yontem === yontem).sort((a, b) => b.hedef - a.hedef);
  return `<div class="cubuklar">${satirlar.map((r, i) => `<div class="cubuk-satir giris" style="--i:${i}">
      <div class="cubuk-ad">${kacis(r.model)}</div>
      <div class="cubuk-ikili">
        <div class="cubuk-cizgi"><div class="cubuk tr"><i data-w="${r.turkce}"></i></div><span>TR ${sayi(r.turkce)}%</span></div>
        <div class="cubuk-cizgi"><div class="cubuk en"><i data-w="${r.hedef}"></i></div><span>${k} ${sayi(r.hedef)}%</span></div>
      </div>${farkHtml(r.fark)}</div>`).join("")}</div>`;
}
function cubuklariBuyut(kap) {
  requestAnimationFrame(() => requestAnimationFrame(() => $$(".cubuk i", kap).forEach((i) => { i.style.width = `${i.dataset.w}%`; })));
}
function pivot(satirlar, sutunAd, sira) {
  const modeller = [...new Set(satirlar.map((r) => r.model))];
  return `<div class="tablo-kutu"><table><thead><tr><th>Model</th>${sira.map((s) => `<th class="sayi">${kacis(s)}</th>`).join("")}</tr></thead><tbody>${
    modeller.map((m) => `<tr><td>${kacis(m)}</td>${sira.map((s) => {
      const r = satirlar.find((x) => x.model === m && x[sutunAd] === s);
      return r ? `<td class="sayi" title="TR ${r.turkce}% → ${r.hedef}% · p=${r.p}">${farkHtml(r.fark)}</td>` : "<td>—</td>";
    }).join("")}</tr>`).join("")}</tbody></table></div>`;
}
async function dilYukle() {
  const kap = $("#d-icerik");
  const hedef = durum.dilHedef, adi = { en: "İngilizce", ar: "Arapça", zh: "Çince" }[hedef];
  $("#d-dil-adi").textContent = adi;
  const dur = yukleniyor(kap, `Türkçe ve ${adi} sonuçlar eşleştiriliyor`);
  try {
    const v = await api(`/api/dil-karsilastirma?dil=${hedef}`);
    const k = DIL_KISA[hedef];
    dur();
    if (hedef !== durum.dilHedef) return;  // bu arada başka dil seçildi: eski yanıtı gösterme
    durum.dilVerisi = v;
    const cot = v.ozet.filter((r) => r.yontem === "cot");
    const ort = (a) => a.reduce((t, x) => t + x, 0) / Math.max(1, a.length);
    const anlamli = cot.filter((r) => r["anlamli_0.05"] && r.fark > 0).length;
    const yontemler = [...new Set(v.ozet.map((r) => r.yontem))];
    kap.innerHTML = `<div class="istatistikler">
        <div class="kart istatistik giris" style="--i:0"><b data-say="${v.soru}">${v.soru}</b><span>eşleşen soru</span></div>
        <div class="kart istatistik giris" style="--i:1"><b data-say="${v.modeller.length}">${v.modeller.length}</b><span>iki dilde de çalışan model</span></div>
        <div class="kart istatistik giris" style="--i:2"><b>${ort(cot.map((r) => r.fark)) > 0 ? "+" : ""}${sayi(ort(cot.map((r) => r.fark)).toFixed(1))}</b><span>ortalama fark (${k} − TR, puan)</span></div>
        <div class="kart istatistik giris" style="--i:3"><b>${anlamli}/${cot.length}</b><span>modelde ${adi} anlamlı biçimde iyi</span></div></div>
      <div class="kart panel giris" style="--i:4"><div class="baslik-blok satir" style="margin-bottom:10px"><h3 style="margin:0">Model başına doğruluk</h3>
        <select id="d-yontem" class="yontem-sec">${yontemler.map((y) => `<option value="${y}"${y === "cot" ? " selected" : ""}>${kacis(YONTEM_ADLARI[y] || y)}</option>`).join("")}</select></div>
        <div class="gosterge-satir"><span><i style="background:var(--cizgi-guclu)"></i>Türkçe</span><span><i style="background:var(--yazi)"></i>${adi}</span><span>Sağdaki sayı: ${adi} − Türkçe (puan)</span></div>
        <div id="d-cubuk">${dilCubuklari("cot")}</div></div>
      <div class="iki-sutun">
        <div class="kart panel giris" style="--i:5"><h3>Konuya göre fark</h3><p class="panel-aciklama">Düşünce zinciri, puan (${k} − TR).</p>${pivot(v.konu, "tur", ["Sözel", "Denklem", "Fonksiyon", "Sayılar"])}</div>
        <div class="kart panel giris" style="--i:6"><h3>Zorluğa göre fark</h3><p class="panel-aciklama">Düşünce zinciri, puan (${k} − TR).</p>${pivot(v.zorluk, "zorluk", ["Kolay", "Orta", "Zor"])}</div>
      </div>
      <div class="kart panel giris" style="--i:7"><h3>Tüm model ve yöntemler</h3>${tabloHtml(v.ozet, ["model", "yontem", "n", "turkce", "hedef", "fark", "p"],
        { model: "Model", yontem: "Yöntem", n: "Soru", turkce: "Türkçe %", hedef: `${adi} %`, fark: "Fark", p: "McNemar p" })}</div>`;
    $$("[data-say]", kap).forEach((b) => sayarakGoster(b, b.dataset.say));
    cubuklariBuyut(kap);
    $("#d-yontem").addEventListener("change", (e) => { $("#d-cubuk").innerHTML = dilCubuklari(e.target.value); cubuklariBuyut($("#d-cubuk")); });
  } catch (e) {
    dur();
    if (hedef !== durum.dilHedef) return;
    kap.innerHTML = `<div class="kart giris"><p class="soluk">${kacis(e.message)}. ${adi} deney (results/ana_${hedef}) tamamlanınca burada görünür.</p></div>`;
  }
}

// ---------- Olaylar ----------
document.addEventListener("click", (e) => {
  const y = e.target.closest(".yontem");
  if (y) {
    durum.yontem = y.dataset.yontem;
    yaz("yontem", durum.yontem);
    $$(".yontem").forEach((b) => { const s = b === y; b.classList.toggle("secili", s); b.setAttribute("aria-checked", s); });
  }
  const cip = e.target.closest(".cip");
  if (cip) { $("#soru").value = cip.dataset.ornek; durum.testOrnegi = null; $("#soru-bilgi").classList.add("gizli"); dilSec("tr"); $("#soru").focus(); }
  const sekme = e.target.closest(".sekme");
  if (sekme) sekmeAc(sekme.dataset.sekme);
  const git = e.target.closest("[data-git]");
  if (git) { e.preventDefault(); sekmeAc(git.dataset.git); }
  const d = e.target.closest("#dil-secim button");
  if (d) dilSec(d.dataset.dil);
  const h = e.target.closest("#d-dil-secim button");
  if (h && h.dataset.hedef !== durum.dilHedef) {
    durum.dilHedef = h.dataset.hedef;
    $$("#d-dil-secim button").forEach((b) => { const s = b === h; b.classList.toggle("secili", s); b.setAttribute("aria-checked", s); });
    dilYukle();
  }
});
$("#tema-dugme").addEventListener("click", temaDegistir);
$("#sicaklik").addEventListener("input", (e) => { $("#sicaklik-deger").textContent = Number(e.target.value).toFixed(1); });
$("#model").addEventListener("change", (e) => yaz("model", e.target.value));
$("#coz-dugme").addEventListener("click", coz);
$("#soru").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) coz(); });
$("#test-getir").addEventListener("click", testSorusuGetir);
$("#test-veri").addEventListener("change", veriBilgisiYukle);
$("#k-dugme").addEventListener("click", karsilastir);
$("#s-yenile").addEventListener("click", sonuclariYukle);
$("#s-klasor").addEventListener("change", sonuclariYukle);
addEventListener("resize", gostergeyiTasi);
document.fonts?.ready.then(gostergeyiTasi);

temaUygula(document.documentElement.dataset.tema || "acik");
baslat().then(gostergeyiTasi);
veriBilgisiYukle();
const ilkSekme = location.hash.slice(1);
if (["coz", "karsilastir", "sonuclar", "dil"].includes(ilkSekme)) sekmeAc(ilkSekme); else gostergeyiTasi();
