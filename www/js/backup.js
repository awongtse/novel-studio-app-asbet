/* backup.js — unduh dan pulihkan seluruh novel yang sedang dibuka (JSON). */

async function exportBackup() {
  await persist();
  const blob = new Blob(
    [
      JSON.stringify(
        { ...state, exportedAt: new Date().toISOString(), format: "novel-studio-backup-v1" },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    "novel-studio-" +
    (state.project || "novel").toLowerCase().replace(/[^a-z0-9]+/g, "-") +
    "-" +
    new Date().toISOString().slice(0, 10) +
    ".json";
  a.click();
  URL.revokeObjectURL(a.href);
}
async function importBackup(file) {
  try {
    const x = JSON.parse(await file.text());
    if (!x || !Array.isArray(x.versions) || !Array.isArray(x.branches))
      throw Error("Format backup tidak dikenal");
    const ok = await confirmDialog(
      "Impor backup akan mengganti seluruh isi novel yang sedang dibuka. Lanjutkan?",
      {
        title: "Impor backup",
        ok: "Impor",
        danger: true,
      },
    );
    if (!ok) return;
    state = x;
    normalizeState();
    loadActiveDoc();
    await persist();
    render();
    toast("Backup berhasil dipulihkan.", "ok");
  } catch (e) {
    toast("Backup gagal dibaca: " + e.message, "error", 7000);
  }
}

$("exportBtn").onclick = exportBackup;
$("exportBtn2").onclick = exportBackup;
$("importBtn").onclick = () => $("importFile").click();
$("importFile").onchange = (e) => e.target.files[0] && importBackup(e.target.files[0]);
