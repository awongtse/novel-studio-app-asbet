/* ==========================================================================
   home.js — Beranda dan widget sidebar.
   Beranda: "Novel saya" (kartu novel + kartu putus-putus "Buat novel baru" + kartu
   keadaan kosong) dan "Template". Sidebar: persentase target menulis hari ini dan
   daftar lima novel teratas (disematkan lebih dulu, lalu yang terakhir dibuka).
   ========================================================================== */

const hashOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const icon = (n) => `<svg class="ico"><use href="#i-${n}"/></svg>`;

/* Urutan novel: disematkan dulu, lalu yang paling baru dibuka. */
const sortedProjects = () =>
  [...PROJ.list].sort(
    (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.openedAt || 0) - (a.openedAt || 0),
  );
const projectTitle = (pr) => (pr === PROJ.active && state ? state.project : pr.name);

/* --- Widget sidebar: persentase target hari ini --------------------------------- */
function renderSidebarGoal() {
  if (!AUTH.current) return;
  const goal = prof().goal;
  const days = actLoad().days || {};
  const written = days[todayKey()] || 0;
  const frac = Math.min(1, written / goal);
  const R = 22;
  const C = 2 * Math.PI * R;
  const streak = streakOf(days);
  $("sbGoal").innerHTML =
    `<svg viewBox="0 0 56 56" class="ring ring-sm" role="img" aria-label="${Math.round(frac * 100)} persen dari target"><circle cx="28" cy="28" r="${R}" class="ring-bg"/><circle cx="28" cy="28" r="${R}" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}" transform="rotate(-90 28 28)"/><text x="28" y="32" text-anchor="middle">${Math.round(frac * 100)}%</text></svg>` +
    `<div class="sb-goal-text"><small>Target hari ini</small><b>${written.toLocaleString(UI_LOCALE)} / ${goal.toLocaleString(UI_LOCALE)} kata</b>${streak ? `<small>Beruntun ${streak} hari menulis</small>` : ""}</div>`;
}

/* --- Widget sidebar: lima novel teratas (sematan + terakhir dibuka) ------------------- */
function renderSidebarRecent() {
  if (!AUTH.current) return;
  const top = sortedProjects().slice(0, 5);
  $("sbRecentList").innerHTML = top.length
    ? top
        .map(
          (pr) =>
            `<div class="sb-item${pr === PROJ.active ? " on" : ""}"><button class="sb-open" data-open="${pr.id}" title="${esc(projectTitle(pr))}">${esc(projectTitle(pr))}</button>` +
            `<button class="sb-pin${pr.pinned ? " on" : ""}" data-pin="${pr.id}" aria-pressed="${!!pr.pinned}" aria-label="${pr.pinned ? "Lepas sematan" : "Sematkan"}" title="${pr.pinned ? "Lepas sematan" : "Sematkan"}">${icon("pin")}</button></div>`,
        )
        .join("")
    : `<div class="sb-empty">Belum ada novel.</div>`;
  $("sbRecentList")
    .querySelectorAll("[data-open]")
    .forEach((b) => (b.onclick = () => openNovel(b.dataset.open)));
  $("sbRecentList")
    .querySelectorAll("[data-pin]")
    .forEach((b) => (b.onclick = () => togglePin(b.dataset.pin)));
}

async function openNovel(id) {
  if (!PROJ.active || id !== PROJ.active.id) await projectOpen(id);
  showTab("write");
}

async function togglePin(id) {
  const pr = PROJ.list.find((x) => x.id === id);
  if (!pr) return;
  pr.pinned = !pr.pinned;
  await idbPut(projRegKey(), PROJ.list);
  renderSidebarRecent();
  if (currentTab === "home") renderHome();
}

/* --- Beranda ------------------------------------------------------------------------------ */
async function renderHome() {
  if (!AUTH.current) return;
  renderSidebarGoal();
  renderSidebarRecent();

  // template
  const count = (tp) => ({ ch: tp.chapters.length, nodes: tp.nodes.length, world: tp.world.length });
  $("hmTemplates").innerHTML = TEMPLATES.map((tp) => {
    const n = count(tp);
    const meta = [
      n.ch ? P(`${n.ch} bab`, `${n.ch} chapters`) : "",
      n.nodes ? P(`${n.nodes} titik plot`, `${n.nodes} plot points`) : "",
      n.world ? P(`${n.world} catatan dunia`, `${n.world} world notes`) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      `<article class="tpl"><span class="tpl-ico">${icon(tp.icon)}</span><h3>${esc(tp.name)}</h3><p class="muted small">${esc(tp.desc)}</p>` +
      `<div class="chips">${tp.chapters
        .slice(0, 4)
        .map((c) => `<span class="chip">${esc(c.t)}</span>`)
        .join(
          "",
        )}${tp.chapters.length > 4 ? `<span class="chip">+${tp.chapters.length - 4}</span>` : ""}</div>` +
      `<div class="muted small tpl-meta">${esc(meta)}</div><button data-use="${tp.key}">${P("Gunakan template", "Use template")}</button></article>`
    );
  }).join("");
  $("hmTemplates")
    .querySelectorAll("[data-use]")
    .forEach((b) => (b.onclick = () => openNovelDialog(b.dataset.use)));

  // novel saya (novel lain dimuat dari penyimpanan)
  const rows = [];
  for (const pr of sortedProjects()) {
    const s = pr === PROJ.active && state ? state : await idbGet(pr.key);
    if (!s) continue;
    const stamp = s.versions?.length ? Math.max(...s.versions.map((v) => v.timestamp || 0)) : 0;
    rows.push({
      pr,
      name: s.project || pr.name,
      author: s.author || "",
      words: pr === PROJ.active && state ? totalWords() : wordsOfState(s),
      versions: (s.versions || []).length,
      stamp,
    });
  }
  const createCard = `<button class="novel-new" id="hmNew"><span class="plus" aria-hidden="true">+</span><b>Buat novel baru</b><small>Beri judul, nama penulis, lalu mulai menulis.</small></button>`;
  const emptyCard =
    `<div class="empty-card"><svg viewBox="0 0 64 64" class="empty-art" aria-hidden="true"><rect x="14" y="10" width="34" height="44" rx="4"/><rect x="20" y="16" width="34" height="44" rx="4"/><path d="M28 30h18M28 38h18M28 46h10"/></svg>` +
    `<h3>Belum ada novel</h3><p class="muted">Mulai cerita pertamamu: buat novel kosong atau pakai template di bawah.</p></div>`;
  $("hmNovels").innerHTML =
    createCard +
    (rows.length
      ? rows
          .map((r) => {
            const on = r.pr === PROJ.active;
            return (
              `<article class="novel${on ? " on" : ""}"><div class="novel-cover tone${hashOf(r.name) % 5}"><span>${esc(initialsOf(r.name))}</span>${r.pr.pinned ? `<i class="badge-pin" title="Disematkan">${icon("pin")}</i>` : ""}</div>` +
              `<div class="novel-body"><b>${esc(r.name)}</b>${r.author ? `<div class="muted small">oleh ${esc(r.author)}</div>` : ""}` +
              `<div class="muted small">${r.words.toLocaleString(UI_LOCALE)} kata · ${r.versions} versi${r.stamp ? " · terakhir " + new Date(r.stamp).toLocaleDateString(UI_LOCALE, { day: "numeric", month: "short" }) : ""}</div>` +
              `<div class="novel-actions"><button data-open="${r.pr.id}"${on ? ' class="primary"' : ""}>${on ? "Lanjutkan" : "Buka"}</button>` +
              `<button class="icon-btn${r.pr.pinned ? " on" : ""}" data-pin="${r.pr.id}" aria-pressed="${!!r.pr.pinned}" aria-label="${r.pr.pinned ? "Lepas sematan" : "Sematkan"}" title="${r.pr.pinned ? "Lepas sematan" : "Sematkan"}">${icon("pin")}</button>` +
              `<button class="icon-btn danger" data-del="${r.pr.id}" aria-label="Hapus novel" title="Hapus novel">${icon("trash")}</button></div></div></article>`
            );
          })
          .join("")
      : emptyCard);
  $("hmNew").onclick = () => openNovelDialog();
  $("hmNovels")
    .querySelectorAll("[data-open]")
    .forEach((b) => (b.onclick = () => openNovel(b.dataset.open)));
  $("hmNovels")
    .querySelectorAll("[data-pin]")
    .forEach((b) => (b.onclick = () => togglePin(b.dataset.pin)));
  $("hmNovels")
    .querySelectorAll("[data-del]")
    .forEach((b) => (b.onclick = () => deleteNovel(b.dataset.del)));
  $("hmStats").innerHTML = rows.length
    ? `<span class="chip">${rows.length} novel</span><span class="chip">${rows.reduce((s, r) => s + r.words, 0).toLocaleString(UI_LOCALE)} kata</span><span class="chip">${rows.reduce((s, r) => s + r.versions, 0)} versi</span>`
    : "";
}

/* Hapus novel dari kartu (dengan konfirmasi). */
async function deleteNovel(id) {
  const pr = PROJ.list.find((x) => x.id === id);
  const name = pr ? projectTitle(pr) : "";
  if (!(await projectRemove(id))) return;
  toast(`Novel "${name}" dihapus.`, "ok");
  renderHome();
}

/* Jendela "Novel baru": judul, nama penulis, template; Simpan atau Simpan & buka. */
async function openNovelDialog(tplKey = "blank") {
  const author = prof().penName || prof().displayName || "";
  const html =
    `<div class="field"><label for="nnTitle">Judul novel</label><input id="nnTitle" type="text" data-autofocus maxlength="80" /></div>` +
    `<div class="field"><label for="nnAuthor">Nama penulis</label><input id="nnAuthor" type="text" maxlength="60" value="${esc(author)}" /></div>` +
    `<div class="field"><label for="nnTemplate">Pakai template</label><select id="nnTemplate">${TEMPLATES.map((tp) => `<option value="${tp.key}"${tp.key === tplKey ? " selected" : ""}>${esc(tp.name)}</option>`).join("")}</select></div>`;
  const read = (back, open) => ({
    open,
    title: back.querySelector("#nnTitle").value.trim(),
    author: back.querySelector("#nnAuthor").value.trim(),
    tpl: TEMPLATES.find((x) => x.key === back.querySelector("#nnTemplate").value),
  });
  const needTitle = (back) =>
    back.querySelector("#nnTitle").value.trim() ? null : "Judul novel wajib diisi.";
  const result = await openDialog({
    title: "Novel baru",
    html,
    buttons: [
      { label: "Batal", value: null, cancel: true },
      { label: "Simpan", id: "nnSave", check: needTitle, value: (back) => read(back, false) },
      {
        label: "Simpan & buka",
        id: "nnSaveOpen",
        primary: true,
        check: needTitle,
        value: (back) => read(back, true),
      },
    ],
  });
  if (!result) return;
  await projectCreate({
    tpl: result.tpl.key === "blank" ? null : result.tpl,
    title: result.title,
    author: result.author,
    open: result.open,
  });
  if (result.open) {
    showTab("write");
    toast(P(`Novel "${result.title}" dibuat.`, `Novel "${result.title}" created.`), "ok");
  } else {
    toast(`Novel "${result.title}" dibuat.`, "ok");
    renderHome();
    renderSidebarRecent();
  }
}

/* Logo Novel Studio di pojok kiri atas = kembali ke Beranda (simpan dulu pekerjaan yang sedang dibuka). */
$("brandHome").onclick = async () => {
  if (state?.docs) await persist();
  showTab("home");
  window.scrollTo({ top: 0 });
};
