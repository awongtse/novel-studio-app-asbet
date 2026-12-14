/* ==========================================================================
   partial.js — pemulihan sebagian (selective restore). Mengembalikan hanya
   bab/adegan, titik plot, atau catatan dunia tertentu dari sebuah versi ke draf
   sekarang, tanpa menyentuh bagian lain. Hasilnya masuk draf (belum di-commit);
   commit pengaman dibuat lebih dulu bila draf berbeda dari head.
   ========================================================================== */

const docSame = (a, b) =>
  a.title === b.title && a.type === b.type && (a.parent || null) === (b.parent || null) && (a.content || "") === (b.content || "");

/* Bandingkan isi versi dengan draf: status tiap bagian = sama / berbeda / tidak ada di draf. */
function partialRows(v) {
  syncEditor();
  const status = (cur, old, same) => (!cur ? "hilang" : same(cur, old) ? "sama" : "berbeda");
  const docs = new Map(state.docs.map((d) => [d.id, d]));
  const nodes = new Map(plotData().nodes.map((n) => [n.id, n]));
  const entries = new Map(worldData().entries.map((e) => [e.id, e]));
  return {
    doc: (v.docs || legacyDocs(v)).map((d) => ({ id: d.id, label: d.title, sub: d.type === "scene" ? "adegan" : "bab", st: status(docs.get(d.id), d, docSame) })),
    plot: (v.plot?.nodes || []).map((n) => ({ id: n.id, label: n.title, sub: PLOT_TYPES[n.type]?.[0] || "titik", st: status(nodes.get(n.id), n, sameJson) })),
    world: (v.world?.entries || []).map((e) => ({ id: e.id, label: e.name, sub: WORLD_TYPES[e.type]?.label || e.type, st: status(entries.get(e.id), e, sameJson) })),
  };
}

/* picked = { doc: [id], plot: [id], world: [id] } */
async function partialApply(v, picked) {
  const total = picked.doc.length + picked.plot.length + picked.world.length;
  if (!total) return toast("Belum ada bagian yang dipilih.", "info");
  syncEditor();
  const head = getHead();
  let safety = null;
  if (!head || head.content !== compile() || !sameJson(head.docs, state.docs) || !sameJson(head.plot, state.plot) || !sameJson(head.world, state.world)) {
    safety = await addVersion({
      title: `Sebelum pulihkan sebagian dari v${v.version}`,
      message: "Commit otomatis sebelum pemulihan sebagian.",
      content: compile(),
      docs: clone(state.docs),
      plot: snapPlot(),
      world: snapWorld(),
    });
  }
  const put = (arr, item) => {
    const i = arr.findIndex((x) => x.id === item.id);
    if (i >= 0) arr[i] = clone(item);
    else arr.push(clone(item));
  };
  const vdocs = v.docs || legacyDocs(v);
  picked.doc.forEach((id) => put(state.docs, vdocs.find((d) => d.id === id)));
  const p = plotData();
  picked.plot.forEach((id) => put(p.nodes, v.plot.nodes.find((n) => n.id === id)));
  const have = new Set(p.nodes.map((n) => n.id));
  (v.plot?.edges || []).forEach((e) => {
    // panah ikut kembali bila kedua ujungnya ada dan salah satunya baru dipulihkan
    const touched = picked.plot.includes(e.from) || picked.plot.includes(e.to);
    if (touched && have.has(e.from) && have.has(e.to) && !p.edges.some((x) => x.from === e.from && x.to === e.to)) p.edges.push({ ...e });
  });
  picked.world.forEach((id) => put(worldData().entries, v.world.entries.find((e) => e.id === id)));
  if (!docById(state.activeDoc)) state.activeDoc = state.docs[0].id;
  loadActiveDoc();
  await persist();
  render();
  toast(`${total} bagian dipulihkan dari v${v.version} ke draf.` + (safety ? ` Commit pengaman v${safety.version} dibuat dulu.` : "") + " Commit untuk menyimpannya sebagai versi baru.", "ok", 7000);
}

async function partialDialog(v) {
  const rows = partialRows(v);
  const section = (key, title) =>
    rows[key].length
      ? `<h3 class="pr-title">${title}</h3>` +
        rows[key]
          .map((r) => `<label class="pr-row st-${r.st}"><input type="checkbox" data-k="${key}" value="${esc(r.id)}" /> <span>${esc(r.label)}</span> <small class="muted">${r.sub}</small><span class="pill">${r.st === "hilang" ? "tidak ada di draf" : r.st}</span></label>`)
          .join("")
      : "";
  const html = `<div class="pr-list"><button type="button" class="pr-diff">Pilih yang berbeda / hilang</button>${section("doc", "Bab & adegan")}${section("plot", "Titik plot")}${section("world", "Catatan dunia")}</div>`;
  const pending = openDialog({
    title: `Pulihkan sebagian dari v${v.version}`,
    text: "Centang bagian yang ingin dikembalikan ke draf. Bagian lain tidak berubah.",
    html,
    wide: true,
    buttons: [
      { label: "Batal", value: null, cancel: true },
      {
        label: "Pulihkan yang dipilih",
        primary: true,
        value: (back) => {
          const pick = (k) => [...back.querySelectorAll(`input[data-k="${k}"]:checked`)].map((i) => i.value);
          return { doc: pick("doc"), plot: pick("plot"), world: pick("world") };
        },
      },
    ],
  });
  const back = [...document.querySelectorAll(".dlg")].pop(); // dialog dibuat sinkron oleh openDialog
  back.querySelector(".pr-diff").onclick = () =>
    back.querySelectorAll(".pr-row:not(.st-sama) input").forEach((i) => (i.checked = true));
  const picked = await pending;
  if (picked) await partialApply(v, picked);
}

/* Tombol "Pulihkan dari vX" pada ringkasan per bab di tab Compare. */
$("docDiff").addEventListener("click", async (ev) => {
  const btn = ev.target.closest("[data-restore-doc]");
  if (!btn) return;
  const v = state.versions.find((x) => x.id === $("compareA").value);
  if (v) await partialApply(v, { doc: [btn.dataset.restoreDoc], plot: [], world: [] });
});
