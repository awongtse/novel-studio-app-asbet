/* ==========================================================================
   sync.js — sinkronisasi cloud ke server mandiri (server/sync_server.py).
   Satu novel = satu objek di server dengan nomor revisi (rev). Alur sinkron:
     - server belum punya         -> unggah
     - rev sama, ada perubahan    -> unggah (If-Match)
     - rev server lebih baru, lokal tidak berubah -> ambil
     - keduanya berubah           -> merge tiga arah (base = keadaan sinkron terakhir)
       memakai mesin merge yang sama dengan merge branch; bentrok naskah
       ditampilkan di dialog konflik. Riwayat versi digabung (gabungan, tidak ada yang hilang).
   ========================================================================== */

const SYNC = { cfg: { url: "", token: "", auto: false, minutes: 10 }, busy: false, last: 0, note: "", timer: null, soon: null };
const syncCfgKey = () => "ns-sync-" + AUTH.current.id;

function syncSaveCfg() {
  try {
    localStorage.setItem(syncCfgKey(), JSON.stringify(SYNC.cfg));
  } catch (e) {
    /* penyimpanan penuh/ditolak: abaikan */
  }
}

async function syncApi(path, { method = "GET", body, ifMatch } = {}) {
  let res;
  try {
    res = await fetch(SYNC.cfg.url.replace(/\/+$/, "") + path, {
      method,
      headers: { Authorization: "Bearer " + SYNC.cfg.token, "Content-Type": "application/json", ...(ifMatch != null ? { "If-Match": String(ifMatch) } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Tidak bisa menghubungi server (periksa URL, server berjalan, dan HTTPS/HTTP).");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
  return data;
}

/* Tanda tangan perubahan: bila berbeda dari yang tersimpan saat sinkron terakhir, berarti ada perubahan lokal. */
const syncSig = (s) =>
  JSON.stringify({
    d: s.docs, p: s.plot ?? null, w: s.world ?? null,
    h: (s.branches || []).map((b) => [b.name, b.head]),
    v: (s.versions || []).length, t: (s.tags || []).length, n: (s.snapshots || []).length, r: (s.reviews || []).length, j: s.project,
  });
const syncBase = (s) => ({
  docs: clone(s.docs), plot: clone(s.plot), world: clone(s.world),
  heads: (s.branches || []).map((b) => [b.name, b.head]), project: s.project,
});
function syncUpload() {
  syncEditor();
  const o = clone(state);
  delete o.sync; // metadata lokal, tidak ikut ke server
  delete o.pendingMerge;
  return o;
}

async function syncPush(rev) {
  const res = await syncApi(`/novels/${state.sync.id}`, { method: "PUT", ifMatch: rev, body: { state: syncUpload() } });
  Object.assign(state.sync, { rev: res.rev, sig: syncSig(state), base: syncBase(state) });
  await persist();
}

/* Ganti isi novel lokal dengan versi server (tidak ada perubahan lokal yang belum tersinkron). */
async function syncPull(remote) {
  const keep = { activeBranch: state.activeBranch, activeDoc: state.activeDoc, sync: state.sync };
  state = { ...clone(remote.state), ...keep };
  if (!state.branches.some((b) => b.name === state.activeBranch)) state.activeBranch = "main";
  normalizeState();
  Object.assign(state.sync, { rev: remote.rev, sig: syncSig(state), base: syncBase(state) });
  syncActiveVersion();
  loadActiveDoc();
  render();
  PROJ.active.name = state.project;
  await idbPut(projRegKey(), PROJ.list);
  renderProjectSelect();
  await persist();
}

/* Merge tiga arah antara keadaan lokal (ours) dan server (theirs) terhadap base sinkron terakhir. */
async function syncMerge(base, theirs) {
  const names = { ours: "perangkat ini", theirs: "server" };
  const b = base || { docs: [], plot: null, world: null, heads: [], project: state.project };
  const docsRes = mergeDocs(b.docs, clone(state.docs), theirs.docs || [], names);
  let choices = {};
  if (docsRes.conflicts.length) {
    choices = await conflictDialog(docsRes.conflicts, names);
    if (!choices) return null;
  }
  state.docs = resolveDocs(docsRes, choices);
  state.plot = mergePlots(b.plot, plotData(), theirs.plot).plot;
  state.world = mergeWorld(b.world, worldData(), theirs.world).world;

  const key = (x) => x.id ?? JSON.stringify(x);
  const union = (a, c) => [...new Map([...(a || []), ...(c || [])].map((x) => [key(x), x])).values()];
  state.versions = union(state.versions, theirs.versions).sort((x, y) => x.timestamp - y.timestamp);
  state.tags = union(state.tags, theirs.tags);
  state.snapshots = union(state.snapshots, theirs.snapshots);
  state.reviews = union(state.reviews, theirs.reviews);

  const when = new Map(state.versions.map((v) => [v.id, v.timestamp]));
  const newer = (x, y) => ((when.get(x) || 0) >= (when.get(y) || 0) ? x : y);
  const diverged = [];
  const theirBranches = theirs.branches || [];
  state.branches = [...new Set([...state.branches.map((x) => x.name), ...theirBranches.map((x) => x.name)])].map((n) => {
    const o = state.branches.find((x) => x.name === n);
    const t = theirBranches.find((x) => x.name === n);
    const bh = b.heads.find((h) => h[0] === n)?.[1] ?? null;
    const oh = o?.head ?? null;
    const th = t?.head ?? null;
    const head = oh === th ? oh : oh === bh ? th : th === bh ? oh : (diverged.push(n), newer(oh, th));
    return { ...(o || t), name: n, head };
  });
  if (state.project === b.project && theirs.project) state.project = theirs.project;
  if (!state.branches.some((x) => x.name === state.activeBranch)) state.activeBranch = "main";
  if (!docById(state.activeDoc)) state.activeDoc = state.docs[0].id;
  syncActiveVersion();
  loadActiveDoc();
  render();
  return { diverged, conflicts: docsRes.conflicts.length };
}

async function syncNow(manual = false, attempt = 0) {
  if (SYNC.busy) return;
  if (!SYNC.cfg.url || !SYNC.cfg.token) return manual ? toast("Isi URL server dan token dulu.", "warn") : undefined;
  SYNC.busy = true;
  syncRender();
  try {
    syncEditor();
    plotData();
    worldData();
    const s = (state.sync ||= { id: uid(), rev: 0, sig: "", base: null });
    let remote = null;
    try {
      remote = await syncApi(`/novels/${s.id}`);
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    const changed = syncSig(state) !== s.sig;
    let action = "tidak ada perubahan";
    if (!remote) {
      await syncPush(0);
      action = "diunggah";
    } else if (remote.rev === s.rev) {
      if (changed) {
        await syncPush(remote.rev);
        action = "diunggah";
      }
    } else if (!changed) {
      await syncPull(remote);
      action = "diambil dari server";
    } else {
      const r = await syncMerge(s.base, remote.state);
      if (!r) return toast("Sinkronisasi dibatalkan.", "info");
      await syncPush(remote.rev);
      action = "digabung dengan server" + (r.conflicts ? ` (${r.conflicts} konflik diselesaikan)` : "");
      if (r.diverged.length) toast(`Branch ${r.diverged.join(", ")} berubah di dua perangkat. Ujung branch memakai yang terbaru; versi dari kedua sisi tetap ada di riwayat.`, "warn", 9000);
    }
    SYNC.last = Date.now();
    SYNC.note = action;
    if (manual || action !== "tidak ada perubahan") toast("Sinkronisasi: " + action + ".", "ok", 3500);
  } catch (e) {
    if (e.status === 409 && attempt < 2) return await syncNow(manual, attempt + 1); // server berubah saat kita bekerja: ulangi
    SYNC.note = "gagal: " + e.message;
    toast("Sinkronisasi gagal: " + e.message, "error", 8000);
  } finally {
    SYNC.busy = false;
    syncRender();
  }
}

/* Setelah commit/restore/merge: sinkron sebentar lagi (bila otomatis). */
function syncNotify() {
  if (!SYNC.cfg.auto || !SYNC.cfg.url || !state.sync) return;
  clearTimeout(SYNC.soon);
  SYNC.soon = setTimeout(() => syncNow(false), 2000);
}

async function syncBrowse() {
  const list = await syncApi("/novels");
  if (!list.length) return toast("Belum ada novel di server.", "info");
  const here = state.sync?.id;
  const html =
    `<div class="pr-list">` +
    list.map((n) => `<button class="imrow" data-id="${esc(n.id)}"><b>${esc(n.name)}</b><small class="muted">revisi ${n.rev} · ${new Date(n.updatedAt).toLocaleString(UI_LOCALE)}${n.id === here ? " · novel yang sedang dibuka" : ""}</small></button>`).join("") +
    `</div>`;
  const pending = openDialog({ title: "Novel di server", text: "Pilih novel untuk ditarik sebagai novel baru di perangkat ini.", html, wide: true, buttons: [{ label: "Tutup", value: null, cancel: true }] });
  const back = [...document.querySelectorAll(".dlg")].pop();
  let chosen = null;
  back.querySelectorAll("[data-id]").forEach(
    (b) =>
      (b.onclick = () => {
        chosen = b.dataset.id;
        back.querySelector(".dlg-actions button").click();
      }),
  );
  await pending;
  if (chosen) await syncPullNew(chosen);
}

async function syncPullNew(id) {
  const remote = await syncApi(`/novels/${id}`);
  const st = clone(remote.state);
  st.activeBranch ||= "main";
  st.sync = { id, rev: remote.rev, sig: syncSig(st), base: syncBase(st) };
  const pid = uid();
  const entry = { id: pid, name: st.project, key: AUTH.current.key + ":" + pid };
  PROJ.list.push(entry);
  await idbPut(projRegKey(), PROJ.list);
  await idbPut(entry.key, st);
  await projectOpen(pid);
  toast(`Novel "${st.project}" ditarik dari server.`, "ok");
}

function syncRender() {
  if (!AUTH.current) return;
  $("syUrl").value = SYNC.cfg.url;
  $("syAuto").checked = SYNC.cfg.auto;
  $("syMinutes").value = String(SYNC.cfg.minutes);
  const configured = SYNC.cfg.url && SYNC.cfg.token;
  ["syNow", "syBrowse", "syTest"].forEach((id) => ($(id).disabled = !configured || SYNC.busy));
  const s = state?.sync;
  $("syStatus").textContent = !configured
    ? "Belum dikonfigurasi. Jalankan server/sync_server.py lalu isi URL dan token."
    : SYNC.busy
      ? "Menyinkronkan…"
      : `Server: ${SYNC.cfg.url}. Novel ini: ${s ? `tersinkron (revisi ${s.rev})` : "belum pernah disinkronkan"}.` +
        (SYNC.last ? ` Terakhir: ${new Date(SYNC.last).toLocaleTimeString(UI_LOCALE)} — ${SYNC.note}.` : "");
}

async function syncInit() {
  try {
    Object.assign(SYNC.cfg, JSON.parse(localStorage.getItem(syncCfgKey()) || "{}"));
  } catch (e) {
    /* konfigurasi rusak: pakai bawaan */
  }
  syncRender();
  clearInterval(SYNC.timer);
  SYNC.timer = setInterval(() => {
    const due = Date.now() - SYNC.last >= SYNC.cfg.minutes * 60000;
    if (SYNC.cfg.auto && SYNC.cfg.url && state?.sync && due && syncSig(state) !== state.sync.sig) syncNow(false);
  }, 30000);
  if (SYNC.cfg.auto && SYNC.cfg.url && state?.sync) setTimeout(() => syncNow(false), 1500); // cek server saat dibuka
}

$("sySave").onclick = () => {
  SYNC.cfg.url = $("syUrl").value.trim();
  if ($("syToken").value) SYNC.cfg.token = $("syToken").value;
  $("syToken").value = "";
  syncSaveCfg();
  syncRender();
  toast("Pengaturan sinkronisasi tersimpan di perangkat ini.", "ok");
};
$("syTest").onclick = async () => {
  try {
    await syncApi("/ping");
    toast("Koneksi ke server berhasil.", "ok");
  } catch (e) {
    toast("Koneksi gagal: " + e.message, "error", 8000);
  }
};
$("syNow").onclick = () => syncNow(true);
$("syBrowse").onclick = () => syncBrowse().catch((e) => toast("Gagal membaca server: " + e.message, "error", 8000));
$("syAuto").onchange = () => {
  SYNC.cfg.auto = $("syAuto").checked;
  syncSaveCfg();
};
$("syMinutes").onchange = () => {
  SYNC.cfg.minutes = +$("syMinutes").value;
  syncSaveCfg();
};
