/* ==========================================================================
   ui.js — helper DOM, notifikasi (toast), dialog dalam halaman, dan seluruh
   fungsi render. Tidak ada alert()/confirm()/prompt() bawaan browser.
   ========================================================================== */

const $ = (id) => document.getElementById(id);
const now = () => new Date().toLocaleString(UI_LOCALE, { dateStyle: "medium", timeStyle: "short" });
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
const clone = (o) => JSON.parse(JSON.stringify(o));

function esc(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

/* --- Notifikasi ---------------------------------------------------------------- */
function toast(msg, type = "info", ms = 4500) {
  let box = $("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = msg;
  el.onclick = () => el.remove();
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/* --- Dialog ---------------------------------------------------------------------
   openDialog mengembalikan Promise berisi `value` tombol yang ditekan.
   `value` boleh berupa fungsi (menerima elemen dialog) untuk membaca isian. */
function openDialog({ title, text = "", html = "", buttons, wide = false }) {
  return new Promise((resolve) => {
    const back = document.createElement("div");
    back.className = "modalback dlg";
    back.innerHTML = `<div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${text ? `<p class="dlg-text">${esc(text)}</p>` : ""}${html}<div class="dlg-err small" role="alert"></div><div class="row dlg-actions"></div></div>`;
    const bar = back.querySelector(".dlg-actions");
    const previous = document.activeElement;
    const close = (value) => {
      document.removeEventListener("keydown", onKey, true);
      back.remove();
      previous?.focus?.();
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(buttons.find((b) => b.cancel)?.value ?? null);
    };
    buttons.forEach((b) => {
      const el = document.createElement("button");
      el.textContent = b.label;
      if (b.primary) el.classList.add("primary");
      if (b.danger) el.classList.add("danger");
      if (b.id) el.id = b.id;
      el.onclick = () => {
        const err = b.check && b.check(back); // validasi: bila ada pesan, dialog tetap terbuka
        if (err) {
          back.querySelector(".dlg-err").textContent = err;
          return;
        }
        close(typeof b.value === "function" ? b.value(back) : b.value);
      };
      bar.appendChild(el);
    });
    back.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type === "text") {
        e.preventDefault();
        bar.querySelector(".primary")?.click();
      }
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(back);
    (
      back.querySelector("[data-autofocus]") ||
      bar.querySelector(".primary, .danger") ||
      bar.lastElementChild
    )?.focus();
  });
}

const confirmDialog = (text, { title = "Konfirmasi", ok = "Lanjutkan", danger = false } = {}) =>
  openDialog({
    title,
    text,
    buttons: [
      { label: "Batal", value: false, cancel: true },
      { label: ok, value: true, primary: !danger, danger },
    ],
  });

const promptDialog = (label, { title = "", value = "", ok = "Simpan" } = {}) =>
  openDialog({
    title: title || label,
    html: `<div class="field"><label for="dlgInput">${esc(label)}</label><input id="dlgInput" type="text" data-autofocus value="${esc(value)}" /></div>`,
    buttons: [
      { label: "Batal", value: null, cancel: true },
      { label: ok, primary: true, value: (back) => back.querySelector("#dlgInput").value },
    ],
  });

/* Dialog penyelesaian konflik merge. Hasil: { [idDokumen]: "ours" | "theirs" | "markers" } atau null. */
function conflictDialog(conflicts, names) {
  const kindText = {
    "ubah-ubah": "diubah di kedua branch pada bagian yang sama",
    "tambah-tambah": "ditambahkan di kedua branch dengan isi berbeda",
    "hapus-ubah": "dihapus di satu branch, diubah di branch lain",
  };
  // Cuplikan dimulai dari baris pertama yang berbeda, supaya bagian yang bentrok terlihat.
  const firstDiff = (c) => {
    if (!c.ours || !c.theirs) return 0;
    const x = (c.ours.content || "").split("\n");
    const y = (c.theirs.content || "").split("\n");
    const i = x.findIndex((line, k) => line !== y[k]);
    return Math.max(0, i);
  };
  const excerpt = (d, at) =>
    d
      ? (at ? "… " : "") + esc((d.content || "").split("\n").slice(at).join("\n").trim().slice(0, 180)) ||
        "(kosong)"
      : "(dihapus)";
  const html =
    `<div class="conflicts">` +
    conflicts
      .map(
        (c, i) =>
          `<div class="conflict"><b>${esc(c.title)}</b> <span class="small muted">${kindText[c.kind]}</span>` +
          `<div class="cmp"><div><small>${esc(names.ours)}</small><pre>${excerpt(c.ours, firstDiff(c))}</pre></div><div><small>${esc(names.theirs)}</small><pre>${excerpt(c.theirs, firstDiff(c))}</pre></div></div>` +
          `<div class="choices">${c.merged ? `<label><input type="radio" name="c${i}" value="markers" checked /> Sisipkan penanda konflik, selesaikan manual di editor</label>` : ""}` +
          `<label><input type="radio" name="c${i}" value="ours"${c.merged ? "" : " checked"} /> Pakai versi ${esc(names.ours)}</label>` +
          `<label><input type="radio" name="c${i}" value="theirs" /> Pakai versi ${esc(names.theirs)}</label></div></div>`,
      )
      .join("") +
    `</div>`;
  return openDialog({
    title: "Selesaikan konflik merge",
    text: `${conflicts.length} bagian naskah bentrok. Pilih cara menyelesaikan masing-masing.`,
    html,
    wide: true,
    buttons: [
      { label: "Batal", value: null, cancel: true },
      {
        label: "Terapkan",
        primary: true,
        value: (back) =>
          Object.fromEntries(
            conflicts.map((c, i) => [c.id, back.querySelector(`input[name="c${i}"]:checked`).value]),
          ),
      },
    ],
  });
}

/* Bagian hasil diffText() -> HTML. cls = "removed" (sisi lama) atau "added" (sisi baru). */
function partsHtml(parts, cls) {
  return parts
    .map((p) =>
      p.t === "eq"
        ? esc(p.s)
        : p.tokens
            .map((k) => (k.t === "chg" ? `<span class="${cls}">${esc(k.s)}</span>` : esc(k.s)))
            .join(""),
    )
    .join("\n");
}

/* --- Render -------------------------------------------------------------------- */
function setStatus(msg) {
  $("storageStatus").textContent = msg;
}
function fillSelect(id, selected) {
  const el = $(id);
  el.innerHTML = state.versions
    .map((v) => `<option value="${v.id}">v${v.version} — ${esc(v.title)}</option>`)
    .join("");
  if (selected && state.versions.some((v) => v.id === selected)) el.value = selected;
}
function renderStats() {
  const v = active();
  $("wordStat").textContent = totalWords().toLocaleString(UI_LOCALE);
  $("wordCount").textContent =
    `${words($("editor").value)} kata · ${$("editor").value.length} karakter · total naskah ${totalWords()} kata`;
  $("commitStat").textContent = state.versions.length;
  $("branchStat").textContent = state.branches.length;
  $("branchPill").textContent = state.activeBranch;
  $("activeVersion").textContent = v ? "v" + v.version : "Draft";
  $("addedStat").textContent = state.versions
    .reduce((n, x) => n + (x.added || 0), 0)
    .toLocaleString(UI_LOCALE);
}
function renderHistory() {
  const q = $("historySearch").value.toLowerCase();
  const list = [...state.versions]
    .reverse()
    .filter((v) => [v.version, v.title, v.message, v.branch].join(" ").toLowerCase().includes(q));
  $("historyCount").textContent = list.length + " versi";
  $("historyList").innerHTML =
    list
      .map(
        (v) =>
          `<div class="version ${selectedVersionId === v.id ? "selected" : ""}" data-id="${v.id}"><div class="versiontop"><div><span class="vnum">v${v.version}</span> <b>${esc(v.title)}</b></div><span class="pill ${v.status === "approved" ? "good" : v.status === "rejected" ? "warn" : ""}">${esc(v.status)}</span></div><div class="muted small">${esc(v.date)} · ${esc(v.branch)} · ${v.words} kata ${v.id === state.activeVersion ? "· ACTIVE" : ""}</div><div class="vmsg">${esc(v.message || "")}</div><div class="muted small vstat">+${v.added || 0} kata · −${v.deleted || 0} kata</div></div>`,
      )
      .join("") || '<div class="empty">Belum ada commit yang cocok.</div>';
  document.querySelectorAll(".version").forEach(
    (el) =>
      (el.onclick = () => {
        selectedVersionId = el.dataset.id;
        renderHistory();
      }),
  );
  renderTree();
}
function renderBranches() {
  $("branchList").innerHTML = state.branches
    .map(
      (b) =>
        `<div class="version"><div class="versiontop"><b>⑂ ${esc(b.name)}</b>${b.name === state.activeBranch ? '<span class="pill good">Aktif</span>' : ""}</div><div class="muted small">Head: ${state.versions.find((v) => v.id === b.head)?.version || "Belum ada commit"}</div><button data-branch="${esc(b.name)}" class="branch-btn">Pindah ke branch</button></div>`,
    )
    .join("");
  document
    .querySelectorAll("[data-branch]")
    .forEach((b) => (b.onclick = () => switchBranch(b.dataset.branch)));
  $("mergeSource").innerHTML = state.branches
    .filter((b) => b.name !== state.activeBranch)
    .map((b) => `<option>${esc(b.name)}</option>`)
    .join("");
}
function renderCompare() {
  fillSelect("compareA", $("compareA").value || state.versions.at(-2)?.id || state.versions[0]?.id);
  fillSelect("compareB", $("compareB").value || state.versions.at(-1)?.id || state.versions[0]?.id);
  const a = state.versions.find((v) => v.id === $("compareA").value);
  const b = state.versions.find((v) => v.id === $("compareB").value);
  if (!a || !b) return renderCompareExtras();
  $("diffTitleA").textContent = "v" + a.version + " — " + a.title;
  $("diffTitleB").textContent = "v" + b.version + " — " + b.title;
  const d = diffText(a.content, b.content); // diff per kata di dalam baris yang berubah
  $("diffA").innerHTML = partsHtml(d.a, "removed");
  $("diffB").innerHTML = partsHtml(d.b, "added");
  const net = b.words - a.words;
  $("diffSummary").textContent =
    `v${a.version}: ${a.words} kata · v${b.version}: ${b.words} kata · selisih bersih ${net > 0 ? "+" : ""}${net}. ` +
    `Perubahan sebenarnya: +${d.added} kata ditambahkan, −${d.deleted} kata dihapus.`;
  renderCompareExtras();
}
function renderInsights() {
  const add = state.versions.reduce((n, v) => n + (v.added || 0), 0),
    del = state.versions.reduce((n, v) => n + (v.deleted || 0), 0);
  $("insightStats").innerHTML =
    `<div class="stats"><div class="stat"><b>${state.versions.length}</b><span>Commit</span></div><div class="stat"><b>${add}</b><span>Kata ditambahkan</span></div><div class="stat"><b>${del}</b><span>Kata dihapus</span></div><div class="stat"><b>${state.branches.length}</b><span>Cabang</span></div></div>`;
  $("activityChart").innerHTML =
    [...state.versions]
      .reverse()
      .map(
        (v) =>
          `<div class="row between listrow"><span><b>v${v.version}</b> · ${esc(v.title)}<div class="muted small">${esc(v.date)}</div></span><span class="pill">${v.words} kata</span></div>`,
      )
      .join("") || '<div class="empty">Belum ada aktivitas.</div>';
}
function renderTags() {
  $("tagList").innerHTML = state.tags
    .map(
      (t) =>
        `<div class="row between listrow"><span>◆ ${esc(t.name)}</span><span class="pill">v${esc(t.version)}</span></div>`,
    )
    .join("");
}
function render() {
  if (typeof renderCrumbs === "function") renderCrumbs(); // nama novel bisa berubah
  syncActiveVersion();
  fillSelect("restoreSource", $("restoreSource").value || state.activeVersion);
  renderStats();
  renderHistory();
  renderBranches();
  renderCompare();
  renderInsights();
  renderTags();
  $("projectInput").value = state.project;
  $("authorInput").value = state.author || "";
  const v = active();
  $("approvalSelect").value = v?.status || "draft";
}
function showTab(tab) {
  currentTab = tab;
  if (typeof syncStructure === "function") syncStructure();
  document.body.dataset.view = tab; // CSS menyesuaikan tampilan per halaman
  if (typeof syncAccountMenu === "function") syncAccountMenu();
  if (typeof renderSidebarGoal === "function") {
    renderSidebarGoal();
    renderSidebarRecent();
  }
  if (typeof renderCrumbs === "function") renderCrumbs();
  document.querySelectorAll('[id$="View"]').forEach((e) => e.classList.add("hidden"));
  $(tab + "View").classList.remove("hidden");
  document
    .querySelectorAll(".nav button")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("pageTitle").textContent = {
    write: "Writing Studio",
    history: "Revision History",
    compare: "Compare Versions",
    branches: "Branch Management",
    restore: "Restore & Recovery",
    insights: "Revision Insights",
    plot: "Peta Alur Plot",
    world: "Dunia Cerita",
    impact: "Analisis Dampak",
    home: "Beranda",
    account: "Pengaturan Akun",
    ai: "Review AI",
    search: "Cari & Ganti",
    settings: "Project Settings",
  }[tab];
  if (tab === "compare") renderCompare();
  if (tab === "plot") renderPlot();
  if (tab === "world") renderWorld();
  if (tab === "impact") renderImpact();
  if (tab === "home") renderHome();
  if (tab === "account") renderAccount();
  if (tab === "ai") renderAi();
  if (tab === "settings") syncRender();
  if (tab === "search") renderSearch();
}
