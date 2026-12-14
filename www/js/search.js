/* ==========================================================================
   search.js — cari & ganti di seluruh naskah, serta analisis kata yang
   terlalu sering muncul (dengan pratinjau bersorot).
   ========================================================================== */

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* Regex dari satu/lebih istilah. whole = kata utuh, regex = istilah pertama dipakai sebagai pola. */
function buildTermRegex(terms, { whole = false, cs = false, regex = false } = {}) {
  const src = regex
    ? terms[0]
    : [...terms]
        .sort((a, b) => b.length - a.length)
        .map(escapeRegExp)
        .join("|");
  const body = whole ? `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])` : src;
  return new RegExp(body, "gu" + (cs ? "" : "i"));
}

const srOptions = () => ({
  whole: $("srWhole").checked,
  cs: $("srCase").checked,
  regex: $("srRegex").checked,
});
function srDocs() {
  syncEditor();
  return $("srScope").value === "doc" ? [activeDoc()].filter(Boolean) : outline();
}

/* Semua kemunculan: { doc, index, len, n } — n = urutan kemunculan di dalam dokumen. */
function searchAll(re, docs) {
  const hits = [];
  for (const doc of docs) {
    let n = 0;
    for (const m of (doc.content || "").matchAll(re))
      if (m[0]) hits.push({ doc, index: m.index, len: m[0].length, n: n++ });
  }
  return hits;
}

/* Ganti di satu dokumen. only = urutan kemunculan tunggal (null = semua). Mengembalikan jumlah penggantian. */
/* Samakan huruf besar penggantian dengan teks asli (Dermaga -> Pelabuhan, DERMAGA -> PELABUHAN). */
function matchCase(src, s) {
  if (!s) return s;
  if (src.length > 1 && src === src.toUpperCase() && src !== src.toLowerCase()) return s.toUpperCase();
  return src[0] !== src[0].toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s;
}

function replaceInDoc(doc, re, repl, regexMode, only = null, keepCase = false) {
  let seen = 0;
  let changed = 0;
  doc.content = (doc.content || "").replace(re, (...a) => {
    if (!a[0]) return a[0];
    const k = seen++;
    if (only !== null && k !== only) return a[0];
    changed++;
    const out = regexMode
      ? repl.replace(/\$(\d{1,2}|&|\$)/g, (_, g) =>
          g === "$" ? "$" : g === "&" ? a[0] : typeof a[+g] === "string" ? a[+g] : "",
        )
      : repl;
    return keepCase ? matchCase(a[0], out) : out;
  });
  return changed;
}

/* Tampilkan teks terpilih di editor dan gulir ke sana. */
function revealInEditor(start, end) {
  const ed = $("editor");
  const full = ed.value;
  ed.value = full.slice(0, start); // ukur posisi gulir dari panjang teks sebelum kecocokan
  ed.scrollTop = ed.scrollHeight;
  const top = ed.scrollTop;
  ed.value = full;
  ed.focus();
  ed.setSelectionRange(start, end);
  ed.scrollTop = Math.max(0, top - ed.clientHeight / 3);
}

function srSnippet(text, index, len) {
  const flat = (s) => s.replace(/\s+/g, " ");
  const before = flat(text.slice(Math.max(0, index - 45), index));
  const after = flat(text.slice(index + len, index + len + 45));
  return `${index > 45 ? "… " : ""}${esc(before)}<mark>${esc(flat(text.slice(index, index + len)))}</mark>${esc(after)}`;
}

function renderSearch() {
  if (!state?.docs) return;
  const q = $("srQuery").value;
  const out = $("srResults");
  let re = null;
  try {
    re = q ? buildTermRegex([q], srOptions()) : null;
  } catch (e) {
    $("srSummary").textContent = "Pola regex tidak valid: " + e.message;
    out.innerHTML = "";
    return renderOverused();
  }
  if (!re) {
    $("srSummary").textContent = "Ketik kata atau pola yang ingin dicari.";
    out.innerHTML = "";
    return renderOverused();
  }
  const hits = searchAll(re, srDocs());
  const docCount = new Set(hits.map((h) => h.doc.id)).size;
  $("srSummary").textContent = hits.length
    ? `${hits.length} kemunculan di ${docCount} bagian naskah.`
    : "Tidak ditemukan.";
  const shown = hits.slice(0, 200);
  let html = "";
  let current = null;
  for (const h of shown) {
    if (h.doc.id !== current) {
      current = h.doc.id;
      html += `<div class="srdoc"><b>${esc(h.doc.title)}</b> <span class="pill">${hits.filter((x) => x.doc.id === current).length}</span></div>`;
    }
    html += `<div class="srhit"><button class="srjump" data-doc="${h.doc.id}" data-i="${h.index}" data-len="${h.len}">${srSnippet(h.doc.content, h.index, h.len)}</button><button class="srone" data-doc="${h.doc.id}" data-n="${h.n}">Ganti</button></div>`;
  }
  if (hits.length > shown.length)
    html += `<div class="muted small">…dan ${hits.length - shown.length} kemunculan lainnya.</div>`;
  out.innerHTML = html;
  out.querySelectorAll(".srjump").forEach(
    (b) =>
      (b.onclick = async () => {
        await openDoc(b.dataset.doc);
        revealInEditor(+b.dataset.i, +b.dataset.i + +b.dataset.len);
      }),
  );
  out.querySelectorAll(".srone").forEach((b) => (b.onclick = () => srReplace(b.dataset.doc, +b.dataset.n)));
  renderOverused();
}

/* Ganti satu kemunculan (docId, n) atau semua (tanpa argumen). */
async function srReplace(docId = null, only = null) {
  const q = $("srQuery").value;
  if (!q) return toast("Isi kata yang dicari dulu.", "warn");
  let re;
  try {
    re = buildTermRegex([q], srOptions());
  } catch (e) {
    return toast("Pola regex tidak valid.", "warn");
  }
  const repl = $("srReplace").value;
  const docs = docId ? [docById(docId)] : srDocs();
  const total = searchAll(re, docs).length;
  if (!total) return toast("Tidak ada yang diganti.", "info");

  let safety = null;
  if (!docId) {
    const target = repl ? `"${repl}"` : "(dihapus)";
    const ok = await confirmDialog(
      `Ganti ${total} kemunculan "${q}" menjadi ${target} di ${new Set(searchAll(re, docs).map((h) => h.doc.id)).size} bagian naskah?`,
      { title: "Ganti semua", ok: "Ganti semua" },
    );
    if (!ok) return;
    if ($("srAutoCommit").checked) safety = await safetyCommit(`Sebelum ganti "${q}" → "${repl}"`);
  }
  let changed = 0;
  for (const d of docs)
    changed += replaceInDoc(
      d,
      re,
      repl,
      $("srRegex").checked,
      only,
      $("srKeepCase").checked && !$("srCase").checked,
    );
  if (docs.some((d) => d.id === state.activeDoc)) loadActiveDoc();
  renderOutline();
  await persist();
  render();
  renderSearch();
  toast(
    `${changed} penggantian dilakukan.` +
      (safety ? ` Commit v${safety.version} dibuat sebelumnya, pulihkan lewat Restore bila perlu.` : ""),
    "ok",
    6000,
  );
}

/* Commit pengaman sebelum penggantian massal (dilewati bila draf sama dengan head). */
async function safetyCommit(title) {
  syncEditor();
  const head = getHead();
  if (head && head.content === compile() && sameJson(head.docs, state.docs)) return null;
  return addVersion({
    title,
    message: "Commit otomatis sebelum ganti massal.",
    content: compile(),
    docs: clone(state.docs),
    plot: snapPlot(),
    world: snapWorld(),
  });
}

/* --- Kata yang terlalu sering muncul ----------------------------------------- */
const STOPWORDS = new Set(
  `yang dan di ke dari ini itu untuk dengan pada adalah dalam akan juga tidak ada oleh saya dia mereka kami kita kamu anda atau
   bahwa sudah telah sedang masih lebih sangat seperti karena tetapi namun saat ketika setelah sebelum bisa dapat harus lalu
   kemudian hanya semua setiap para sebuah seorang suatu sama bila jika agar supaya sampai hingga tanpa antara tentang sebagai
   yaitu yakni sehingga masing begitu demikian sekali bahkan memang belum bukan jangan tapi lagi mau`.split(
    /\s+/,
  ),
);
const WORD_RE = /\p{L}+(?:[-'’]\p{L}+)*/gu;

function overusedWords() {
  const perK = parseFloat($("srFreq").value) || 2;
  const minLen = parseInt($("srMinLen").value, 10) || 4;
  const count = new Map();
  let total = 0;
  for (const d of outline()) {
    for (const w of (d.content || "").toLowerCase().match(WORD_RE) || []) {
      total++;
      if (w.length >= minLen && !STOPWORDS.has(w)) count.set(w, (count.get(w) || 0) + 1);
    }
  }
  const list = [...count]
    .map(([w, n]) => ({ w, n, rate: total ? (n / total) * 1000 : 0 }))
    .filter((x) => x.n >= 5 && x.rate >= perK)
    .sort((a, b) => b.n - a.n)
    .slice(0, 40);
  return { list, total };
}

function renderOverused() {
  const { list, total } = overusedWords();
  $("srOver").innerHTML = list.length
    ? list
        .map(
          (x) =>
            `<button class="chip" data-w="${esc(x.w)}">${esc(x.w)} <b>${x.n}×</b> <small>${x.rate.toFixed(1)}/1000</small></button>`,
        )
        .join("")
    : `<span class="muted small">${total ? "Tidak ada kata yang melewati ambang (minimal 5 kali)." : "Naskah masih kosong."}</span>`;
  $("srOver")
    .querySelectorAll(".chip")
    .forEach((b) => (b.onclick = () => srPick(b.dataset.w)));

  const sel = $("srPreviewDoc");
  const keep = sel.value || state.activeDoc;
  sel.innerHTML = outline()
    .map((d) => `<option value="${d.id}">${d.type === "scene" ? "↳ " : ""}${esc(d.title)}</option>`)
    .join("");
  sel.value = docById(keep) ? keep : state.activeDoc;
  renderPreview(new Set(list.map((x) => x.w)));
}

function srPick(word) {
  $("srQuery").value = word;
  $("srWhole").checked = true;
  $("srRegex").checked = false;
  renderSearch();
  $("srResults").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* Pratinjau bab dengan sorotan: kata berlebih (oranye) dan hasil pencarian (kuning). */
function renderPreview(over) {
  const doc = docById($("srPreviewDoc").value);
  const box = $("srPreview");
  if (!doc) return (box.textContent = "");
  const text = (doc.content || "").slice(0, 60000);
  const ranges = [];
  if ($("srHlOver").checked)
    for (const m of text.matchAll(WORD_RE))
      if (over.has(m[0].toLowerCase())) ranges.push({ s: m.index, e: m.index + m[0].length, c: "over" });
  try {
    const re = $("srQuery").value ? buildTermRegex([$("srQuery").value], srOptions()) : null;
    if (re)
      for (const m of text.matchAll(re))
        if (m[0]) ranges.push({ s: m.index, e: m.index + m[0].length, c: "hit" });
  } catch (e) {
    /* regex tidak valid: abaikan sorotan pencarian */
  }
  ranges.sort((a, b) => a.s - b.s || (a.c === "hit" ? -1 : 1));
  let html = "";
  let pos = 0;
  for (const r of ranges) {
    if (r.s < pos) continue; // tumpang tindih: sorotan pencarian didahulukan
    html += esc(text.slice(pos, r.s)) + `<mark class="${r.c}">${esc(text.slice(r.s, r.e))}</mark>`;
    pos = r.e;
  }
  box.innerHTML = html + esc(text.slice(pos)) + ((doc.content || "").length > text.length ? "\n…" : "");
}

let srTimer;
const srLater = () => {
  clearTimeout(srTimer);
  srTimer = setTimeout(renderSearch, 150);
};
["srQuery", "srReplace"].forEach((id) => $(id).addEventListener("input", srLater));
["srCase", "srKeepCase", "srWhole", "srRegex", "srScope", "srFreq", "srMinLen", "srHlOver"].forEach((id) =>
  $(id).addEventListener("change", renderSearch),
);
$("srPreviewDoc").addEventListener("change", renderOverused);
$("srReplaceAll").onclick = () => srReplace();
