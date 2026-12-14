/* ==========================================================================
   Banyak novel per akun. Tiap novel punya workspace sendiri (naskah, versi,
   branch, tag, plot). Daftar novel disimpan di "projects:<id-akun>".
   Novel pertama memakai kunci lama, jadi data sebelumnya tetap aman.
   ========================================================================== */

const PROJ = { list: [], active: null };
const projRegKey = () => "projects:" + AUTH.current.id;
const projActiveKey = () => "ns-project-" + AUTH.current.id;

/* Dipanggil dari init() setelah login. Menentukan novel yang dibuka. */
/* Daftar novel: akun baru dimulai tanpa novel (Beranda menampilkan keadaan kosong). Data lama (versi sebelum
   daftar novel ada) otomatis menjadi novel pertama. */
async function projectsLoad() {
  PROJ.list = (await idbGet(projRegKey())) || [];
  if (!PROJ.list.length) {
    const legacy = await idbGet(AUTH.current.key);
    if (legacy) {
      PROJ.list = [{ id: "p1", name: legacy.project || "Novel Baru", key: AUTH.current.key }];
      await idbPut(projRegKey(), PROJ.list);
    }
  }
  const saved = localStorage.getItem(projActiveKey());
  PROJ.active = PROJ.list.find((p) => p.id === saved) || mostRecentProject() || null;
  userKey = PROJ.active ? PROJ.active.key : "";
  renderProjectSelect();
}

const mostRecentProject = () => [...PROJ.list].sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0))[0];

/* Pemilih novel di sidebar sudah tidak ada (ganti novel lewat Beranda); tersisa status tombol hapus di Settings. */
function renderProjectSelect() {
  $("projectDelete").disabled = !PROJ.active;
}

async function projectOpen(id) {
  const p = PROJ.list.find((x) => x.id === id);
  if (!p) return;
  if (state) await persist(); // simpan novel yang sedang dibuka sebelum pindah
  PROJ.active = p;
  p.openedAt = Date.now(); // untuk daftar "terakhir dibuka"
  await idbPut(projRegKey(), PROJ.list);
  localStorage.setItem(projActiveKey(), p.id);
  userKey = p.key;
  await loadWorkspace(p.name);
  renderProjectSelect();
  if (typeof renderSidebarRecent === "function") renderSidebarRecent();
}

/* Membuat novel (dari template bila ada). open=false: hanya menyimpan, tetap di Beranda. */
async function projectCreate({ tpl = null, title = "", author = "", open = true } = {}) {
  const name = (title || "").trim();
  if (!name) return null;
  const id = uid();
  const entry = { id, name, key: AUTH.current.key + ":" + id };
  PROJ.list.push(entry);
  await idbPut(projRegKey(), PROJ.list);
  const st = tpl ? buildFromTemplate(name, tpl) : seed(name, false);
  st.author = (author || "").trim();
  await idbPut(entry.key, st); // novel disiapkan lebih dulu agar loadWorkspace memuatnya
  if (open) await projectOpen(id);
  return entry;
}

/* Hapus novel mana pun (dengan konfirmasi). Mengembalikan true bila terhapus. */
async function projectRemove(id) {
  const p = PROJ.list.find((x) => x.id === id);
  if (!p) return false;
  const label = p === PROJ.active && state ? state.project : (await idbGet(p.key))?.project || p.name;
  const ok = await confirmDialog(
    `Hapus novel "${label}" beserta seluruh versi, branch, dan plotnya? Ini permanen. Unduh Backup JSON dulu bila perlu.`,
    { title: "Hapus novel", ok: "Hapus permanen", danger: true },
  );
  if (!ok) return false;
  const wasActive = p === PROJ.active;
  const view = currentTab;
  if (wasActive) state = null; // jangan menyimpan ulang novel yang dihapus
  await idbDel(p.key);
  PROJ.list = PROJ.list.filter((x) => x.id !== p.id);
  await idbPut(projRegKey(), PROJ.list);
  if (wasActive) {
    PROJ.active = null;
    userKey = "";
    localStorage.removeItem(projActiveKey());
    const next = mostRecentProject();
    if (next) {
      PROJ.active = next;
      userKey = next.key;
      localStorage.setItem(projActiveKey(), next.id);
      await loadWorkspace(next.name);
    }
    showTab(state ? view : "home"); // tanpa novel tersisa, halaman menulis tidak berlaku
  }
  renderProjectSelect();
  if (typeof renderSidebarRecent === "function") renderSidebarRecent();
  return true;
}

/* Tombol "Hapus novel ini" di Settings. */
async function projectDelete() {
  if (!PROJ.active) return;
  if (await projectRemove(PROJ.active.id)) showTab("home");
}

$("projectDelete").onclick = projectDelete;
// Nama novel diubah di Settings: sinkronkan ke daftar novel.
$("saveProject").addEventListener("click", async () => {
  PROJ.active.name = state.project;
  await idbPut(projRegKey(), PROJ.list);
  renderProjectSelect();
});

function applyImportedContentToState(st, fileName, rawText) {
  const cleanTitle = (fileName || "Bab 1").replace(/\.[^.]+$/, "").trim() || "Bab 1";
  const normalizedText = String(rawText || "").replace(/\r\n/g, "\n");
  if (!st || typeof st !== "object") return st;

  if (Array.isArray(st.docs) && st.docs.length > 0) {
    st.docs[0].title = cleanTitle;
    st.docs[0].content = normalizedText;
    st.docs[0].text = normalizedText;
  } else if (Array.isArray(st.chapters) && st.chapters.length > 0) {
    st.chapters[0].title = cleanTitle;
    st.chapters[0].content = normalizedText;
    st.chapters[0].text = normalizedText;
  } else if (typeof st.manuscript === "string") {
    st.manuscript = normalizedText;
  } else {
    st.importedContent = normalizedText;
    st.importedFileName = fileName || "";
  }
  return st;
}

async function projectCreateFromFile({ file, tpl = null, title = "", author = "", open = true }) {
  if (!file) return null;
  const textContent = await file.text();
  const inferredTitle = (title || file.name.replace(/\.[^.]+$/, "")).trim();
  const entry = await projectCreate({
    tpl,
    title: inferredTitle,
    author,
    open: false
  });
  if (!entry) return null;

  let st = typeof idbGet === "function" ? await idbGet(entry.key) : null;
  if (!st) {
    st = tpl && typeof buildFromTemplate === "function"
      ? buildFromTemplate(entry.name, tpl)
      : seed(entry.name, false);
  }
  if (author && typeof st === "object") {
    st.author = String(author).trim();
  }
  applyImportedContentToState(st, file.name, textContent);
  await idbPut(entry.key, st);

  if (open && typeof projectOpen === "function") {
    await projectOpen(entry.id);
  }
  return entry;
}

(function bindProjectImportPicker() {
  if (document.getElementById("newProjectImportFile")) return;
  const input = document.createElement("input");
  input.type = "file";
  input.id = "newProjectImportFile";
  input.accept = ".txt,.md,.markdown,.html,.htm,text/*";
  input.style.display = "none";

  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file || typeof projectCreateFromFile !== "function") return;
    const titleInput = document.querySelector("#newProjTitle, #projTitle, [name='title']");
    const authorInput = document.querySelector("#newProjAuthor, #projAuthor, [name='author']");
    await projectCreateFromFile({
      file,
      title: titleInput ? titleInput.value : "",
      author: authorInput ? authorInput.value : "",
      open: true
    });
  });

  document.body.appendChild(input);

  // Tambahkan tombol "Import File Novel" di dekat input judul proyek bila tersedia
  const anchor = document.querySelector("#newProjTitle, #projTitle");
  if (anchor && anchor.parentElement && !document.getElementById("btnImportNewProject")) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btnImportNewProject";
    btn.textContent = "Import File (.txt/.md)";
    btn.style.marginTop = "6px";
    btn.addEventListener("click", () => input.click());
    anchor.parentElement.appendChild(btn);
  }
})();
