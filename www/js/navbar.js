/* ==========================================================================
   navbar.js — bilah atas: breadcrumb posisi sekarang (Novel Studio / novel / bagian),
   menu profil pada chip avatar, dan ikon tema yang mengikuti mode warna.
   Tombol ikon memakai tooltip CSS (atribut data-tip) yang juga tampil saat difokus.
   ========================================================================== */

/* Posisi sekarang: Beranda/Pengaturan Akun, atau  novel / bagian  saat menulis. */
function renderCrumbs() {
  const box = $("crumbs");
  const tab = typeof currentTab === "string" ? currentTab : "home";
  let html = "";
  const sep = `<span class="sep" aria-hidden="true">/</span>`;
  if (tab === "home") html = sep + `<span class="crumb cur" aria-current="page">Beranda</span>`;
  else if (tab === "account") html = sep + `<span class="crumb cur" aria-current="page">Pengaturan Akun</span>`;
  else if (typeof state !== "undefined" && state?.project) {
    const label = document.querySelector(`.nav button[data-tab="${tab}"]`)?.textContent.trim() || "Editor";
    html =
      `<span class="crumb-proj">${sep}<button class="crumb crumb-link" id="crumbProject" title="${esc(state.project)}">${esc(state.project)}</button></span>` +
      sep +
      `<span class="crumb cur" aria-current="page">${esc(label)}</span>`;
  }
  box.innerHTML = html;
  const proj = $("crumbProject");
  if (proj) proj.onclick = () => showTab("write"); // klik nama novel = kembali ke editornya
}

/* --- Menu profil (chip avatar) -------------------------------------------------------------- */
function renderUserMenu() {
  if (!AUTH.current) return;
  $("umAvatar").innerHTML = avatarHtml(40);
  $("umGreet").textContent = GREET[todOf()] + ",";
  $("umName").textContent = profLabel();
  $("umUser").textContent = "@" + AUTH.current.name;
}

function setUserMenu(open) {
  $("userMenu").classList.toggle("hidden", !open);
  $("userChip").setAttribute("aria-expanded", String(open));
  if (open) {
    renderUserMenu();
    $("userMenu").querySelector("[data-um]").focus();
  }
}

$("userChip").onclick = (e) => {
  e.stopPropagation();
  setUserMenu($("userMenu").classList.contains("hidden"));
};
document.addEventListener("click", (e) => {
  if (!e.target.closest(".user-wrap")) setUserMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("userMenu").classList.contains("hidden")) {
    setUserMenu(false);
    $("userChip").focus();
  }
});
document.querySelectorAll("#userMenu [data-um]").forEach(
  (b) =>
    (b.onclick = () => {
      setUserMenu(false);
      showAccount(b.dataset.um);
    }),
);

/* Ikon tema: bulan di mode terang (menuju gelap), matahari di mode gelap (menuju terang). */
function updateThemeIcon() {
  const dark = document.documentElement.dataset.theme === "dark";
  const tip = dark ? "Beralih ke tema terang" : "Beralih ke tema gelap";
  $("themeBtn").innerHTML = `<svg class="ico"><use href="#i-${dark ? "sun" : "moon"}"/></svg>`;
  $("themeBtn").setAttribute("data-tip", tip);
  $("themeBtn").setAttribute("aria-label", tip);
}
updateThemeIcon();
