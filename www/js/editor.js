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

function editorUndo() {
  const e = $("editor");
  if (!e) return;
  e.focus();
  document.execCommand("undo");
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}

function editorRedo() {
  const e = $("editor");
  if (!e) return;
  e.focus();
  document.execCommand("redo");
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}

function insertBlockQuote() {
  const e = $("editor");
  if (!e) return;
  const start = e.selectionStart;
  const end = e.selectionEnd;
  const val = e.value;
  const lineStart = val.lastIndexOf("\n", start - 1) + 1;
  const lineEndIdx = val.indexOf("\n", end);
  const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
  const block = val.slice(lineStart, lineEnd);
  const quoted = block.split("\n").map((line) => (line.startsWith("> ") ? line : "> " + line)).join("\n");
  e.focus();
  e.setRangeText(quoted, lineStart, lineEnd, "select");
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}

function insertStrikethrough() {
  wrapSelection("~~");
}

function insertLink(urlInput = "", labelInput = "") {
  const e = $("editor");
  if (!e) return;
  const start = e.selectionStart;
  const end = e.selectionEnd;
  const selectedText = e.value.slice(start, end).trim();
  const rawUrl = (urlInput || prompt("Masukkan URL tautan (https://...):", "https://") || "").trim();
  if (!rawUrl) return;
  const safeUrl = /^(https?:\/\/|mailto:)/i.test(rawUrl) ? rawUrl : "https://" + rawUrl;
  const linkLabel = (labelInput || selectedText || "Tautan").trim();
  const mdLink = `[${linkLabel}](${safeUrl})`;
  e.focus();
  e.setRangeText(mdLink, start, end, "select");
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}

function insertImageFromSource(srcInput = "", altInput = "") {
  const e = $("editor");
  if (!e) return;
  const src = (srcInput || prompt("Masukkan URL atau path gambar:", "") || "").trim();
  if (!src) return;
  const alt = (altInput || prompt("Keterangan / alt gambar:", "Ilustrasi") || "Ilustrasi").trim();
  const start = e.selectionStart;
  const end = e.selectionEnd;
  e.focus();
  e.setRangeText(`![${alt}](${src})`, start, end, "select");
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}

function triggerEditorImagePicker() {
  let picker = document.getElementById("editorImageFileInput");
  if (!picker) {
    picker = document.createElement("input");
    picker.type = "file";
    picker.id = "editorImageFileInput";
    picker.accept = "image/*";
    picker.style.display = "none";
    picker.addEventListener("change", () => {
      const file = picker.files && picker.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const defaultAlt = file.name.replace(/\.[^.]+$/, "");
          insertImageFromSource(reader.result, defaultAlt);
        }
      };
      reader.readAsDataURL(file);
      picker.value = "";
    });
    document.body.appendChild(picker);
  }
  picker.click();
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest(".toolbar button[data-action]");
  if (!btn) return;
  const act = btn.getAttribute("data-action");
  if (act === "undo" && typeof editorUndo === "function") editorUndo();
  else if (act === "redo" && typeof editorRedo === "function") editorRedo();
  else if (act === "quote" && typeof insertBlockQuote === "function") insertBlockQuote();
  else if (act === "strike" && typeof insertStrikethrough === "function") insertStrikethrough();
  else if (act === "link" && typeof insertLink === "function") insertLink();
  else if (act === "image" && typeof triggerEditorImagePicker === "function") triggerEditorImagePicker();
});

function notifyEditorChanged(el) {
  if (!el) return;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  if (typeof renderStats === "function") renderStats();
  if (typeof persist === "function") persist();
}


(function setupRichTextEditorV2() {
  const ta = document.getElementById("editor");
  const re = document.getElementById("richEditor");
  const toolbar = document.querySelector(".toolbar");
  if (!ta || !re) return;

  let syncingFromTa = false;
  let syncingFromRe = false;
  let savedRange = null;

  function looksLikeHtml(str) {
    return /<\/?(p|div|br|b|strong|i|em|u|s|strike|h1|h2|blockquote|ul|ol|li|img|a|hr)\b/i.test(str || "");
  }

  function plainTextToHtml(text) {
    const clean = String(text || "").replace(/\r\n/g, "\n");
    if (!clean.trim()) return "";
    return clean
      .split(/\n{2,}/)
      .map((para) => {
        const escaped = para
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br>");
        return `<p>${escaped}</p>`;
      })
      .join("");
  }

  function saveSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (re.contains(range.startContainer) && re.contains(range.endContainer)) {
      savedRange = range.cloneRange();
    }
  }

  function restoreSelection() {
    if (!savedRange) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges();
    sel.addRange(savedRange);
    return true;
  }

  function captureScroll() {
    return {
      winX: window.scrollX,
      winY: window.scrollY,
      reTop: re.scrollTop,
      reLeft: re.scrollLeft
    };
  }

  function restoreScroll(pos) {
    if (!pos) return;
    requestAnimationFrame(() => {
      re.scrollTop = pos.reTop;
      re.scrollLeft = pos.reLeft;
      window.scrollTo(pos.winX, pos.winY);
    });
  }

  function updateActiveStates() {
    if (!toolbar) return;
    const map = [
      { sel: '.toolbar button[data-wrap="**"]', cmd: "bold" },
      { sel: '.toolbar button[data-wrap="*"]', cmd: "italic" },
      { sel: '.toolbar button[data-wrap="__"]', cmd: "underline" },
      { sel: '.toolbar button[data-action="strike"]', cmd: "strikeThrough" }
    ];
    map.forEach(({ sel, cmd }) => {
      const btn = toolbar.querySelector(sel);
      if (!btn) return;
      let active = false;
      try {
        active = document.queryCommandState(cmd);
      } catch (_) {
        active = false;
      }
      btn.classList.toggle("is-active", Boolean(active));
    });
  }

  function syncRichFromTextarea() {
    if (syncingFromRe) return;
    syncingFromTa = true;
    const val = ta.value || "";
    const nextHtml = looksLikeHtml(val) ? val : plainTextToHtml(val);
    if (re.innerHTML !== nextHtml) {
      re.innerHTML = nextHtml;
    }
    re.contentEditable = ta.readOnly ? "false" : "true";
    syncingFromTa = false;
    updateActiveStates();
  }

  function syncTextareaFromRich() {
    if (syncingFromTa) return;
    syncingFromRe = true;
    const currentHtml = re.innerHTML.trim() === "<br>" ? "" : re.innerHTML;
    ta.value = currentHtml;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof renderStats === "function") renderStats();
    if (typeof persist === "function") persist();
    syncingFromRe = false;
    saveSelection();
    updateActiveStates();
  }

  function getClosestBlockquote() {
    const sel = window.getSelection();
    let node = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).startContainer : null;
    if (!node && savedRange) node = savedRange.startContainer;
    if (!node) return null;
    if (node.nodeType === 3) node = node.parentElement;
    return node && node.closest ? node.closest("blockquote") : null;
  }

  function runRichCommand(cmd, value = null) {
    const pos = captureScroll();
    if (!restoreSelection()) {
      re.focus({ preventScroll: true });
    }
    try {
      document.execCommand(cmd, false, value);
    } catch (_) {}
    syncTextareaFromRich();
    restoreScroll(pos);
  }

  re.addEventListener("input", () => {
    syncTextareaFromRich();
  });

  document.addEventListener("selectionchange", () => {
    saveSelection();
    updateActiveStates();
  });

  const taProto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  if (taProto && taProto.set) {
    Object.defineProperty(ta, "value", {
      get() {
        return taProto.get.call(this);
      },
      set(v) {
        taProto.set.call(this, v);
        syncRichFromTextarea();
      },
      configurable: true
    });
  }

  const lockBtn = document.getElementById("lockBtn");
  if (lockBtn) {
    lockBtn.addEventListener("click", () => {
      setTimeout(syncRichFromTextarea, 0);
    });
  }

  window.editorUndo = function () {
    const pos = captureScroll();
    restoreSelection();
    try {
      document.execCommand("undo");
    } catch (_) {}
    syncingFromRe = true;
    ta.value = re.innerHTML.trim() === "<br>" ? "" : re.innerHTML;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof renderStats === "function") renderStats();
    if (typeof persist === "function") persist();
    syncingFromRe = false;
    saveSelection();
    updateActiveStates();
    restoreScroll(pos);
  };

  window.editorRedo = function () {
    const pos = captureScroll();
    restoreSelection();
    try {
      document.execCommand("redo");
    } catch (_) {}
    syncingFromRe = true;
    ta.value = re.innerHTML.trim() === "<br>" ? "" : re.innerHTML;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof renderStats === "function") renderStats();
    if (typeof persist === "function") persist();
    syncingFromRe = false;
    saveSelection();
    updateActiveStates();
    restoreScroll(pos);
  };

  window.insertBlockQuote = function () {
    const pos = captureScroll();
    restoreSelection();
    const bq = getClosestBlockquote();
    if (bq) {
      // Keluarkan dari blockquote ke paragraf biasa
      const p = document.createElement("p");
      p.innerHTML = bq.innerHTML || "<br>";
      bq.parentNode.replaceChild(p, bq);
      const range = document.createRange();
      range.selectNodeContents(p);
      range.collapse(false);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      syncTextareaFromRich();
    } else {
      runRichCommand("formatBlock", "blockquote");
    }
    restoreScroll(pos);
  };

  window.insertStrikethrough = function () {
    runRichCommand("strikeThrough");
  };

  window.insertLink = function (urlInput = "", labelInput = "") {
    const pos = captureScroll();
    restoreSelection();
    const sel = window.getSelection();
    const selectedText = sel && sel.toString().trim() ? sel.toString().trim() : "";
    const rawUrl = String(urlInput || prompt("Masukkan URL tautan (https://...):", "https://") || "").trim();
    if (!rawUrl) {
      restoreScroll(pos);
      return;
    }
    const safeUrl = /^(https?:\/\/|mailto:)/i.test(rawUrl) ? rawUrl : "https://" + rawUrl;
    const label = String(labelInput || selectedText || safeUrl).trim();
    if (selectedText) {
      document.execCommand("createLink", false, safeUrl);
    } else {
      document.execCommand("insertHTML", false, `<a href="${safeUrl}" target="_blank" rel="noopener">${label}</a>`);
    }
    syncTextareaFromRich();
    restoreScroll(pos);
  };

  window.insertImageFromSource = function (srcInput = "", altInput = "") {
    const pos = captureScroll();
    restoreSelection();
    const src = String(srcInput || prompt("Masukkan URL atau path gambar:", "") || "").trim();
    if (!src) {
      restoreScroll(pos);
      return;
    }
    const alt = String(altInput || "Ilustrasi").trim();
    const safeAlt = alt.replace(/"/g, "&quot;");
    const imgHtml = `<img src="${src}" alt="${safeAlt}" /><p><br></p>`;
    document.execCommand("insertHTML", false, imgHtml);
    syncTextareaFromRich();
    restoreScroll(pos);
  };

  if (toolbar) {
    toolbar.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest("button");
      if (btn) {
        saveSelection();
        e.preventDefault();
      }
    }, true);

    toolbar.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;

      const act = btn.getAttribute("data-action");
      const wrap = btn.getAttribute("data-wrap");
      const prefix = btn.getAttribute("data-prefix");

      e.preventDefault();
      e.stopPropagation();

      const pos = captureScroll();

      if (act) {
        if (act === "undo") window.editorUndo();
        else if (act === "redo") window.editorRedo();
        else if (act === "quote") window.insertBlockQuote();
        else if (act === "strike") window.insertStrikethrough();
        else if (act === "link") window.insertLink();
        else if (act === "image" && typeof triggerEditorImagePicker === "function") triggerEditorImagePicker();
        restoreScroll(pos);
        return;
      }

      if (wrap === "**") runRichCommand("bold");
      else if (wrap === "*") runRichCommand("italic");
      else if (wrap === "__") runRichCommand("underline");
      else if (prefix === "# ") runRichCommand("formatBlock", "h1");
      else if (prefix === "## ") runRichCommand("formatBlock", "h2");
      else if (prefix === "- ") runRichCommand("insertUnorderedList");

      restoreScroll(pos);
    }, true);
  }

  syncRichFromTextarea();
})();
