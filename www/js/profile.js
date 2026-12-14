/* ==========================================================================
   profile.js — halaman profil yang diatur sendiri oleh pengguna: identitas dan
   avatar, preferensi menulis (tema, huruf editor, target harian), kemajuan menulis
   (target, beruntun, grafik 14 hari), daftar novel, keamanan akun, unduh data,
   dan hapus akun. Data profil disimpan pada catatan akun (di browser ini).
   ========================================================================== */

const AVATAR_COLORS = {
  moss: "#556b3a",
  clay: "#9a4b33",
  ochre: "#a8741f",
  slate: "#5d6b73",
  umber: "#7a6a4f",
  sage: "#8a8f5c",
  bark: "#3b342a",
};
const FONTS = {
  serif: "var(--font-text)",
  sans: "var(--font-ui)",
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
};
const PROFILE_DEFAULTS = {
  displayName: "",
  penName: "",
  bio: "",
  color: "moss",
  photo: null,
  theme: "light",
  palette: "earth",
  lang: LANG,
  font: "serif",
  size: 18,
  lh: 1.85,
  goal: 500,
};
const PALETTES = {
  earth: { name: "Earth (bawaan)", dots: ["#556b3a", "#f1ece1", "#2e2820"] },
  sepia: { name: "Sepia", dots: ["#8a5a2b", "#efe2c8", "#3b2a1c"] },
  olive: { name: "Olive", dots: ["#6b7d2a", "#eef0e0", "#2f3322"] },
  sky: { name: "Biru langit", dots: ["#2b7bb9", "#e8f3fb", "#1f3447"] },
  sunset: { name: "Oranye senja", dots: ["#d9622b", "#fbe9d9", "#3b2218"] },
  lilac: { name: "Lilac wine", dots: ["#7b3f7f", "#f3ecf6", "#3a2238"] },
  mono: { name: "Hitam putih (foto lama)", dots: ["#2e2e2e", "#e9e9e7", "#1c1c1c"] },
};

const prof = (u = AUTH.current) =>
  (u.profile = { ...PROFILE_DEFAULTS, displayName: u.name, ...(u.profile || {}) });
const profLabel = (u = AUTH.current) => prof(u).penName || prof(u).displayName || u.name;
const initialsOf = (s) =>
  (
    s
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("") || "?"
  ).toUpperCase();

function avatarHtml(size = 40) {
  const p = prof();
  const inner = p.photo ? `<img src="${esc(p.photo)}" alt="" />` : esc(initialsOf(profLabel()));
  return `<span class="avatar" style="--sz:${size}px;background:${AVATAR_COLORS[p.color] || AVATAR_COLORS.moss}">${inner}</span>`;
}

function renderUserChip() {
  AUTH.current.display = profLabel(); // dipakai sebagai nama penulis di ekspor
  $("userChip").innerHTML = avatarHtml(30);
  if (typeof renderUserMenu === "function") renderUserMenu();
  renderSidebarProfile();
  renderSidebarGoal();
  renderSidebarRecent();
}

/* --- Tema & huruf editor ---------------------------------------------------- */
function setTheme(mode, save = true) {
  const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  try {
    localStorage.setItem("ns-theme", mode);
  } catch (e) {
    /* penyimpanan ditolak: tema tetap berlaku untuk sesi ini */
  }
  if (typeof updateThemeIcon === "function") updateThemeIcon();
  if (save && AUTH.current) {
    prof().theme = mode;
    authSave();
  }
}

function applyEditorPrefs() {
  const p = prof();
  const root = document.documentElement.style;
  root.setProperty("--ed-font", FONTS[p.font] || FONTS.serif);
  root.setProperty("--ed-size", p.size + "px");
  root.setProperty("--ed-lh", p.lh);
}

function setPalette(name, save = true) {
  if (!PALETTES[name]) name = "earth";
  if (name === "earth") delete document.documentElement.dataset.palette;
  else document.documentElement.dataset.palette = name;
  try {
    localStorage.setItem("ns-palette", name);
  } catch (e) {
    /* abaikan */
  }
  if (save && AUTH.current) {
    prof().palette = name;
    authSave();
  }
}

/* Dipanggil saat login berhasil (dan saat sesi dipulihkan). */
function applyProfilePrefs() {
  const p = prof();
  if (AUTH.fresh) {
    // login/daftar baru: bahasa yang sedang dipakai di halaman sambutan menang
    if (p.lang !== LANG) {
      p.lang = LANG;
      authSave();
    }
  } else if (p.lang && p.lang !== LANG) {
    // sesi dipulihkan: ikuti bahasa tersimpan di profil
    localStorage.setItem("ns-lang", p.lang);
    location.reload();
    return;
  }
  setPalette(p.palette, false);
  setTheme(p.theme, false);
  applyEditorPrefs();
  renderUserChip();
}

/* --- Aktivitas menulis (disimpan di perangkat ini) ------------------------------- */
const act = { timer: 0 };
const actKey = () => "ns-activity-" + AUTH.current.id;
const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function actLoad() {
  try {
    return JSON.parse(localStorage.getItem(actKey()) || "{}");
  } catch (e) {
    return {};
  }
}

/* Selisih kata hari ini per novel: kata sekarang dikurangi kata saat novel pertama kali dibuka hari ini. */
function activityUpdate(opening = false) {
  if (!AUTH.current || !state?.docs) return;
  const a = actLoad();
  const d = todayKey();
  a.days ||= {};
  if (a.date !== d) Object.assign(a, { date: d, base: {}, now: {} });
  const words_ = totalWords();
  if (a.base[userKey] == null) a.base[userKey] = words_;
  a.now[userKey] = words_;
  a.days[d] = Object.keys(a.now).reduce((s, k) => s + Math.max(0, a.now[k] - (a.base[k] ?? a.now[k])), 0);
  const keep = Object.keys(a.days).sort().slice(-400);
  a.days = Object.fromEntries(keep.map((k) => [k, a.days[k]]));
  try {
    localStorage.setItem(actKey(), JSON.stringify(a));
  } catch (e) {
    /* abaikan */
  }
  if (typeof renderSidebarGoal === "function") renderSidebarGoal(); // persentase di sidebar ikut bergerak saat menulis
}
const activityOpen = () => activityUpdate(true);
function activityTick() {
  clearTimeout(act.timer);
  act.timer = setTimeout(activityUpdate, 2500);
}

function streakOf(days) {
  let n = 0;
  const d = new Date();
  if (!(days[todayKey(d)] > 0)) d.setDate(d.getDate() - 1); // hari ini belum menulis: hitung sampai kemarin
  while (days[todayKey(d)] > 0) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/* --- Render halaman profil ----------------------------------------------------- */
const wordsOfState = (s) => (s.docs ? docsWords(s.docs) : words(s.draft?.content || ""));

/* --- Profil mini di sidebar + menu pengaturan akun ----------------------------- */
const ACCOUNT = { pane: "profile", open: false };
const ACCOUNT_PANES = {
  profile: "acctProfile",
  prefs: "acctPrefs",
  security: "acctSecurity",
  data: "acctData",
};

function renderSidebarProfile() {
  $("sbAvatar").innerHTML = avatarHtml(40);
  $("sbGreet").textContent = GREET[todOf()] + ",";
  $("sbName").textContent = profLabel();
}

/* Menu pengaturan terbuka di bawah profil; butir aktif ditandai; panel yang sesuai ditampilkan. */
function syncAccountMenu() {
  $("sbMenu").classList.toggle("hidden", !ACCOUNT.open);
  $("sbProfile").setAttribute("aria-expanded", String(ACCOUNT.open));
  document
    .querySelectorAll("[data-account]")
    .forEach((b) =>
      b.classList.toggle("active", currentTab === "account" && b.dataset.account === ACCOUNT.pane),
    );
  Object.entries(ACCOUNT_PANES).forEach(([k, id]) => $(id).classList.toggle("hidden", k !== ACCOUNT.pane));
}

function showAccount(pane = "profile") {
  ACCOUNT.pane = pane;
  ACCOUNT.open = true;
  showTab("account");
}

function renderAccount() {
  if (!AUTH.current) return;
  const u = AUTH.current;
  const p = prof();
  syncAccountMenu();
  $("pfAvatarEdit").innerHTML = avatarHtml(72);
  $("pfSince").textContent =
    `Anggota sejak ${new Date(u.created).toLocaleDateString(UI_LOCALE, { dateStyle: "long" })}`;
  $("pfDisplay").value = p.displayName;
  $("pfPenInput").value = p.penName;
  $("pfBioInput").value = p.bio;
  $("pfBioCount").textContent = `(${p.bio.length}/280)`;
  $("pfUsername").value = u.name;
  $("pfTheme").value = p.theme;
  $("pfLang").value = p.lang || LANG;
  $("pfFont").value = p.font;
  $("pfSize").value = String(p.size);
  $("pfLh").value = String(p.lh);
  $("pfGoal").value = p.goal;
  $("pfSwatches").innerHTML = Object.entries(AVATAR_COLORS)
    .map(
      ([k, c]) =>
        `<button type="button" role="radio" aria-checked="${k === p.color}" aria-label="Warna ${k}" class="sw${k === p.color ? " on" : ""}" data-c="${k}" style="--c:${c}"></button>`,
    )
    .join("");
  $("pfSwatches")
    .querySelectorAll(".sw")
    .forEach((b) => (b.onclick = () => saveProfilePart({ color: b.dataset.c }, true)));
  $("pfPalettes").innerHTML = Object.entries(PALETTES)
    .map(
      ([k, v]) =>
        `<button type="button" role="radio" aria-checked="${k === (p.palette || "earth")}" class="pal${k === (p.palette || "earth") ? " on" : ""}" data-p="${k}"><span class="dots">${v.dots.map((c) => `<i style="--c:${c}"></i>`).join("")}</span><span>${v.name}</span></button>`,
    )
    .join("");
  $("pfPalettes")
    .querySelectorAll(".pal")
    .forEach(
      (b) =>
        (b.onclick = () => {
          setPalette(b.dataset.p);
          renderAccount();
        }),
    );
  updateSample();
}

function updateSample() {
  const el = $("pfSample");
  el.style.fontFamily = FONTS[$("pfFont").value];
  el.style.fontSize = $("pfSize").value + "px";
  el.style.lineHeight = $("pfLh").value;
}

/* --- Menyimpan --------------------------------------------------------------- */
async function saveProfilePart(patch, rerender = false) {
  Object.assign(prof(), patch);
  await authSave();
  renderUserChip();
  if (rerender) renderAccount();
}

$("pfSave").onclick = async () => {
  await saveProfilePart(
    {
      displayName: $("pfDisplay").value.trim() || AUTH.current.name,
      penName: $("pfPenInput").value.trim(),
      bio: $("pfBioInput").value.trim(),
    },
    true,
  );
  toast("Profil tersimpan.", "ok");
};
$("pfBioInput").addEventListener(
  "input",
  () => ($("pfBioCount").textContent = `(${$("pfBioInput").value.length}/280)`),
);

$("pfPhotoBtn").onclick = () => $("pfPhotoInput").click();
$("pfPhotoInput").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const cv = document.createElement("canvas");
    cv.width = cv.height = 160;
    cv.getContext("2d").drawImage(
      bmp,
      (bmp.width - side) / 2,
      (bmp.height - side) / 2,
      side,
      side,
      0,
      0,
      160,
      160,
    );
    await saveProfilePart({ photo: cv.toDataURL("image/jpeg", 0.82) }, true);
    toast("Foto profil diperbarui.", "ok");
  } catch (err) {
    toast("Gambar tidak bisa dibaca. Coba file JPG atau PNG lain.", "error");
  }
};
$("pfPhotoDel").onclick = () => saveProfilePart({ photo: null }, true);

// preferensi tersimpan dan langsung diterapkan saat diubah
const prefChange = async () => {
  updateSample();
  const p = prof();
  const goal = Math.min(20000, Math.max(50, parseInt($("pfGoal").value, 10) || p.goal));
  Object.assign(p, { font: $("pfFont").value, size: +$("pfSize").value, lh: +$("pfLh").value, goal });
  setTheme($("pfTheme").value, false);
  p.theme = $("pfTheme").value;
  if ($("pfLang").value !== LANG) {
    p.lang = $("pfLang").value;
    await authSave();
    sessionStorage.setItem("ns-open-tab", "account:prefs");
    return setLanguage(p.lang); // muat ulang dengan bahasa baru
  }
  applyEditorPrefs();
  await authSave();
  renderAccount();
};
["pfTheme", "pfLang", "pfFont", "pfSize", "pfLh", "pfGoal"].forEach((id) =>
  $(id).addEventListener("change", prefChange),
);
$("themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
$("sbProfile").onclick = () => {
  ACCOUNT.open = !ACCOUNT.open;
  syncAccountMenu();
};
document
  .querySelectorAll("[data-account]")
  .forEach((b) => (b.onclick = () => showAccount(b.dataset.account)));

$("pfUserSave").onclick = async () => {
  const name = $("pfUsername").value.trim().toLowerCase();
  if (name === AUTH.current.name) return toast("Nama pengguna belum berubah.", "info");
  if (!/^[a-z0-9_.-]{3,24}$/.test(name))
    return toast("Nama pengguna 3–24 karakter: huruf, angka, titik, strip, atau garis bawah.", "warn");
  if (AUTH.users.some((x) => x.name === name)) return toast("Nama pengguna sudah dipakai.", "warn");
  AUTH.current.name = name;
  await authSave();
  renderUserChip();
  renderAccount();
  toast("Nama pengguna diganti. Gunakan nama baru saat masuk berikutnya.", "ok");
};

$("pwSave").onclick = async () => {
  const u = AUTH.current;
  const old = $("pwOld").value;
  const n1 = $("pwNew").value;
  if (!old || !n1) return toast("Isi kata sandi lama dan baru.", "warn");
  if (n1.length < 8) return toast("Kata sandi baru minimal 8 karakter.", "warn");
  if (n1 !== $("pwNew2").value) return toast("Ulangan kata sandi baru belum sama.", "warn");
  if ((await hashPassword(old, u.salt)) !== u.hash) return toast("Kata sandi lama salah.", "error");
  u.salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
  u.hash = await hashPassword(n1, u.salt);
  await authSave();
  ["pwOld", "pwNew", "pwNew2"].forEach((id) => ($(id).value = ""));
  toast("Kata sandi diganti.", "ok");
};

$("pfDownload").onclick = async () => {
  await persist();
  const files = [];
  for (const pr of PROJ.list) {
    const s = pr === PROJ.active ? state : await idbGet(pr.key);
    if (s)
      files.push({
        name: `${slugify(s.project)}-${pr.id.slice(0, 4)}.json`,
        text: JSON.stringify(s, null, 2),
      });
  }
  downloadBlob(zipStore(files, "application/zip"), `novel-studio-semua-novel-${todayKey()}.zip`);
  toast(`${files.length} novel diunduh.`, "ok");
};

$("pfDelete").onclick = async () => {
  const u = AUTH.current;
  const typed = await promptDialog(
    `Ketik nama pengguna “${u.name}” untuk menghapus akun ini beserta SEMUA novelnya. Ini tidak bisa dibatalkan.`,
    { title: "Hapus akun", ok: "Hapus permanen" },
  );
  if (typed === null) return;
  if (typed.trim() !== u.name) return toast("Nama pengguna tidak cocok. Akun tidak dihapus.", "warn");
  AUTH.deleted = true; // hentikan penyimpanan otomatis yang tertunda
  for (const pr of PROJ.list) await idbDel(pr.key);
  await idbDel(projRegKey());
  await idbDel(abHandleKey());
  AUTH.users = AUTH.users.filter((x) => x.id !== u.id);
  await authSave();
  ["ns-session", "ns-project-", "ns-ab-", "ns-sync-", "ns-ai-", "ns-activity-"].forEach((k) =>
    localStorage.removeItem(k.endsWith("-") ? k + u.id : k),
  );
  sessionStorage.removeItem("ns-session");
  location.reload();
};

// tema awal (sebelum login pun mengikuti pilihan terakhir di perangkat ini)
setTheme(localStorage.getItem("ns-theme") || "light", false);
