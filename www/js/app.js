/* ==========================================================================
   app.js — state novel yang sedang dibuka dan semua aksi: commit, restore,
   branch, merge, snapshot, backup, serta pemasangan event handler.
   Modul lain: db.js (penyimpanan), diff.js (diff & merge), ui.js (tampilan).
   ========================================================================== */

let state; // seluruh data novel yang dibuka
let locked = false;
let currentTab = "write";
let selectedVersionId = null;
const sampleText = `Pagi itu, keributan pecah di dermaga Canggu.\n\nSawung berdiri di antara kerumunan. Matanya mengikuti gerak seorang lelaki yang berusaha menyelinap di antara para pedagang.\n\nIa tidak langsung bertindak. Ada sesuatu yang ganjil dari cara lelaki itu menghindari tatapan orang-orang.\n\nHari itu akan menjadi awal dari sesuatu yang tidak pernah ia bayangkan.`;
function seed(name = "Novel Baru", sample = true) {
  const t = Date.now();
  return {
    project: name,
    author: "",
    activeBranch: "main",
    branches: [{ name: "main", head: null, created: t }],
    activeVersion: null,
    draft: { title: sample ? "Bab 1 — Awal Perjalanan" : "Bab 1", content: sample ? sampleText : "" },
    versions: [],
    tags: [],
    snapshots: [],
  };
}
async function persist() {
  if (!state || AUTH.deleted) return; // akun sedang dihapus
  syncEditor();
  await dbSet();
  if (typeof abMarkDirty === "function") abMarkDirty();
  if (typeof activityTick === "function") activityTick();
  $("saveState").textContent = "Tersimpan lokal · " + new Date().toLocaleTimeString(UI_LOCALE);
}

/* Versi aktif = head branch yang sedang dibuka. */
function getHead() {
  return headOf(state.activeBranch);
}
function headOf(branchName) {
  const b = state.branches.find((x) => x.name === branchName);
  return b?.head ? state.versions.find((v) => v.id === b.head) || null : null;
}
const active = () => getHead();
function syncActiveVersion() {
  state.activeVersion = getHead()?.id || null;
}

/* Nomor versi berikutnya; melewati nomor yang sudah dipakai di branch lain. */
function versionNumber(parent, bump) {
  let [a, b] = parent ? parent.version.split(".").map(Number) : [1, -1];
  if (parent && bump === "major") {
    a++;
    b = 0;
  } else b++;
  while (state.versions.some((v) => v.version === `${a}.${b}`)) b++;
  return `${a}.${b}`;
}

/* Satu-satunya tempat versi baru dibuat (commit, restore, merge). */
async function addVersion({
  title,
  message = "",
  status = "draft",
  bump = "patch",
  content,
  docs,
  plot,
  world,
  extra = {},
}) {
  const parent = getHead();
  const stats = diffStats(parent?.content || "", content);
  const v = {
    id: uid(),
    version: versionNumber(parent, bump),
    title,
    content,
    docs,
    message,
    date: now(),
    timestamp: Date.now(),
    branch: state.activeBranch,
    words: docs ? docsWords(docs) : words(content),
    added: stats.added,
    deleted: stats.deleted,
    statsV: 2,
    status,
    parentId: parent?.id || null,
    plot,
    world,
    ...extra,
  };
  state.versions.push(v);
  state.branches.find((b) => b.name === state.activeBranch).head = v.id;
  state.activeVersion = v.id;
  return v;
}

/* Versi lama menyimpan selisih bersih; hitung ulang sebagai kata yang benar-benar berubah. */
function refreshVersionStats() {
  const byId = new Map(state.versions.map((v) => [v.id, v]));
  for (const v of state.versions) {
    if (v.statsV === 2) continue;
    const s = diffStats(byId.get(v.parentId)?.content || "", v.content || "");
    Object.assign(v, { added: s.added, deleted: s.deleted, statsV: 2 });
  }
}

async function switchBranch(name) {
  await persist();
  state.activeBranch = name;
  delete state.pendingMerge; // merge yang belum di-commit dibatalkan saat pindah branch
  const head = getHead();
  if (head) {
    applyVersion(head);
    if (head.plot) state.plot = clone(head.plot);
    if (head.world) state.world = clone(head.world);
  }
  syncActiveVersion();
  await persist();
  render();
  setStatus("Branch: " + name);
}

function openCommit() {
  if (locked) return toast("Naskah terkunci. Buka kunci terlebih dahulu.", "warn");
  $("modal").classList.remove("hidden");
  $("commitTitle").value = "Revisi naskah";
  $("commitMessage").value = "";
}

async function commit() {
  syncEditor();
  if (state.pendingMerge && hasConflictMarkers(compile())) {
    const ok = await confirmDialog(
      "Naskah masih memuat penanda konflik (<<<<<<<, =======, >>>>>>>). Tetap di-commit?",
      {
        title: "Konflik belum selesai",
        ok: "Tetap commit",
      },
    );
    if (!ok) return;
  }
  const v = await addVersion({
    title: $("commitTitle").value.trim() || "Revisi tanpa judul",
    message: $("commitMessage").value.trim(),
    status: $("commitStatus").value,
    bump: $("bump").value,
    content: compile(),
    docs: clone(state.docs),
    plot: snapPlot(),
    world: snapWorld(),
    extra: state.pendingMerge ? { mergeParent: state.pendingMerge.parent } : {},
  });
  delete state.pendingMerge;
  await persist();
  $("modal").classList.add("hidden");
  selectedVersionId = v.id;
  render();
  setStatus("Commit v" + v.version + " tersimpan.");
  abNotify();
  syncNotify();
}

async function restore() {
  const v = state.versions.find((x) => x.id === $("restoreSource").value);
  if (!v) return;
  const n = await addVersion({
    title: "Restore dari v" + v.version,
    message: $("restoreNote").value.trim() || "Memulihkan versi sebelumnya.",
    status: "review",
    content: v.content,
    docs: v.docs ? clone(v.docs) : legacyDocs(v),
    plot: v.plot ? clone(v.plot) : snapPlot(),
    world: v.world ? clone(v.world) : snapWorld(),
    extra: { restoredFrom: v.id },
  });
  applyVersion(n);
  state.plot = clone(n.plot);
  state.world = clone(n.world);
  await persist();
  render();
  setStatus("Restore dibuat sebagai v" + n.version + ".");
  abNotify();
  syncNotify();
}

async function makeSnapshot() {
  const v = active();
  state.snapshots.push({
    id: uid(),
    title: state.project,
    content: compile(),
    version: v?.version || "uncommitted",
    date: now(),
  });
  await persist();
  toast("Snapshot tersimpan di workspace lokal.", "ok");
}
async function createBranch() {
  const name = $("branchName").value.trim();
  if (!name) return toast("Isi nama branch.", "warn");
  if (state.branches.some((b) => b.name === name)) return toast("Nama branch sudah ada.", "warn");
  const head = getHead();
  state.branches.push({ name, head: head?.id || null, created: Date.now() });
  $("branchName").value = "";
  await switchBranch(name);
  render();
}

/* Merge tiga arah dari branch sumber ke branch yang sedang dibuka.
   ours = draf sekarang, theirs = head sumber, base = leluhur bersama keduanya. */
async function merge() {
  const source = $("mergeSource").value;
  const target = state.activeBranch;
  if (!source) return toast("Belum ada branch lain untuk digabungkan.", "warn");
  if (locked) return toast("Naskah terkunci. Buka kunci terlebih dahulu.", "warn");
  const theirs = headOf(source);
  if (!theirs) return toast(`Branch ${source} belum memiliki commit.`, "warn");
  await persist();
  const ours = getHead();
  const baseId = ours ? commonAncestor(state.versions, ours.id, theirs.id) : null;
  if (baseId === theirs.id && compile() === ours.content)
    return toast(`${target} sudah memuat semua perubahan dari ${source}.`, "info");
  const ok = await confirmDialog(
    `Gabungkan perubahan dari ${source} ke ${target}? Perubahan di draf yang belum di-commit tetap dipertahankan.`,
    { title: "Merge branch", ok: "Merge" },
  );
  if (!ok) return;

  const baseV = state.versions.find((v) => v.id === baseId);
  const names = { ours: target, theirs: source };
  const docsResult = mergeDocs(
    baseV ? baseV.docs || legacyDocs(baseV) : [],
    clone(state.docs),
    theirs.docs || legacyDocs(theirs),
    names,
  );
  let choices = {};
  if (docsResult.conflicts.length) {
    choices = await conflictDialog(docsResult.conflicts, names);
    if (!choices) return toast("Merge dibatalkan.", "info");
  }
  const plotResult = mergePlots(baseV?.plot, state.plot, theirs.plot);
  state.docs = resolveDocs(docsResult, choices);
  state.plot = plotResult.plot;
  const worldResult = mergeWorld(baseV?.world, worldData(), theirs.world);
  state.world = worldResult.world;
  if (!docById(state.activeDoc)) state.activeDoc = state.docs[0].id;
  loadActiveDoc();

  const withMarkers = docsResult.conflicts.some((c) => choices[c.id] === "markers");
  const note = [
    docsResult.conflicts.length ? `${docsResult.conflicts.length} bagian bentrok diselesaikan` : "",
    worldResult.conflicts ? `${worldResult.conflicts} catatan dunia bentrok (memakai ${target})` : "",
    plotResult.conflicts ? `${plotResult.conflicts} titik plot bentrok (memakai ${target})` : "",
  ].filter(Boolean);
  if (withMarkers) {
    state.pendingMerge = { source, parent: theirs.id };
    await persist();
    render();
    showTab("write");
    openCommit();
    $("commitTitle").value = `Merge ${source} ke ${target}`;
    $("commitMessage").value = "Selesaikan penanda konflik di editor sebelum commit.";
    return toast("Ada penanda konflik (<<<<<<<). Rapikan di editor, lalu commit.", "warn", 9000);
  }
  const v = await addVersion({
    title: `Merge ${source} ke ${target}`,
    message: ["Menggabungkan head branch " + source + ".", ...note].join(" "),
    status: "review",
    content: compile(),
    docs: clone(state.docs),
    plot: snapPlot(),
    world: snapWorld(),
    extra: { mergeParent: theirs.id },
  });
  await persist();
  selectedVersionId = v.id;
  render();
  showTab("history");
  abNotify();
  syncNotify();
  toast(`Merge selesai sebagai v${v.version}.${note.length ? " " + note.join("; ") + "." : ""}`, "ok", 6500);
}

async function loadWorkspace(name) {
  state = await dbGet();
  if (!state) {
    state = seed(name, false);
    await dbSet();
  }
  state.versions ||= [];
  state.branches ||= [{ name: "main", head: null }];
  state.tags ||= [];
  state.snapshots ||= [];
  refreshVersionStats();
  // reset kondisi sementara milik novel sebelumnya
  selectedVersionId = null;
  plotSel = plotFrom = null;
  plotLinking = false;
  locked = false;
  $("editor").readOnly = false;
  $("lockBtn").textContent = "Kunci naskah";
  $("commitBtn").disabled = $("quickCommit").disabled = false;
  normalizeState();
  loadActiveDoc();
  render();
  showTab("write");
  activityOpen(); // titik awal hitungan kata hari ini untuk novel yang baru dibuka
}
async function init() {
  db = await openDB();
  await authGate();
  await projectsLoad();
  await abInit();
  await syncInit();
  if (PROJ.active) await loadWorkspace(PROJ.active.name);
  renderProjectSelect();
  setStatus("● Penyimpanan lokal aktif");
  activityOpen();
  if (AUTH.fresh) showTab("home"); // setelah login/daftar: mulai dari Beranda
  if (!state) showTab("home"); // belum ada novel: tetap di Beranda
  const back = sessionStorage.getItem("ns-open-tab");
  if (back) {
    sessionStorage.removeItem("ns-open-tab");
    back.startsWith("account:") ? showAccount(back.slice(8)) : showTab(back);
  }
}
document.querySelectorAll(".nav button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
$("commitBtn").onclick = openCommit;
$("quickCommit").onclick = openCommit;
$("confirmCommit").onclick = commit;
$("cancelModal").onclick = () => $("modal").classList.add("hidden");
$("historySearch").oninput = renderHistory;
$("compareA").onchange = renderCompare;
$("compareB").onchange = renderCompare;
$("restoreBtn").onclick = restore;
$("createBranch").onclick = createBranch;
$("mergeBtn").onclick = merge;
$("newSnapshot").onclick = makeSnapshot;
$("saveProject").onclick = async () => {
  state.project = $("projectInput").value.trim() || "Novel Baru";
  state.author = $("authorInput").value.trim();
  await persist();
  render();
};
$("tagBtn").onclick = async () => {
  const v = active();
  if (!v) return toast("Buat commit terlebih dahulu.", "warn");
  const name = $("tagInput").value.trim();
  if (!name) return;
  state.tags.push({ name, version: v.version, versionId: v.id });
  $("tagInput").value = "";
  await persist();
  renderTags();
};
$("saveApproval").onclick = async () => {
  const v = active();
  if (!v) return toast("Belum ada versi.", "warn");
  v.status = $("approvalSelect").value;
  await persist();
  render();
};
