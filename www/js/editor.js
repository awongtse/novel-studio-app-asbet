/* editor.js — perilaku area menulis: autosave, toolbar format, kunci naskah, mode fokus, tema. */

function wrapSelection(marker) {
  const e = $("editor"),
    a = e.selectionStart,
    b = e.selectionEnd,
    txt = e.value;
  e.setRangeText(marker + txt.slice(a, b) + marker, a, b, "select");
  e.focus();
  persist();
}
function prefixLine(prefix) {
  const e = $("editor"),
    a = e.selectionStart,
    lineStart = e.value.lastIndexOf("\n", a - 1) + 1;
  e.setRangeText(prefix, lineStart, lineStart, "end");
  e.focus();
  persist();
}

$("editor").addEventListener("input", () => {
  renderStats();
  $("saveState").textContent = "Menyimpan…";
  clearTimeout(window.saveTimer);
  window.saveTimer = setTimeout(persist, 450);
});
$("docTitle").addEventListener("input", () => {
  clearTimeout(window.saveTimer);
  window.saveTimer = setTimeout(persist, 450);
});
$("lockBtn").onclick = () => {
  locked = !locked;
  $("lockBtn").textContent = locked ? "Buka kunci naskah" : "Kunci naskah";
  $("editor").readOnly = locked;
  $("commitBtn").disabled = locked;
  $("quickCommit").disabled = locked;
};
$("focusBtn").onclick = () => {
  document.querySelector(".sidebar").classList.toggle("hidden");
  document.querySelector(".stats").classList.toggle("hidden");
  $("focusBtn").textContent = document.querySelector(".sidebar").classList.contains("hidden")
    ? "Keluar fokus"
    : "Fokus";
};
document.querySelectorAll("[data-wrap]").forEach((b) => (b.onclick = () => wrapSelection(b.dataset.wrap)));
document.querySelectorAll("[data-prefix]").forEach((b) => (b.onclick = () => prefixLine(b.dataset.prefix)));
$("insertScene").onclick = () => {
  const e = $("editor");
  e.setRangeText("\n\n* * *\n\n", e.selectionStart, e.selectionEnd, "end");
  e.focus();
  persist();
};
