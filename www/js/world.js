/* ==========================================================================
   world.js — catatan dunia cerita: karakter, lokasi, dan lini masa.
   state.world = { entries: [{ id, type, name, meta, aliases[], summary, notes, docIds[] }] }
   Tiap catatan bisa ditautkan ke bab/adegan. Ikut disimpan di setiap commit
   (version.world), sehingga bisa dipulihkan dan digabung seperti naskah.
   ========================================================================== */

const WORLD_TYPES = {
  character: {
    label: "Karakter",
    meta: P("Julukan / keterangan singkat", "Nickname / short descriptor"),
    fresh: "Karakter baru",
    aliases: true,
  },
  place: { label: "Lokasi", meta: "Jenis / wilayah", fresh: "Lokasi baru", aliases: true },
  event: {
    label: "Peristiwa",
    meta: "Waktu (label bebas, mis. “Tahun 1203”)",
    fresh: "Peristiwa baru",
    aliases: false,
  },
};
let worldType = "character";
let worldSel = null;

const worldData = () => (state.world ||= { entries: [] });
const snapWorld = () => clone(worldData());
const worldEntry = (id) => worldData().entries.find((e) => e.id === id);

/* Di bab/adegan mana nama (dan nama lain) catatan ini muncul. */
function mentionsOf(entry) {
  const terms = [entry.name, ...(entry.aliases || [])].map((t) => t.trim()).filter(Boolean);
  if (!terms.length) return [];
  const re = buildTermRegex(terms, { whole: true });
  syncEditor();
  return outline()
    .map((d) => ({ doc: d, count: [...(d.content || "").matchAll(re)].length }))
    .filter((x) => x.count);
}

function renderWorld() {
  renderWorldList();
  renderWorldForm();
}

function renderWorldList() {
  if (!state?.docs) return;
  const cfg = WORLD_TYPES[worldType];
  const isChar = worldType === "character";
  document
    .querySelectorAll("#worldTabs [data-wtype]")
    .forEach((b) => b.classList.toggle("active", b.dataset.wtype === worldType));
  // filter peran (hanya tab Karakter)
  const roleSel = $("worldRole");
  roleSel.classList.toggle("hidden", !isChar);
  if (!roleSel.options.length)
    roleSel.innerHTML =
      `<option value="">${P("Semua peran", "All roles")}</option><option value="none">${P("Belum diberi peran", "No role yet")}</option>` +
      CHAR_ROLES.map((r) => `<option value="${r.key}">${esc(r.label)}</option>`).join("");
  const roleF = isChar ? roleSel.value : "";
  const q = $("worldFilter").value.trim().toLowerCase();
  const hay = (e) =>
    [
      e.name,
      e.meta,
      e.summary,
      e.notes,
      ...(e.aliases || []),
      ...(e.traits || []),
      ...Object.values(e.answers || {}),
    ]
      .join(" ")
      .toLowerCase();
  const list = worldData().entries.filter(
    (e) =>
      e.type === worldType &&
      (!q || hay(e).includes(q)) &&
      (!roleF || (roleF === "none" ? !e.role : e.role === roleF)),
  );
  const chips = (e) =>
    (e.docIds || [])
      .map((id) => docById(id))
      .filter(Boolean)
      .map((d) => `<span class="chip doc" data-doc="${d.id}">${esc(d.title)}</span>`)
      .join("");
  const charCard = (e) => {
    const r = roleOf(e);
    const p = charProgress(e);
    return (
      `<div class="wcard${e.id === worldSel ? " selected" : ""}" data-id="${e.id}">` +
      `<div class="char-head">${charAvatar(e, 40)}<div class="char-id"><b>${esc(e.name)}</b>${e.meta ? `<span class="muted small">${esc(e.meta)}</span>` : ""}</div></div>` +
      (r ? `<div><span class="pill role-${r.tone || "plain"}">${esc(r.label)}</span></div>` : "") +
      (e.summary ? `<div class="muted small">${esc(e.summary)}</div>` : "") +
      ((e.traits || []).length
        ? `<div class="chips">${e.traits
            .slice(0, 4)
            .map((t) => `<span class="chip trait">${esc(t)}</span>`)
            .join("")}</div>`
        : "") +
      `<div class="cmeter"><progress max="${p.total}" value="${p.done}"></progress><small>${p.done}/${p.total}</small></div>` +
      `<div class="chips">${chips(e)}</div></div>`
    );
  };
  const card = (e) =>
    e.type === "character"
      ? charCard(e)
      : `<div class="wcard${e.id === worldSel ? " selected" : ""}" data-id="${e.id}">` +
        `<div class="versiontop"><b>${esc(e.name)}</b>${e.meta ? `<span class="pill">${esc(e.meta)}</span>` : ""}</div>` +
        (e.summary ? `<div class="muted small">${esc(e.summary)}</div>` : "") +
        `<div class="chips">${chips(e)}</div></div>`;
  $("worldList").className = worldType === "event" ? "timeline" : "worldcards";
  $("worldList").innerHTML = list.length
    ? list
        .map((e) =>
          worldType === "event"
            ? `<div class="tl-item"><span class="tl-when">${esc(e.meta || "—")}</span><span class="tl-dot"></span>${card(e)}</div>`
            : card(e),
        )
        .join("")
    : `<div class="empty">Belum ada ${cfg.label.toLowerCase()}${q || roleF ? " yang cocok" : ""}. Klik “+ Tambah”.</div>`;
  $("worldList")
    .querySelectorAll("[data-doc]")
    .forEach(
      (c) =>
        (c.onclick = (ev) => {
          ev.stopPropagation();
          openDoc(c.dataset.doc);
        }),
    );
  $("worldList")
    .querySelectorAll(".wcard")
    .forEach(
      (c) =>
        (c.onclick = async () => {
          await flushWorldSave(); // simpan dulu isian catatan sebelumnya
          worldSel = c.dataset.id;
          renderWorld();
        }),
    );
}

function renderWorldForm() {
  if (!state?.docs) return;
  const cfg = WORLD_TYPES[worldType];
  const e = worldEntry(worldSel);
  if (!e || e.type !== worldType) worldSel = null;
  $("worldForm").classList.toggle("hidden", !worldSel);
  if (!worldSel) return;
  $("wMetaLabel").textContent = cfg.meta;
  $("wAliasWrap").classList.toggle("hidden", !cfg.aliases);
  $("wName").value = e.name;
  $("wMeta").value = e.meta || "";
  $("wAliases").value = (e.aliases || []).join(", ");
  $("wSummary").value = e.summary || "";
  $("wNotes").value = e.notes || "";
  $("wCharOnly").classList.toggle("hidden", e.type !== "character");
  if (e.type === "character") renderCharForm(e);
  else $("wCharOnly").innerHTML = "";
  $("wDocs").innerHTML = outline()
    .map(
      (d) =>
        `<label class="${d.type}"><input type="checkbox" value="${d.id}"${(e.docIds || []).includes(d.id) ? " checked" : ""} /> ${esc(d.title)}</label>`,
    )
    .join("");
  const found = cfg.aliases ? mentionsOf(e) : [];
  $("wMentions").classList.toggle("hidden", !cfg.aliases);
  $("wMentions").textContent = found.length
    ? "Disebut di: " + found.map((x) => `${x.doc.title} (${x.count}×)`).join(", ")
    : "Belum ditemukan di naskah. Pastikan nama atau nama lain ditulis sama persis.";
  $("wAutoLink").classList.toggle("hidden", !cfg.aliases);
}

function readWorldForm(e) {
  e.name = $("wName").value.trim() || WORLD_TYPES[e.type].fresh;
  e.meta = $("wMeta").value.trim();
  e.aliases = $("wAliases")
    .value.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  e.summary = $("wSummary").value.trim();
  e.notes = $("wNotes").value;
  e.docIds = [...document.querySelectorAll("#wDocs input:checked")].map((i) => i.value);
  if (e.type === "character") readCharForm(e);
}

async function worldAdd() {
  await flushWorldSave();
  const e = {
    id: uid(),
    type: worldType,
    name: WORLD_TYPES[worldType].fresh,
    meta: "",
    aliases: [],
    summary: "",
    notes: "",
    docIds: [],
    ...(worldType === "character" ? { role: "", answers: {}, traits: [], props: [], avatar: null } : {}),
  };
  worldData().entries.push(e);
  worldSel = e.id;
  $("worldFilter").value = "";
  renderWorld(); // tampilkan dulu agar ketikan pengguna tidak tertimpa
  $("wName").focus();
  $("wName").select();
  await persist();
}

async function worldSave() {
  const e = worldEntry(worldSel);
  if (!e) return;
  readWorldForm(e);
  renderWorld();
  renderOutline();
  await persist();
  toast("Catatan tersimpan.", "ok", 2000);
}

async function worldDelete() {
  const e = worldEntry(worldSel);
  if (!e) return;
  const ok = await confirmDialog(
    `Hapus catatan "${e.name}"? Versi yang sudah di-commit tetap menyimpannya.`,
    { title: "Hapus catatan", ok: "Hapus", danger: true },
  );
  if (!ok) return;
  worldData().entries = worldData().entries.filter((x) => x.id !== e.id);
  worldSel = null;
  renderWorld();
  renderOutline();
  await persist();
}

/* Geser urutan di antara catatan sejenis (penting untuk lini masa). */
async function worldMove(dir) {
  const arr = worldData().entries;
  const e = worldEntry(worldSel);
  const same = arr.filter((x) => x.type === e.type);
  const other = same[same.indexOf(e) + dir];
  if (!other) return;
  const i = arr.indexOf(e);
  const j = arr.indexOf(other);
  [arr[i], arr[j]] = [arr[j], arr[i]];
  renderWorld();
  await persist();
}

async function worldAutoLink() {
  const e = worldEntry(worldSel);
  readWorldForm(e);
  const ids = new Set(e.docIds);
  mentionsOf(e).forEach((x) => ids.add(x.doc.id));
  const added = ids.size - e.docIds.length;
  e.docIds = [...ids];
  renderWorld();
  renderOutline();
  await persist();
  toast(added ? `${added} bagian naskah ditautkan.` : "Tidak ada tautan baru.", added ? "ok" : "info");
}

document.querySelectorAll("#worldTabs [data-wtype]").forEach(
  (b) =>
    (b.onclick = async () => {
      await flushWorldSave();
      worldType = b.dataset.wtype;
      worldSel = null;
      renderWorld();
    }),
);
$("worldFilter").addEventListener("input", renderWorld);
$("worldAdd").onclick = worldAdd;
$("wSave").onclick = worldSave;
$("wDelete").onclick = worldDelete;
$("wUp").onclick = () => worldMove(-1);
$("wDown").onclick = () => worldMove(1);
$("wAutoLink").onclick = worldAutoLink;

/* Simpan otomatis: isian karakter (dan catatan lain) tersimpan beberapa saat setelah berhenti mengetik. */
let worldSaveTimer = null;
let worldPending = null;
function worldAutoSave() {
  worldPending = worldSel;
  clearTimeout(worldSaveTimer);
  worldSaveTimer = setTimeout(flushWorldSave, 600);
}
async function flushWorldSave() {
  clearTimeout(worldSaveTimer);
  const id = worldPending;
  worldPending = null;
  const e = id && worldEntry(id);
  if (!e || id !== worldSel || $("worldForm").classList.contains("hidden")) return;
  readWorldForm(e);
  if (e.type === "character") refreshCharMeter(e);
  await persist();
  renderWorldList();
}
$("worldForm").addEventListener("input", worldAutoSave);
$("worldRole").addEventListener("change", renderWorldList);
