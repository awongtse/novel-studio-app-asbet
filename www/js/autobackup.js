/* ==========================================================================
   autobackup.js — backup otomatis ke folder pilihan lewat File System Access API
   (Chrome/Edge). Struktur: <folder>/NovelStudio/<judul-novel>/<waktu>.json
   plus terbaru.json. Format file sama dengan Backup JSON biasa.
   Pemicu: setiap commit/restore/merge, berkala bila ada perubahan, dan saat
   tab disembunyikan. Folder diingat; izin biasanya perlu dikonfirmasi ulang
   setelah browser dibuka lagi (tombol "Izinkan backup").
   ========================================================================== */

const AB = {
  handle: null,
  granted: false,
  cfg: { enabled: false, minutes: 15, keep: 20, lastAt: 0, lastNote: "" },
  dirty: false,
  busy: false,
  timer: null,
  soon: null,
};
const AB_SUPPORTED = "showDirectoryPicker" in window;
const abCfgKey = () => "ns-ab-" + AUTH.current.id;
const abHandleKey = () => "ab-handle:" + AUTH.current.id;

function abSaveCfg() {
  try {
    localStorage.setItem(abCfgKey(), JSON.stringify(AB.cfg));
  } catch (e) {
    /* penyimpanan penuh/ditolak: abaikan */
  }
}

/* Dipanggil dari persist(): ada perubahan yang belum dicadangkan. */
function abMarkDirty() {
  AB.dirty = true;
}

/* Dipanggil setelah commit/restore/merge: cadangkan segera (ditunda sebentar). */
function abNotify() {
  if (!AB.cfg.enabled || !AB.handle) return;
  clearTimeout(AB.soon);
  AB.soon = setTimeout(() => abRun("versi"), 1200);
}

async function abPermission(interactive) {
  const h = AB.handle;
  if (!h) return (AB.granted = false);
  const opts = { mode: "readwrite" };
  if (!h.queryPermission) return (AB.granted = true);
  if ((await h.queryPermission(opts)) === "granted") return (AB.granted = true);
  if (interactive && (await h.requestPermission(opts)) === "granted") return (AB.granted = true);
  return (AB.granted = false);
}

const abStamp = () => {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
};

async function abWrite(dir, name, text) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text);
  await w.close();
}

/* Simpan hanya `keep` file bertanggal terbaru per novel. */
async function abRotate(dir, keep) {
  const names = [];
  for await (const [name, h] of dir.entries())
    if (h.kind === "file" && /^\d{4}-\d\d-\d\d_/.test(name)) names.push(name);
  names.sort();
  while (names.length > keep) await dir.removeEntry(names.shift());
}

async function abRun(reason, all = false) {
  if (AB.busy || !AB.handle) return false;
  if (!(await abPermission(false))) return (abRender(), false);
  AB.busy = true;
  try {
    syncEditor();
    const root = await AB.handle.getDirectoryHandle("NovelStudio", { create: true });
    let count = 0;
    for (const p of all ? PROJ.list : PROJ.active ? [PROJ.active] : []) {
      const data = p === PROJ.active ? state : await idbGet(p.key);
      if (!data) continue;
      const folder = await root.getDirectoryHandle(
        slugify(data.project) + (p.id === "p1" ? "" : "-" + p.id.slice(0, 4)),
        { create: true },
      );
      const text = JSON.stringify(data, null, 2);
      await abWrite(folder, abStamp() + ".json", text);
      await abWrite(folder, "terbaru.json", text);
      await abRotate(folder, AB.cfg.keep);
      count++;
    }
    AB.dirty = false;
    AB.cfg.lastAt = Date.now();
    AB.cfg.lastNote = `${count} novel (${reason})`;
    abSaveCfg();
    if (reason === "manual") toast(`Backup tersimpan di folder pilihanmu (${count} novel).`, "ok");
    return true;
  } catch (e) {
    toast("Backup ke folder gagal: " + e.message, "error", 8000);
    return false;
  } finally {
    AB.busy = false;
    abRender();
  }
}

async function abPick() {
  try {
    const handle = await window.showDirectoryPicker({ mode: "readwrite", id: "novel-studio-backup" });
    AB.handle = handle;
    await idbPut(abHandleKey(), handle);
    await abPermission(true);
    AB.cfg.enabled = true;
    abSaveCfg();
    abRender();
    await abRun("manual");
  } catch (e) {
    if (e.name !== "AbortError") toast("Tidak bisa membuka folder: " + e.message, "error");
  }
}

async function abForget() {
  const ok = await confirmDialog(
    "Putuskan folder backup? File yang sudah tersimpan di folder tidak dihapus.",
    { title: "Putuskan folder", ok: "Putuskan" },
  );
  if (!ok) return;
  AB.handle = null;
  AB.granted = false;
  AB.cfg.enabled = false;
  await idbDel(abHandleKey());
  abSaveCfg();
  abRender();
}

function abRender() {
  $("abUnsupported").classList.toggle("hidden", AB_SUPPORTED);
  ["abPick"].forEach((id) => ($(id).disabled = !AB_SUPPORTED));
  const has = !!AB.handle;
  ["abNow", "abAll", "abForget", "abEnable", "abInterval", "abKeep"].forEach((id) => ($(id).disabled = !has));
  $("abEnable").checked = AB.cfg.enabled;
  $("abInterval").value = String(AB.cfg.minutes);
  $("abKeep").value = AB.cfg.keep;
  const need = has && AB.cfg.enabled && !AB.granted;
  $("abAllow").classList.toggle("hidden", !need);
  const last = AB.cfg.lastAt
    ? `Backup terakhir: ${new Date(AB.cfg.lastAt).toLocaleString(UI_LOCALE)} — ${AB.cfg.lastNote}.`
    : "Belum ada backup.";
  $("abStatus").textContent = !AB_SUPPORTED
    ? ""
    : !has
      ? "Belum ada folder dipilih. Klik “Pilih folder…” untuk mulai."
      : need
        ? `Folder “${AB.handle.name}” terhubung, tetapi izin akses perlu dikonfirmasi ulang. Klik “Izinkan backup”. ${last}`
        : `Folder “${AB.handle.name}” — backup otomatis ${AB.cfg.enabled ? "aktif" : "nonaktif"}. ${last}`;
}

async function abInit() {
  try {
    Object.assign(AB.cfg, JSON.parse(localStorage.getItem(abCfgKey()) || "{}"));
  } catch (e) {
    /* konfigurasi rusak: pakai bawaan */
  }
  AB.handle = AB_SUPPORTED ? (await idbGet(abHandleKey())) || null : null;
  await abPermission(false);
  abRender();
  clearInterval(AB.timer);
  AB.timer = setInterval(() => {
    const due = Date.now() - AB.cfg.lastAt >= AB.cfg.minutes * 60000;
    if (AB.cfg.enabled && AB.handle && AB.dirty && due) abRun("berkala");
  }, 30000);
}

$("abPick").onclick = abPick;
$("abNow").onclick = async () => ((await abPermission(true)) ? abRun("manual") : abRender());
$("abAll").onclick = async () => ((await abPermission(true)) ? abRun("manual", true) : abRender());
$("abForget").onclick = abForget;
$("abAllow").onclick = async () => {
  if (await abPermission(true)) {
    abRender();
    abRun("izin");
  }
};
$("abEnable").onchange = () => {
  AB.cfg.enabled = $("abEnable").checked;
  abSaveCfg();
  abRender();
};
$("abInterval").onchange = () => {
  AB.cfg.minutes = +$("abInterval").value;
  abSaveCfg();
};
$("abKeep").onchange = () => {
  AB.cfg.keep = Math.min(200, Math.max(3, +$("abKeep").value || 20));
  abSaveCfg();
  abRender();
};
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && AB.cfg.enabled && AB.handle && AB.dirty && AB.granted)
    abRun("tab ditutup");
});
