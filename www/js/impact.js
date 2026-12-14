/* ==========================================================================
   impact.js — analisis dampak antarentitas. Menelusuri hubungan antara
   bab/adegan, titik plot, dan catatan dunia (tautan eksplisit, sebutan nama di
   naskah, serta alur panah plot) untuk menunjukkan bagian mana yang mungkin
   ikut terpengaruh ketika sesuatu diubah.
   ========================================================================== */

const IM_KIND = { doc: "Bab / adegan", plot: "Titik plot", world: "Dunia cerita" };
const IM_LEVEL = { tinggi: "dampak tinggi", sedang: "dampak sedang", rendah: "dampak rendah" };

/* Graf: simpul "doc:id" | "plot:id" | "world:id"; sisi punya label dan arah baca. */
function buildImpactGraph() {
  syncEditor();
  const adj = new Map();
  const label = new Map();
  const add = (a, b, text, weight = 1) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, text, weight });
  };
  const docs = outline();
  docs.forEach((d) => label.set("doc:" + d.id, d.title));
  plotData().nodes.forEach((n) => label.set("plot:" + n.id, n.title));
  worldData().entries.forEach((e) => label.set("world:" + e.id, e.name));

  plotData().nodes.forEach((n) => {
    if (n.docId && docById(n.docId)) {
      add("doc:" + n.docId, "plot:" + n.id, "tertaut ke titik plot", 3);
      add("plot:" + n.id, "doc:" + n.docId, "ditulis di", 3);
    }
  });
  plotData().edges.forEach((e) => {
    add("plot:" + e.from, "plot:" + e.to, "alur berikutnya", 3);
    add("plot:" + e.to, "plot:" + e.from, "alur sebelumnya", 2);
  });
  worldData().entries.forEach((e) => {
    const counts = new Map(mentionsOf(e).map((m) => [m.doc.id, m.count]));
    const linked = new Set((e.docIds || []).filter((id) => docById(id)));
    for (const id of new Set([...counts.keys(), ...linked])) {
      const c = counts.get(id) || 0;
      const w = (linked.has(id) ? 3 : 1) + Math.min(c, 5) / 5;
      const how = linked.has(id) ? "ditautkan" : "";
      const txt = [how, c ? `disebut ${c}×` : ""].filter(Boolean).join(", ");
      add("doc:" + id, "world:" + e.id, txt, w);
      add("world:" + e.id, "doc:" + id, txt, w);
    }
  });
  return { adj, label };
}

/* Telusuri hingga 2 lompatan dari simpul awal. Hasil: daftar simpul terdampak berikut jalurnya. */
function impactFrom(starts) {
  const { adj, label } = buildImpactGraph();
  const seen = new Map(starts.map((s) => [s, { depth: 0, path: [], score: 0 }]));
  let frontier = [...starts];
  for (let depth = 1; depth <= 2; depth++) {
    const next = [];
    for (const from of frontier) {
      for (const edge of adj.get(from) || []) {
        if (seen.has(edge.to)) continue;
        const prev = seen.get(from);
        const step = `${label.get(from)} → ${edge.text} → ${label.get(edge.to)}`;
        seen.set(edge.to, { depth, path: [...prev.path, step], score: prev.score + edge.weight / depth });
        next.push(edge.to);
      }
    }
    frontier = next;
  }
  starts.forEach((s) => seen.delete(s));
  return [...seen].map(([key, info]) => {
    const [kind, id] = [key.split(":")[0], key.slice(key.indexOf(":") + 1)];
    const level = info.depth === 1 && info.score >= 2 ? "tinggi" : info.depth === 1 || info.score >= 1.5 ? "sedang" : "rendah";
    return { key, kind, id, name: label.get(key), level, depth: info.depth, score: info.score, why: info.path.at(-1) };
  });
}

/* Bagian yang berubah dibanding commit terakhir (head). */
function changedSinceHead() {
  syncEditor();
  const head = getHead();
  const keys = [];
  const hd = new Map((head?.docs || (head ? legacyDocs(head) : [])).map((d) => [d.id, d]));
  state.docs.forEach((d) => (!hd.has(d.id) || !docSame(hd.get(d.id), d)) && keys.push("doc:" + d.id));
  const hp = new Map((head?.plot?.nodes || []).map((n) => [n.id, n]));
  plotData().nodes.forEach((n) => (!hp.has(n.id) || !sameJson(hp.get(n.id), n)) && keys.push("plot:" + n.id));
  const hw = new Map((head?.world?.entries || []).map((e) => [e.id, e]));
  worldData().entries.forEach((e) => (!hw.has(e.id) || !sameJson(hw.get(e.id), e)) && keys.push("world:" + e.id));
  return keys;
}

function renderImpact() {
  if (!state?.docs) return;
  const mode = $("imMode").value;
  const target = $("imTarget");
  const pickers = {
    doc: () => outline().map((d) => [d.id, (d.type === "scene" ? "↳ " : "") + d.title]),
    plot: () => plotData().nodes.map((n) => [n.id, n.title]),
    world: () => worldData().entries.map((e) => [e.id, `${e.name} (${WORLD_TYPES[e.type]?.label || e.type})`]),
  };
  target.classList.toggle("hidden", mode === "draft");
  if (mode !== "draft") {
    const keep = target.dataset.mode === mode ? target.value : "";
    target.innerHTML = pickers[mode]().map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join("");
    target.dataset.mode = mode;
    if (keep) target.value = keep;
  }
  const starts = mode === "draft" ? changedSinceHead() : target.value ? [`${mode}:${target.value}`] : [];
  const out = $("imResults");
  if (!starts.length) {
    $("imSummary").textContent = mode === "draft" ? "Draf sama dengan commit terakhir, jadi belum ada perubahan untuk dianalisis." : "Belum ada yang bisa dipilih.";
    return (out.innerHTML = "");
  }
  const { label } = buildImpactGraph();
  const hits = impactFrom(starts).sort((a, b) => b.score - a.score);
  $("imSummary").textContent =
    (mode === "draft"
      ? `${starts.length} bagian berubah sejak commit terakhir: ${starts.map((k) => label.get(k)).join(", ")}. `
      : `Titik awal: ${label.get(starts[0])}. `) + (hits.length ? `${hits.length} bagian lain berpotensi terdampak.` : "Tidak ada bagian lain yang terhubung.");
  out.innerHTML = Object.keys(IM_KIND)
    .map((kind) => {
      const rows = hits.filter((h) => h.kind === kind);
      if (!rows.length) return "";
      return (
        `<h3 class="pr-title">${IM_KIND[kind]} (${rows.length})</h3>` +
        rows
          .map(
            (h) =>
              `<button class="imrow lv-${h.level}" data-kind="${h.kind}" data-id="${esc(h.id)}"><span class="pill">${IM_LEVEL[h.level]}</span><b>${esc(h.name)}</b><small class="muted">${esc(h.why)}</small></button>`,
          )
          .join("")
      );
    })
    .join("");
  out.querySelectorAll(".imrow").forEach((b) => (b.onclick = () => impactOpen(b.dataset.kind, b.dataset.id)));
}

function impactOpen(kind, id) {
  if (kind === "doc") return openDoc(id);
  if (kind === "plot") plotSel = id;
  else {
    const e = worldEntry(id);
    worldType = e.type;
    worldSel = id;
  }
  showTab(kind);
}

$("imMode").addEventListener("change", renderImpact);
$("imTarget").addEventListener("change", renderImpact);
$("imRun").onclick = renderImpact;
