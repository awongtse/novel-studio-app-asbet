/* ==========================================================================
   i18n.js — bahasa antarmuka. Bahasa asli aplikasi adalah Indonesia; bahasa lain
   (sekarang: Inggris) diterapkan dengan menerjemahkan TEKS YANG TAMPIL memakai
   kamus (i18n-en.js): teks statis di HTML, pesan, dialog, dan hasil render dinamis
   (lewat MutationObserver). Tanpa kamus yang cocok, teks tetap apa adanya.
   Ganti bahasa = simpan pilihan lalu muat ulang halaman (data tidak hilang).
   ========================================================================== */

const LANG = (() => {
  try {
    return localStorage.getItem("ns-lang") || "id";
  } catch (e) {
    return "id";
  }
})();
const UI_LOCALE = LANG === "en" ? "en-US" : "id-ID";
document.documentElement.lang = LANG;

const I18N = (() => {
  const dicts = { en: typeof I18N_EN_STATIC === "undefined" ? [] : [...I18N_EN_STATIC, ...I18N_EN_DYNAMIC] };
  const norm = (s) => s.trim().replace(/\s+/g, " ");
  const exact = new Map();
  const pats = [];
  for (const [k, v] of dicts[LANG] || []) {
    const key = norm(k);
    const val = norm(v);
    if (!/\{#?\d+\}/.test(key)) {
      exact.set(key, val);
      continue;
    }
    const order = [];
    const src = key
      .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
      .replace(/\{(#?)(\d+)\}/g, (_, num, n) => (order.push(+n), num ? "([\\d.,]+)" : "([\\s\\S]+?)")); // {#n} = hanya angka
    pats.push({ re: new RegExp("^" + src + "$"), out: val, order, weight: key.replace(/\{#?\d+\}/g, "").length });
  }
  pats.sort((a, b) => b.weight - a.weight); // pola paling spesifik dicoba lebih dulu
  const cache = new Map();
  const singular = (s) => s.replace(/\b1 (words|versions|novels|characters|parts|occurrences|conflicts|points|scenes|chapters|days)\b/g, (_, w) => "1 " + w.replace(/s$/, ""));

  function tr(raw, depth = 0) {
    if (LANG === "id" || typeof raw !== "string") return raw;
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const core = m[2].replace(/\s+/g, " ");
    if (!core || core.length > 600 || !/[A-Za-zÀ-ÿ]/.test(core)) return raw;
    let out = cache.get(core);
    if (out === undefined) {
      out = exact.get(core) ?? null;
      if (out === null && core.length <= 320)
        for (const p of pats) {
          const mm = core.match(p.re);
          if (!mm) continue;
          out = p.out.replace(/\{(\d+)\}/g, (_, n) => (depth < 2 ? tr(mm[p.order.indexOf(+n) + 1], depth + 1) : mm[p.order.indexOf(+n) + 1]));
          break;
        }
      if (depth === 0) cache.set(core, out);
    }
    return out === null ? raw : m[1] + singular(out) + m[3];
  }
  return { tr };
})();

/* P(id, en): pilih teks sesuai bahasa antarmuka (untuk isi yang dibuat dalam kode, mis. template dan pertanyaan karakter). */
const P = (id, en) => (LANG === "en" ? en : id);

/* t(): terjemahkan teks yang bukan bagian DOM (mis. isi berkas ekspor). */
const t = (s) => I18N.tr(s);

const I18N_SKIP = "script,style,textarea,input,#editor,#outline,.aitext,#srPreview,#diffA,#diffB";
const I18N_ATTRS = ["placeholder", "title", "aria-label", "alt", "data-tip"];
let i18nObserver = null;

function i18nNode(n) {
  if (n.nodeType === 3) {
    if (n.parentElement && n.parentElement.closest(I18N_SKIP)) return;
    const out = I18N.tr(n.nodeValue);
    if (out !== n.nodeValue) n.nodeValue = out;
  } else if (n.nodeType === 1) {
    if (n.matches("script,style")) return;
    for (const a of I18N_ATTRS) {
      const v = n.getAttribute(a);
      if (v) {
        const out = I18N.tr(v);
        if (out !== v) n.setAttribute(a, out);
      }
    }
    if (!n.closest(I18N_SKIP)) n.childNodes.forEach(i18nNode); // isi kolom teks dan teks pengguna dilewati; atributnya tetap
  }
}

function i18nStart() {
  if (LANG === "id") return document.documentElement.classList.remove("i18n-pending");
  const opts = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS };
  i18nObserver = new MutationObserver((records) => {
    i18nObserver.disconnect(); // tulisan kita sendiri tidak memicu putaran baru
    try {
      for (const r of records) {
        if (r.type === "childList") r.addedNodes.forEach(i18nNode);
        else if (r.type === "characterData") i18nNode(r.target);
        else if (r.target.getAttribute(r.attributeName)) {
          const v = r.target.getAttribute(r.attributeName);
          const out = I18N.tr(v);
          if (out !== v) r.target.setAttribute(r.attributeName, out);
        }
      }
    } finally {
      i18nObserver.observe(document.body, opts);
    }
  });
  i18nNode(document.body);
  document.title = I18N.tr(document.title);
  i18nObserver.observe(document.body, opts);
  document.documentElement.classList.remove("i18n-pending");
}
// DOM sudah lengkap saat skrip ini jalan (skrip ada di akhir body)
i18nStart();

/* Ganti bahasa: simpan pilihan, lalu muat ulang agar seluruh tampilan konsisten. */
function setLanguage(lang) {
  try {
    localStorage.setItem("ns-lang", lang);
  } catch (e) {
    /* abaikan */
  }
  location.reload();
}
