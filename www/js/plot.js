/* ==========================================================================
   Peta Alur Plot — bagan titik plot yang saling terhubung.
   Data: state.plot = { nodes: [{id,title,type,note,x,y,versionId}], edges: [{from,to}] }
   Tiap titik bisa ditautkan ke satu versi (commit) di History.
   ========================================================================== */

const PLOT_TYPES = {
  awal: ["Pembuka", "#556b3a"],
  konflik: ["Konflik", "#9a4b33"],
  twist: ["Twist", "#5d6b73"],
  klimaks: ["Klimaks", "#a8741f"],
  resolusi: ["Resolusi", "#7a6a4f"],
  sub: ["Subplot", "#8a8f5c"],
};
const PW = 176; // lebar kotak
const PH = 80; // tinggi kotak
const GAP_X = 230;
const GAP_Y = 100;

let plotSel = null; // id titik terpilih
let plotFrom = null; // id titik asal saat mode hubungkan
let plotLinking = false;

const snapPlot = () => clone(plotData()); // salinan plot yang disimpan di setiap commit
const plotData = () => (state.plot ||= { nodes: [], edges: [] });
const plotNode = (id) => plotData().nodes.find((n) => n.id === id);
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function plotColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (v) => css.getPropertyValue(v).trim();
  return {
    bg: get("--bg"),
    panel: get("--panel"),
    ink: get("--ink"),
    muted: get("--muted"),
    accent: get("--accent"),
    good: get("--good"),
    bad: get("--bad"),
    warn: get("--warn"),
    soft: get("--soft"),
  };
}

/* Membuat isi SVG. Dipakai untuk tampilan layar dan ekspor file. */
function plotMarkup(c, p = plotData(), diff = null) {
  const N = (id) => p.nodes.find((n) => n.id === id);
  let s = `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c.muted}"/></marker></defs>`;

  p.edges.forEach((e, i) => {
    const a = N(e.from);
    const b = N(e.to);
    if (!a || !b) return;
    const x1 = a.x + PW,
      y1 = a.y + PH / 2,
      x2 = b.x,
      y2 = b.y + PH / 2;
    const k = Math.max(40, Math.abs(x2 - x1) / 2);
    const d = `M${x1} ${y1}C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}`;
    const es = diff?.edges[e.from + ">" + e.to];
    const col = es === "added" ? c.good : es === "removed" ? c.bad : c.muted;
    s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2"${es === "removed" ? ' stroke-dasharray="6 4"' : ""} marker-end="url(#arr)"/>`;
    if (!diff)
      s += `<path class="pedge" data-edge="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="14"/>`;
  });

  p.nodes.forEach((n) => {
    const t = PLOT_TYPES[n.type] || PLOT_TYPES.awal;
    const v = state.versions.find((x) => x.id === n.versionId);
    const on = !diff && (n.id === plotSel || n.id === plotFrom);
    const ds = diff?.nodes[n.id];
    const dc = state.docs?.find((x) => x.id === n.docId);
    const sc =
      ds === "added"
        ? c.good
        : ds === "removed"
          ? c.bad
          : ds === "changed"
            ? c.warn
            : on
              ? c.accent
              : c.muted;
    const sw = on || ds ? 2.5 : 1;
    const label = { added: "baru", removed: "dihapus", changed: "diubah" }[ds];
    s += `<g class="pnode" data-id="${n.id}" transform="translate(${n.x} ${n.y})" opacity="${ds === "removed" ? 0.7 : 1}">
      <rect width="${PW}" height="${PH}" rx="9" fill="${c.panel}" stroke="${sc}" stroke-width="${sw}"${ds === "removed" ? ' stroke-dasharray="5 4"' : ""}/>
      <rect width="7" height="${PH}" rx="3" fill="${t[1]}"/>
      <text x="20" y="28" font-size="14" font-weight="600" fill="${c.ink}">${esc(clip(n.title, 20))}</text>
      ${dc ? `<text x="20" y="68" font-size="11" fill="${c.muted}">§ ${esc(clip(dc.title, 24))}</text>` : ""}
      <text x="20" y="48" font-size="12" fill="${c.muted}">${t[0]}${v ? " · v" + esc(v.version) : ""}${label ? " · " + label : ""}</text>
    </g>`;
  });
  return s;
}

function plotSize() {
  const n = plotData().nodes;
  return [Math.max(900, ...n.map((x) => x.x + PW + 60)), Math.max(480, ...n.map((x) => x.y + PH + 60))];
}

function drawPlot() {
  const svg = $("plotSvg");
  const [w, h] = plotSize();
  svg.setAttribute("width", w);
  svg.setAttribute("height", h);
  svg.innerHTML = plotMarkup(plotColors());
  $("plotEmpty").classList.toggle("hidden", plotData().nodes.length > 0);
}

function renderPlot() {
  const n = plotNode(plotSel);
  if (!n) plotSel = null;
  $("plotForm").classList.toggle("hidden", !n);
  $("plotDoc").innerHTML =
    `<option value="">— belum ditautkan —</option>` +
    outline()
      .map((d) => `<option value="${d.id}">${d.type === "scene" ? "   ↳ " : ""}${esc(d.title)}</option>`)
      .join("");
  $("plotVersion").innerHTML =
    `<option value="">— belum ditautkan —</option>` +
    state.versions
      .map((v) => `<option value="${v.id}">v${esc(v.version)} — ${esc(v.title)}</option>`)
      .join("");
  if (n) {
    $("plotTitle").value = n.title;
    $("plotType").value = n.type;
    $("plotNote").value = n.note || "";
    $("plotVersion").value = n.versionId || "";
    $("plotDoc").value = n.docId || "";
  }
  $("plotLinkBtn").classList.toggle("primary", plotLinking);
  $("plotHint").textContent = plotLinking
    ? plotFrom
      ? "Pilih titik tujuan untuk membuat panah."
      : "Pilih titik asal, lalu titik tujuan."
    : "Seret kotak untuk memindahkan. Klik kotak untuk mengedit. Klik dua kali pada panah untuk menghapusnya.";
  drawPlot();
}

async function plotAdd() {
  const p = plotData();
  const parent = plotNode(plotSel);
  const kids = parent ? p.edges.filter((e) => e.from === parent.id).length : 0;
  const node = {
    id: uid(),
    title: "Titik plot baru",
    type: parent ? "konflik" : "awal",
    note: "",
    versionId: "",
    x: parent ? parent.x + GAP_X : 40 + (p.nodes.length % 4) * GAP_X,
    y: parent ? parent.y + kids * GAP_Y : 40 + Math.floor(p.nodes.length / 4) * GAP_Y,
  };
  p.nodes.push(node);
  if (parent) p.edges.push({ from: parent.id, to: node.id }); // otomatis tersambung dari titik terpilih
  plotSel = node.id;
  renderPlot(); // render dulu agar ketikan pengguna tidak tertimpa
  await persist();
  $("plotTitle").focus();
  $("plotTitle").select();
}

async function plotSave() {
  const n = plotNode(plotSel);
  if (!n) return;
  n.title = $("plotTitle").value.trim() || "Tanpa judul";
  n.type = $("plotType").value;
  n.note = $("plotNote").value;
  n.versionId = $("plotVersion").value;
  n.docId = $("plotDoc").value;
  renderPlot(); // render dulu agar ketikan pengguna tidak tertimpa
  await persist();
}

async function plotDelete() {
  const n = plotNode(plotSel);
  if (!n) return;
  const ok = await confirmDialog(`Hapus titik "${n.title}" beserta panahnya?`, {
    title: "Hapus titik plot",
    ok: "Hapus",
    danger: true,
  });
  if (!ok) return;
  const p = plotData();
  p.nodes = p.nodes.filter((x) => x.id !== n.id);
  p.edges = p.edges.filter((e) => e.from !== n.id && e.to !== n.id);
  plotSel = null;
  await persist();
  renderPlot();
}

/* Susun otomatis: kolom = kedalaman dari titik pembuka, baris = urutan di kolom. */
async function plotLayout() {
  const p = plotData();
  const depth = {};
  const calc = (id, seen = new Set()) => {
    if (depth[id] != null) return depth[id];
    if (seen.has(id)) return 0; // aman untuk alur yang berputar
    seen.add(id);
    const parents = p.edges.filter((e) => e.to === id).map((e) => e.from);
    return (depth[id] = Math.max(-1, ...parents.map((f) => calc(f, seen))) + 1);
  };
  const rows = {};
  p.nodes.forEach((n) => {
    const d = calc(n.id);
    rows[d] = (rows[d] ?? -1) + 1;
    n.x = 40 + d * GAP_X;
    n.y = 40 + rows[d] * GAP_Y;
  });
  await persist();
  renderPlot();
}

function plotClick(n) {
  if (!plotLinking) {
    plotSel = n.id;
    return renderPlot();
  }
  if (!plotFrom) {
    plotFrom = n.id;
    return renderPlot();
  }
  const p = plotData();
  const exists = p.edges.some((e) => e.from === plotFrom && e.to === n.id);
  if (plotFrom !== n.id && !exists) p.edges.push({ from: plotFrom, to: n.id });
  plotFrom = null;
  plotLinking = false;
  persist().then(renderPlot);
}

function plotExport() {
  const [w, h] = plotSize();
  const c = plotColors();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Hanken Grotesk, Arial, sans-serif"><rect width="100%" height="100%" fill="${c.bg}"/>${plotMarkup(c)}</svg>`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  a.download = "peta-plot-" + new Date().toISOString().slice(0, 10) + ".svg";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* --- Interaksi ------------------------------------------------------------ */
$("plotSvg").addEventListener("pointerdown", (e) => {
  const g = e.target.closest(".pnode");
  if (!g) return;
  const svg = $("plotSvg");
  const n = plotNode(g.dataset.id);
  const box = svg.getBoundingClientRect();
  const dx = e.clientX - box.left - n.x;
  const dy = e.clientY - box.top - n.y;
  const startX = e.clientX,
    startY = e.clientY;
  let moved = false;
  svg.setPointerCapture(e.pointerId);

  const move = (ev) => {
    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
    moved = true;
    n.x = Math.max(0, Math.round((ev.clientX - box.left - dx) / 10) * 10);
    n.y = Math.max(0, Math.round((ev.clientY - box.top - dy) / 10) * 10);
    drawPlot();
  };
  const up = async () => {
    svg.removeEventListener("pointermove", move);
    svg.removeEventListener("pointerup", up);
    if (moved) {
      await persist();
      renderPlot();
    } else plotClick(n);
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerup", up);
});

$("plotSvg").addEventListener("dblclick", async (e) => {
  const el = e.target.closest("[data-edge]");
  if (!el) return;
  if (!(await confirmDialog("Hapus panah ini?", { title: "Hapus panah", ok: "Hapus", danger: true }))) return;
  plotData().edges.splice(Number(el.dataset.edge), 1);
  await persist();
  renderPlot();
});

$("plotType").innerHTML = Object.entries(PLOT_TYPES)
  .map(([k, v]) => `<option value="${k}">${v[0]}</option>`)
  .join("");
$("plotAdd").onclick = plotAdd;
$("plotSave").onclick = plotSave;
$("plotDelete").onclick = plotDelete;
$("plotLayoutBtn").onclick = plotLayout;
$("plotExport").onclick = plotExport;
$("plotLinkBtn").onclick = () => {
  plotLinking = !plotLinking;
  plotFrom = null;
  renderPlot();
};
$("plotOpenVersion").onclick = () => {
  const n = plotNode(plotSel);
  if (!n?.versionId) return toast("Titik ini belum ditautkan ke versi.", "warn");
  selectedVersionId = n.versionId;
  showTab("history");
  renderHistory();
};
$("plotOpenDoc").onclick = () => {
  const n = plotNode(plotSel);
  if (!n?.docId || !docById(n.docId)) return toast("Titik ini belum ditautkan ke bab atau adegan.", "warn");
  openDoc(n.docId);
};

(function enablePlotBoxPan() {
  const svg = $("plotSvg");
  if (!svg) return;
  const box = svg.closest(".plotbox") || svg.parentElement;
  if (!box) return;

  let isPanning = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  svg.addEventListener("pointerdown", (e) => {
    if (e.target.closest("[data-edge], [data-node], .plot-node, circle, rect, text")) return;
    isPanning = true;
    startX = e.clientX;
    startY = e.clientY;
    startScrollLeft = box.scrollLeft;
    startScrollTop = box.scrollTop;
    svg.classList.add("is-panning");
  });

  window.addEventListener("pointermove", (e) => {
    if (!isPanning) return;
    box.scrollLeft = startScrollLeft - (e.clientX - startX);
    box.scrollTop = startScrollTop - (e.clientY - startY);
  });

  window.addEventListener("pointerup", () => {
    if (!isPanning) return;
    isPanning = false;
    svg.classList.remove("is-panning");
  });
})();
