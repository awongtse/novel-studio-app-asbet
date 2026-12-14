/* ==========================================================================
   Struktur naskah: bab dan adegan, banyak dokumen per novel.
   state.docs = [{ id, title, type: "chapter" | "scene", parent, content }]
   - Adegan menempel pada bab lewat `parent`. Urutan baca = bab, lalu adegannya.
   - Editor selalu menampilkan satu dokumen (state.activeDoc).
   - Commit menyimpan seluruh naskah: version.docs (struktur lengkap) dan
     version.content (naskah gabungan, dipakai tab Compare).
   ========================================================================== */

const docById = (id) => state.docs.find((d) => d.id === id);
const activeDoc = () => docById(state.activeDoc) || null;

/* Naskah lama (satu dokumen) otomatis diubah menjadi satu bab. */
function normalizeState() {
  if (!state.docs?.length) {
    const d = state.draft || { title: "Bab 1", content: "" };
    state.docs = [
      {
        id: "legacy-doc",
        title: d.title || "Bab 1",
        type: "chapter",
        parent: null,
        content: d.content || "",
      },
    ];
  }
  delete state.draft;
  if (!docById(state.activeDoc)) state.activeDoc = state.docs[0].id;
}

/* Urutan baca: tiap bab diikuti adegan-adegannya. */
function outline(docs = state.docs) {
  const ids = new Set(docs.map((d) => d.id));
  const tops = docs.filter((d) => d.type === "chapter" || !ids.has(d.parent));
  return tops.flatMap((c) => [c, ...docs.filter((s) => s.type === "scene" && s.parent === c.id)]);
}

function compile(docs = state.docs) {
  return outline(docs)
    .map((d) => `${d.type === "chapter" ? "#" : "##"} ${d.title}\n\n${(d.content || "").trim()}`)
    .join("\n\n");
}

/* Jumlah kata isi naskah (judul bab/adegan tidak dihitung). */
const docsWords = (docs) => (docs || []).reduce((n, d) => n + words(d.content || ""), 0);

function totalWords() {
  syncEditor();
  return docsWords(state.docs);
}

/* Versi lama yang belum punya struktur dianggap satu bab. */
const legacyDocs = (v) => [
  { id: "legacy-doc", title: v.docTitle || "Bab 1", type: "chapter", parent: null, content: v.content || "" },
];

function syncEditor() {
  const d = state && state.docs && activeDoc();
  if (!d) return;
  d.content = $("editor").value;
  d.title = $("docTitle").value.trim() || "Tanpa judul";
}

function loadActiveDoc() {
  const d = activeDoc();
  $("editor").value = d?.content || "";
  $("docTitle").value = d?.title || "";
  renderOutline();
}

/* Dipakai saat restore, pindah branch, dan merge. */
function applyVersion(v) {
  state.docs = v.docs ? clone(v.docs) : legacyDocs(v);
  if (!docById(state.activeDoc)) state.activeDoc = state.docs[0].id;
  loadActiveDoc();
}

function renderOutline() {
  if (!state?.docs) return;
  const cur = activeDoc();
  $("outline").innerHTML = outline()
    .map(
      (d) =>
        `<button class="ol ${d.type}${d.id === state.activeDoc ? " active" : ""}" data-doc="${d.id}" title="${esc(d.title)}"><span>${esc(d.title)}</span><small>${words(d.content || "")}</small></button>`,
    )
    .join("");
  document.querySelectorAll("#outline [data-doc]").forEach((b) => (b.onclick = () => openDoc(b.dataset.doc)));
  $("docDelete").disabled = state.docs.length < 2;

  // pindah adegan ke bab lain / ubah jenis
  const isScene = cur?.type === "scene";
  const chapters = state.docs.filter((d) => d.type === "chapter" && d.id !== cur?.id);
  $("docParent").classList.toggle("hidden", !isScene);
  $("docParent").innerHTML = chapters.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("");
  if (isScene) $("docParent").value = cur.parent;
  $("docConvert").textContent = isScene ? "Jadikan bab" : "Jadikan adegan";
  $("docConvert").disabled = !isScene && state.docs.filter((d) => d.type === "chapter").length < 2;

  // titik plot yang ditautkan ke bagian ini
  const linked = plotData().nodes.filter((n) => n.docId && n.docId === cur?.id);
  $("docPlots").innerHTML = linked.length
    ? "Plot: " +
      linked.map((n) => `<button class="plink" data-node="${n.id}">${esc(n.title)}</button>`).join(" ")
    : "";
  document.querySelectorAll("#docPlots [data-node]").forEach(
    (b) =>
      (b.onclick = () => {
        plotSel = b.dataset.node;
        showTab("plot");
      }),
  );

  // catatan dunia yang ditautkan ke bagian ini
  const entries = worldData().entries.filter((e) => cur && (e.docIds || []).includes(cur.id));
  $("docWorld").innerHTML = entries.length
    ? "Dunia: " +
      entries.map((e) => `<button class="plink" data-entry="${e.id}">${esc(e.name)}</button>`).join(" ")
    : "";
  document.querySelectorAll("#docWorld [data-entry]").forEach(
    (b) =>
      (b.onclick = () => {
        const e = worldEntry(b.dataset.entry);
        worldType = e.type;
        worldSel = e.id;
        showTab("world");
      }),
  );
}

async function openDoc(id) {
  syncEditor();
  state.activeDoc = id;
  loadActiveDoc();
  renderStats();
  showTab("write");
  await persist();
}

async function addDoc(type) {
  syncEditor();
  const cur = activeDoc();
  const chapters = state.docs.filter((d) => d.type === "chapter");
  let parent = null;
  let title = "Bab " + (chapters.length + 1);
  if (type === "scene") {
    parent = cur?.type === "chapter" ? cur.id : cur?.parent || chapters[0]?.id;
    title = "Adegan " + (state.docs.filter((d) => d.type === "scene" && d.parent === parent).length + 1);
  }
  const doc = { id: uid(), title, type, parent, content: "" };
  state.docs.push(doc);
  await openDoc(doc.id);
  $("docTitle").focus();
  $("docTitle").select();
}

async function deleteDoc() {
  const d = activeDoc();
  if (!d || state.docs.length < 2) return;
  const kids = d.type === "chapter" ? state.docs.filter((s) => s.parent === d.id) : [];
  const extra = kids.length ? ` beserta ${kids.length} adegannya` : "";
  const ok = await confirmDialog(
    `Hapus "${d.title}"${extra}? Versi yang sudah di-commit tetap menyimpan isinya.`,
    { title: "Hapus bagian naskah", ok: "Hapus", danger: true },
  );
  if (!ok) return;
  const order = outline();
  const next = order[Math.max(0, order.indexOf(d) - 1)];
  state.docs = state.docs.filter((x) => x.id !== d.id && x.parent !== d.id);
  state.activeDoc = (docById(next.id) || state.docs[0]).id;
  loadActiveDoc();
  renderStats();
  await persist();
}

/* Tukar posisi dengan saudara sebelumnya/sesudahnya (adegan tetap dalam bab yang sama). */
async function moveDoc(dir) {
  syncEditor();
  const d = activeDoc();
  const sibs = state.docs.filter((x) => x.type === d.type && (d.type === "chapter" || x.parent === d.parent));
  const a = sibs.indexOf(d);
  const b = sibs[a + dir];
  if (!b) return;
  const i = state.docs.indexOf(d);
  const j = state.docs.indexOf(b);
  [state.docs[i], state.docs[j]] = [state.docs[j], state.docs[i]];
  renderOutline();
  await persist();
}

$("addChapter").onclick = () => addDoc("chapter");
$("addScene").onclick = () => addDoc("scene");
$("docUp").onclick = () => moveDoc(-1);
$("docDown").onclick = () => moveDoc(1);
$("docDelete").onclick = deleteDoc;
$("editor").addEventListener("input", () => {
  syncEditor();
  renderOutline();
});
$("docTitle").addEventListener("input", () => {
  syncEditor();
  renderOutline();
});

/* Pindahkan adegan ke bab lain. */
$("docParent").onchange = async () => {
  syncEditor();
  activeDoc().parent = $("docParent").value;
  renderOutline();
  await persist();
};

/* Adegan -> bab (ditempatkan setelah bab asalnya), atau bab -> adegan (masuk ke bab sebelumnya). */
$("docConvert").onclick = async () => {
  syncEditor();
  const d = activeDoc();
  if (d.type === "scene") {
    const home = docById(d.parent);
    state.docs.splice(state.docs.indexOf(d), 1);
    d.type = "chapter";
    d.parent = null;
    const at = home ? state.docs.indexOf(home) + 1 : state.docs.length;
    state.docs.splice(at, 0, d);
  } else {
    const chapters = state.docs.filter((x) => x.type === "chapter");
    const i = chapters.indexOf(d);
    const target = chapters[i - 1] || chapters[i + 1];
    if (!target) return;
    state.docs.forEach((x) => x.parent === d.id && (x.parent = target.id)); // adegan miliknya ikut pindah
    d.type = "scene";
    d.parent = target.id;
  }
  renderOutline();
  renderStats();
  await persist();
};

/* --- Ringkasan perubahan per bab (tab Compare) ----------------------------- */
function renderDocDiff() {
  const box = $("docDiff");
  const a = state.versions.find((v) => v.id === $("compareA").value);
  const b = state.versions.find((v) => v.id === $("compareB").value);
  if (!a || !b) return (box.innerHTML = "");
  if (!a.docs || !b.docs)
    return (box.innerHTML = `<div class="notice small">Salah satu versi dibuat sebelum ada struktur bab, jadi ringkasan per bab belum tersedia.</div>`);

  const before = new Map(a.docs.map((d) => [d.id, d]));
  const after = new Set(b.docs.map((d) => d.id));
  const rows = [];
  outline(b.docs).forEach((d) => {
    const o = before.get(d.id);
    if (!o) return rows.push({ st: "baru", d, delta: words(d.content || ""), notes: [] });
    const notes = [];
    if (o.title !== d.title) notes.push(`judul: “${o.title}” → “${d.title}”`);
    if (o.type !== d.type) notes.push("jenis berubah");
    else if (o.parent !== d.parent) notes.push("dipindah bab");
    const edited = (o.content || "") !== (d.content || "");
    if (edited) notes.unshift("isi diubah");
    if (edited || notes.length)
      rows.push({ st: "diubah", d, delta: words(d.content || "") - words(o.content || ""), notes });
  });
  outline(a.docs).forEach((o) => {
    if (!after.has(o.id)) rows.push({ st: "dihapus", d: o, delta: -words(o.content || ""), notes: [] });
  });

  const fmt = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "±0") + " kata";
  box.innerHTML =
    `<h2 class="sect-title">Ringkasan per bab</h2>` +
    (rows.length
      ? `<div class="docdiff">` +
        rows
          .map(
            (r) =>
              `<div class="dd dd-${r.st}"><b>${esc(r.d.title)}</b><span class="pill">${r.st}</span><span class="small muted">${esc(r.notes.join(" · "))}${r.notes.length ? " · " : ""}${fmt(r.delta)}</span>${r.st === "baru" ? "" : `<button class="dd-btn" data-restore-doc="${esc(r.d.id)}">Pulihkan dari v${esc(a.version)}</button>`}</div>`,
          )
          .join("") +
        `</div>`
      : `<div class="notice small">Tidak ada perbedaan antar bab di dua versi ini.</div>`);
}

/* --- Struktur naskah di sidebar: mengembang di bawah menu Editor ------------------------------
   Muncul setelah Editor diklik; klik Editor lagi saat sudah di editor = lipat/buka struktur.
   Di tab lain struktur disembunyikan, dan terbuka lagi saat kembali ke Editor. */
const STRUCT = { collapsed: false, last: null };

function syncStructure() {
  if (currentTab === "write" && STRUCT.last !== "write") STRUCT.collapsed = false; // masuk dari tab lain: buka lagi
  STRUCT.last = currentTab;
  const show = currentTab === "write" && !STRUCT.collapsed;
  $("structSide").classList.toggle("hidden", !show);
  const btn = document.querySelector('.nav button[data-tab="write"]');
  btn.setAttribute("aria-expanded", String(show));
  btn.classList.toggle("open", show);
}

document.querySelector('.nav button[data-tab="write"]').onclick = () => {
  if (currentTab === "write") {
    STRUCT.collapsed = !STRUCT.collapsed;
    syncStructure();
  } else showTab("write");
};
