/* Titik masuk: dijalankan terakhir, setelah semua modul dimuat. */
init().catch((e) => {
  setStatus("Penyimpanan gagal");
  console.error(e);
  toast(
    "Browser tidak dapat membuka penyimpanan lokal. Coba Chrome/Edge/Firefox versi terbaru.",
    "error",
    20000,
  );
});
