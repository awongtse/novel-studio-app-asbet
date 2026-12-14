/* ==========================================================================
   Pohon versi (tab History) + perbandingan plot antar versi (tab Compare).
   Setiap commit menyimpan salinan plot (version.plot), sehingga plot juga
   bisa ditelusuri dan dipulihkan seperti naskahnya.
   ========================================================================== */

/* Warna jalur branch mengikuti palet yang sedang dipakai. */
const laneColors = () => {
  const css = getComputedStyle(document.documentElement);
  return ["--accent", "--bad", "--warn", "--muted", "--good", "--ink"].map((v) =>
    css.getPropertyValue(v).trim(),
  );
};
const ROW = 50; // tinggi satu baris versi
const LANE_W = 26; // jarak antar jalur branch
const PAD = 26;

/* --- Pohon versi ---------------------------------------------------------- */
function renderTree() {
  const svg = $("treeSvg");
  const c = plotColors();
  const vs = [...state.versions].reverse(); // terbaru di atas
  $("treeEmpty").classList.toggle("hidden", vs.length > 0);
  if (!vs.length) {
    svg.setAttribute("height", 0);
    $("treeActions").innerHTML = "";
    return;
  }

  const lanes = state.branches.map((b) => b.name);
  const lane = (v) => Math.max(0, lanes.indexOf(v.branch));
  const lanePalette = laneColors();
  const color = (v) => lanePalette[lane(v) % lanePalette.length];
  const pos = {};
  vs.forEach((v, i) => (pos[v.id] = { x: PAD + lane(v) * LANE_W, y: PAD + i * ROW }));
  const textX = PAD + lanes.length * LANE_W + 14;
  const W = Math.max(720, textX + 440);
  const H = PAD * 2 + (vs.length - 1) * ROW;
  svg.setAttribute("width", W);
  svg.setAttribute("height", H);

  const link = (a, b, col) => {
    const m = (a.y + b.y) / 2;
    return `<path d="M${a.x} ${a.y}C${a.x} ${m} ${b.x} ${m} ${b.x} ${b.y}" fill="none" stroke="${col}" stroke-width="2.5"/>`;
  };
  const redo = (a, b) =>
    `<path d="M${a.x} ${a.y}C${a.x - 24} ${a.y} ${b.x - 24} ${b.y} ${b.x} ${b.y}" fill="none" stroke="${c.muted}" stroke-width="1.5" stroke-dasharray="4 4"/>`;

  let s = "";
  vs.forEach((v) => {
    const p = pos[v.id];
    s += `<rect class="trow" data-id="${v.id}" x="0" y="${p.y - ROW / 2}" width="100%" height="${ROW}" fill="${v.id === selectedVersionId ? c.soft : "transparent"}"/>`;
  });
  vs.forEach((v) => {
    if (pos[v.parentId]) s += link(pos[v.parentId], pos[v.id], color(v));
    if (pos[v.mergeParent])
      s += link(pos[v.mergeParent], pos[v.id], color(vs.find((x) => x.id === v.mergeParent))); // garis merge
    if (pos[v.restoredFrom]) s += redo(pos[v.restoredFrom], pos[v.id]); // garis putus = hasil restore
  });
  vs.forEach((v) => {
    const p = pos[v.id];
    const active = v.id === state.activeVersion;
    const tags = state.tags
      .filter((t) => t.versionId === v.id)
      .map((t) => "◆ " + t.name)
      .join("  ");
    s += `<circle cx="${p.x}" cy="${p.y}" r="${active ? 9 : 7}" fill="${color(v)}" stroke="${active ? c.ink : c.panel}" stroke-width="2.5"/>`;
    s += `<text x="${textX}" y="${p.y - 3}" font-size="14" fill="${c.ink}"><tspan font-weight="700" fill="${color(v)}">v${esc(v.version)}</tspan>  ${esc(clip(v.title, 38))}${active ? "  (aktif)" : ""}</text>`;
    s += `<text x="${textX}" y="${p.y + 15}" font-size="12" fill="${c.muted}">${esc(v.branch)}${v.mergeParent ? " (merge)" : ""} · ${esc(v.date)} · ${esc(v.status)} · +${v.added || 0}/−${v.deleted || 0} kata${tags ? " · " + esc(tags) : ""}</text>`;
  });
  svg.innerHTML = s;

  const sel = state.versions.find((v) => v.id === selectedVersionId);
  $("treeActions").innerHTML = sel
    ? `<span><b>v${esc(sel.version)}</b> ${esc(sel.title)}</span><button class="primary" id="treeRestore">Pulihkan versi ini</button><button id="treeCompare">Bandingkan dengan sebelumnya</button><button id="treePartial">Pulihkan sebagian…</button>`
    : `<span class="muted small">Klik sebuah versi untuk memulihkan atau membandingkannya.</span>`;
  if (sel) {
    $("treePartial").onclick = () => partialDialog(sel);
    $("treeRestore").onclick = () => {
      $("restoreSource").value = sel.id;
      showTab("restore");
    };
    $("treeCompare").onclick = () => {
      if (!sel.parentId) return toast("Ini versi pertama, belum ada versi sebelumnya.", "info");
      $("compareA").value = sel.parentId;
      $("compareB").value = sel.id;
      showTab("compare");
    };
  }
}

$("treeSvg").addEventListener("click", (e) => {
  const row = e.target.closest(".trow");
  if (!row) return;
  selectedVersionId = row.dataset.id;
  renderHistory();
});

/* --- Perbandingan plot ---------------------------------------------------- */
function plotDiff(a, b) {
  const key = (e) => e.from + ">" + e.to;
  const diff = { nodes: {}, edges: {} };
  const merged = { nodes: [], edges: [] };
  const oldNode = new Map(a.nodes.map((n) => [n.id, n]));
  b.nodes.forEach((n) => {
    const o = oldNode.get(n.id);
    merged.nodes.push(n);
    if (!o) diff.nodes[n.id] = "added";
    else if (o.title !== n.title || o.type !== n.type || (o.note || "") !== (n.note || ""))
      diff.nodes[n.id] = "changed";
  });
  a.nodes.forEach((n) => {
    if (!b.nodes.some((x) => x.id === n.id)) {
      merged.nodes.push(n);
      diff.nodes[n.id] = "removed";
    }
  });
  const ka = new Set(a.edges.map(key));
  const kb = new Set(b.edges.map(key));
  b.edges.forEach((e) => {
    merged.edges.push(e);
    if (!ka.has(key(e))) diff.edges[key(e)] = "added";
  });
  a.edges.forEach((e) => {
    if (!kb.has(key(e))) {
      merged.edges.push(e);
      diff.edges[key(e)] = "removed";
    }
  });
  return { merged, diff };
}

/* Dipanggil dari renderCompare(): ringkasan per bab + perbandingan plot. */
function renderCompareExtras() {
  renderDocDiff();
  renderPlotCompare();
}

function renderPlotCompare() {
  const a = state.versions.find((v) => v.id === $("compareA").value);
  const b = state.versions.find((v) => v.id === $("compareB").value);
  const svg = $("plotDiffSvg");
  const note = $("plotDiffSummary");
  svg.innerHTML = "";
  svg.setAttribute("height", 0);
  if (!a || !b) return (note.textContent = "Pilih dua versi untuk membandingkan plot.");
  if (!a.plot || !b.plot)
    return (note.textContent =
      "Salah satu versi dibuat sebelum snapshot plot ada. Commit berikutnya akan menyimpan plot otomatis.");

  const { merged, diff } = plotDiff(a.plot, b.plot);
  const count = (o, t) => Object.values(o).filter((x) => x === t).length;
  note.textContent =
    `Plot v${a.version} → v${b.version}: ${count(diff.nodes, "added")} titik baru, ${count(diff.nodes, "removed")} dihapus, ` +
    `${count(diff.nodes, "changed")} diubah; panah +${count(diff.edges, "added")} / −${count(diff.edges, "removed")}. ` +
    `Hijau = baru, oranye = diubah, merah putus-putus = dihapus.`;
  svg.setAttribute("width", Math.max(900, ...merged.nodes.map((n) => n.x + PW + 60)));
  svg.setAttribute("height", Math.max(260, ...merged.nodes.map((n) => n.y + PH + 60)));
  svg.innerHTML = plotMarkup(plotColors(), merged, diff);
}

$("compareA").onchange = renderCompare;
$("compareB").onchange = renderCompare;
