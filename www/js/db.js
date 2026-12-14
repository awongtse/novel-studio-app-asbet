/* ==========================================================================
   db.js — penyimpanan lokal (IndexedDB). Satu object store, kunci bebas:
   workspace novel (userKey), daftar akun ("users"), daftar novel ("projects:<id>").
   ========================================================================== */

const DB_NAME = "NovelStudioDB";
const STORE = "workspace";
let db; // koneksi IndexedDB
let userKey = "main"; // kunci workspace novel yang sedang dibuka

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function dbGet() {
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(userKey);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function dbSet() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(state, userKey);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/* Akses kunci apa pun (dipakai akun & daftar novel). */
const idbGet = (key) =>
  new Promise((resolve) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => resolve(undefined);
  });
const idbPut = (key, val) =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
const idbDel = (key) =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
