/* ==========================================================================
   welcome.js — halaman sambutan sebelum login: salam sesuai waktu, kata yang
   berganti, latar "aliran tinta" di canvas yang mengikuti kursor, kemunculan
   bagian saat digulir, dan jendela masuk/daftar. Menghormati prefers-reduced-motion.
   ========================================================================== */

const GREET = { pagi: "Selamat pagi", siang: "Selamat siang", sore: "Selamat sore", malam: "Selamat malam" };
const todOf = (h = new Date().getHours()) =>
  h >= 5 && h < 11 ? "pagi" : h >= 11 && h < 15 ? "siang" : h >= 15 && h < 18 ? "sore" : "malam";
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;
const WEL = { frame: 0, rotate: 0, mouse: { x: -999, y: -999 }, observer: null };
const ROTATING = ["novel", "bab", "versi", "plot", "dunia cerita"];

/* Latar: ribuan goresan halus mengikuti medan sinus yang bergerak pelan; kursor memutar arahnya. */
function startInkCanvas() {
  const screen = $("authScreen");
  const cv = $("welcomeCanvas");
  const ctx = cv.getContext("2d");
  const palettes = {
    pagi: ["#556b3a", "#a8741f", "#8a8f5c", "#9a4b33"],
    siang: ["#556b3a", "#5d6b73", "#8a8f5c", "#a8741f"],
    sore: ["#9a4b33", "#a8741f", "#c98a4b", "#7a6a4f"],
    malam: ["#9fb870", "#d9a54e", "#8a8f5c", "#d98a72"],
  };
  const pal = palettes[screen.dataset.tod];
  let w,
    h,
    parts,
    t = 0,
    bg;
  const rgbOf = () => {
    const hex = getComputedStyle(screen).getPropertyValue("--w-bg").trim().replace("#", "");
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
  };
  const spawn = () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    life: 90 + Math.random() * 200,
    c: pal[(Math.random() * pal.length) | 0],
    s: 0.6 + Math.random() * 1.1,
  });
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = cv.clientWidth;
    h = cv.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bg = rgbOf();
    ctx.fillStyle = `rgb(${bg})`;
    ctx.fillRect(0, 0, w, h);
    parts = Array.from({ length: Math.min(190, Math.round((w * h) / 8500)) }, spawn);
  };
  const field = (x, y) =>
    (Math.sin(x * 0.0042 + t * 0.00035) +
      Math.cos(y * 0.0051 - t * 0.00028) +
      Math.sin((x + y) * 0.0027 + t * 0.0002)) *
    Math.PI *
    0.9;
  const step = () => {
    ctx.fillStyle = `rgba(${bg},0.06)`; // jejak memudar pelan
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.55;
    for (const p of parts) {
      let a = field(p.x, p.y);
      const dx = p.x - WEL.mouse.x;
      const dy = p.y - WEL.mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 22000) a += (1 - d2 / 22000) * 2.4; // pusaran halus di sekitar kursor
      const nx = p.x + Math.cos(a) * p.s * 1.5;
      const ny = p.y + Math.sin(a) * p.s * 1.5;
      ctx.strokeStyle = p.c;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      p.x = nx;
      p.y = ny;
      if (--p.life <= 0 || nx < -10 || ny < -10 || nx > w + 10 || ny > h + 10) Object.assign(p, spawn());
    }
    ctx.globalAlpha = 1;
    t += 16;
  };
  const loop = () => {
    if (screen.classList.contains("hidden")) return (WEL.frame = 0); // berhenti setelah login
    if (!document.hidden) step();
    WEL.frame = requestAnimationFrame(loop);
  };
  cancelAnimationFrame(WEL.frame);
  resize();
  window.addEventListener("resize", resize);
  screen.addEventListener("pointermove", (e) => (WEL.mouse = { x: e.clientX, y: e.clientY }));
  if (REDUCED_MOTION)
    for (let i = 0; i < 260; i++, t += 16) step(); // gambar diam saja
  else loop();
}

function startRotate() {
  const el = $("wRotate");
  let i = 0;
  clearInterval(WEL.rotate);
  if (REDUCED_MOTION) return;
  WEL.rotate = setInterval(() => {
    if ($("authScreen").classList.contains("hidden")) return clearInterval(WEL.rotate);
    el.classList.add("out");
    setTimeout(() => {
      el.textContent = ROTATING[++i % ROTATING.length];
      el.classList.remove("out");
    }, 280);
  }, 2400);
}

function startReveal() {
  const items = document.querySelectorAll(".w-reveal");
  if (REDUCED_MOTION || !("IntersectionObserver" in window))
    return items.forEach((e) => e.classList.add("in"));
  WEL.observer?.disconnect();
  WEL.observer = new IntersectionObserver(
    (entries) =>
      entries.forEach(
        (en) => en.isIntersecting && (en.target.classList.add("in"), WEL.observer.unobserve(en.target)),
      ),
    { root: $("authScreen"), threshold: 0.18 },
  );
  items.forEach((e) => WEL.observer.observe(e));
}

function openAuth(mode) {
  authMode(mode);
  $("authModal").classList.remove("hidden");
  $("auUser").focus();
}
function closeAuth() {
  $("authModal").classList.add("hidden");
}

/* Dipanggil dari authGate() bila belum ada sesi. */
function welcomeShow() {
  const screen = $("authScreen");
  const tod = todOf();
  screen.dataset.tod = tod;
  screen.classList.remove("hidden");
  $("wGreet").textContent = `${GREET[tod]}, penulis`;
  if (!AUTH.users.length) $("wStart").textContent = "Buat akun pertamamu";
  startInkCanvas();
  startRotate();
  startReveal();
}

document
  .querySelectorAll("[data-open-auth]")
  .forEach((b) => (b.onclick = () => openAuth(b.dataset.openAuth)));
$("authClose").onclick = closeAuth;
$("authModal").addEventListener("pointerdown", (e) => e.target === $("authModal") && closeAuth());
document.addEventListener(
  "keydown",
  (e) => e.key === "Escape" && !$("authModal").classList.contains("hidden") && closeAuth(),
);
document.querySelectorAll(".w-links a").forEach(
  (a) =>
    (a.onclick = (e) => {
      e.preventDefault();
      $(a.getAttribute("href").slice(1)).scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
    }),
);

// tombol bahasa di halaman sambutan: tampilkan bahasa tujuan
$("wLang").textContent = LANG === "en" ? "ID" : "EN";
$("wLang").onclick = () => setLanguage(LANG === "en" ? "id" : "en");
