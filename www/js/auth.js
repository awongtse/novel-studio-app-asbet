/* ==========================================================================
   Akun lokal — daftar, masuk, keluar. Satu workspace terpisah per akun.
   CATATAN: akun hanya ada di browser ini (tidak ada server). Kata sandi
   di-hash (PBKDF2) sebelum disimpan, tetapi ini bukan pengganti keamanan
   server. Lupa kata sandi = akun tidak bisa dipulihkan; gunakan Backup JSON.
   ========================================================================== */

const AUTH = { users: [], current: null, mode: "login", done: null };

const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashPassword(password, saltB64) {
  if (!crypto.subtle) throw Error("Browser tidak mendukung enkripsi. Buka lewat localhost atau Live Server.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromB64(saltB64), iterations: 150000, hash: "SHA-256" },
    key,
    256,
  );
  return toB64(bits);
}

function authLoad() {
  return new Promise((resolve) => {
    const r = db.transaction(STORE).objectStore(STORE).get("users");
    r.onsuccess = () => resolve(r.result || []);
    r.onerror = () => resolve([]);
  });
}

function authSave() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(AUTH.users, "users");
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function authEnter(user, remember, fresh = false) {
  AUTH.current = user;
  AUTH.fresh = fresh; // true = baru saja login/daftar -> arahkan ke halaman profil
  userKey = user.key;
  const store = remember ? localStorage : sessionStorage;
  localStorage.removeItem("ns-session");
  sessionStorage.removeItem("ns-session");
  store.setItem("ns-session", user.id);
  $("authScreen").classList.add("hidden");
  $("authModal").classList.add("hidden");
  applyProfilePrefs(); // tema, huruf editor, dan chip profil
  if (AUTH.done) AUTH.done();
}

function authMode(mode) {
  AUTH.mode = mode;
  document
    .querySelectorAll("[data-auth]")
    .forEach((b) => b.classList.toggle("active", b.dataset.auth === mode));
  $("auConfWrap").classList.toggle("hidden", mode !== "register");
  $("auSubmit").textContent = mode === "register" ? "Buat akun" : "Masuk";
  $("auPass").autocomplete = mode === "register" ? "new-password" : "current-password";
  $("auErr").textContent = "";
}

async function authSubmit() {
  const name = $("auUser").value.trim().toLowerCase();
  const pass = $("auPass").value;
  const remember = $("auRemember").checked;
  const fail = (msg) => ($("auErr").textContent = msg);
  try {
    if (AUTH.mode === "register") {
      if (!/^[a-z0-9_.-]{3,24}$/.test(name))
        return fail("Nama pengguna 3–24 karakter: huruf, angka, titik, strip, atau garis bawah.");
      if (pass.length < 8) return fail("Kata sandi minimal 8 karakter.");
      if (pass !== $("auConf").value) return fail("Kata sandi dan ulangannya belum sama.");
      if (AUTH.users.some((u) => u.name === name))
        return fail("Nama pengguna sudah dipakai. Pilih yang lain.");
      const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
      const id = uid();
      // Akun pertama mewarisi data lama (kunci "main") agar naskah lama tidak hilang.
      const user = {
        id,
        name,
        display: name,
        salt,
        hash: await hashPassword(pass, salt),
        key: AUTH.users.length ? "ws:" + id : "main",
        created: Date.now(),
      };
      AUTH.users.push(user);
      await authSave();
      authEnter(user, remember, true);
    } else {
      const user = AUTH.users.find((u) => u.name === name);
      const ok = user && (await hashPassword(pass, user.salt)) === user.hash;
      if (!ok) {
        await new Promise((r) => setTimeout(r, 700)); // memperlambat tebakan beruntun
        return fail("Nama pengguna atau kata sandi salah.");
      }
      authEnter(user, remember, true);
    }
  } catch (e) {
    fail(e.message);
  }
}

/* Dipanggil dari init() di app.js. Selesai setelah pengguna berhasil masuk. */
async function authGate() {
  AUTH.users = await authLoad();
  const sid = localStorage.getItem("ns-session") || sessionStorage.getItem("ns-session");
  const saved = AUTH.users.find((u) => u.id === sid);
  if (saved) return authEnter(saved, !!localStorage.getItem("ns-session"));
  authMode(AUTH.users.length ? "login" : "register");
  welcomeShow(); // halaman sambutan; jendela masuk/daftar dibuka dari sana
  return new Promise((resolve) => (AUTH.done = resolve));
}

document.querySelectorAll("[data-auth]").forEach((b) => (b.onclick = () => authMode(b.dataset.auth)));
$("auSubmit").onclick = authSubmit;
["auUser", "auPass", "auConf"].forEach((id) =>
  $(id).addEventListener("keydown", (e) => e.key === "Enter" && authSubmit()),
);
$("logoutBtn").onclick = () => {
  localStorage.removeItem("ns-session");
  sessionStorage.removeItem("ns-session");
  location.reload();
};
