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



(function setupRichTextEditorV3() {
  const ta = document.getElementById("editor");
  const re = document.getElementById("richEditor");
  const toolbar = document.querySelector(".toolbar");
  if (!ta || !re) return;

  let syncingFromTa = false;
  let syncingFromRe = false;
  let savedRange = null;

  const FORMAT_SPECS = {
    bold: { cmd: "bold", tags: ["B", "STRONG"], selector: '.toolbar button[data-wrap="**"]' },
    italic: { cmd: "italic", tags: ["I", "EM"], selector: '.toolbar button[data-wrap="*"]' },
    underline: { cmd: "underline", tags: ["U"], selector: '.toolbar button[data-wrap="__"]' },
    strike: { cmd: "strikeThrough", tags: ["S", "STRIKE", "DEL"], selector: '.toolbar button[data-action="strike"]' }
  };

  function looksLikeHtml(str) {
    return /<\/?(p|div|br|b|strong|i|em|u|s|strike|del|h1|h2|blockquote|ul|ol|li|img|a|hr)\b/i.test(str || "");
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

  function getActiveNode() {
    const sel = window.getSelection();
    let node = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).startContainer : null;
    if (!node && savedRange) node = savedRange.startContainer;
    if (!node || !re.contains(node)) return null;
    return node.nodeType === 3 ? node.parentElement : node;
  }

  function findAncestorTag(node, tagList) {
    let cur = node && node.nodeType === 3 ? node.parentElement : node;
    while (cur && cur !== re) {
      if (cur.tagName && tagList.includes(cur.tagName.toUpperCase())) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function isFormatActive(key) {
    const spec = FORMAT_SPECS[key];
    if (!spec) return false;
    const node = getActiveNode();
    if (node && findAncestorTag(node, spec.tags)) {
      return true;
    }
    try {
      return Boolean(document.queryCommandState(spec.cmd));
    } catch (_) {
      return false;
    }
  }

  function updateActiveStates() {
    if (!toolbar) return;
    Object.keys(FORMAT_SPECS).forEach((key) => {
      const spec = FORMAT_SPECS[key];
      const btn = toolbar.querySelector(spec.selector);
      if (!btn) return;
      btn.classList.toggle("is-active", isFormatActive(key));
    });
  }

  function cleanupEmptyFormatTags() {
    re.querySelectorAll("b, strong, i, em, u, s, strike, del").forEach((el) => {
      if (!el.textContent && !el.querySelector("img, br")) {
        el.remove();
      }
    });
  }

  // Memecah tag format tertentu tepat di posisi kursor kosong agar bisa dimatikan satu per satu tanpa nyangkut
  function splitOutOfTagAtCaret(range, targetTagEl) {
    if (!targetTagEl || !targetTagEl.parentNode) return false;

    const afterRange = document.createRange();
    afterRange.setStart(range.startContainer, range.startOffset);
    afterRange.setEndAfter(targetTagEl);
    const trailingFragment = afterRange.extractContents();

    const marker = document.createTextNode("\u200B");
    const parent = targetTagEl.parentNode;
    const nextSibling = targetTagEl.nextSibling;

    parent.insertBefore(marker, nextSibling);
    if (trailingFragment.textContent || trailingFragment.querySelector("*")) {
      parent.insertBefore(trailingFragment, marker.nextSibling);
    }

    if (!targetTagEl.textContent && !targetTagEl.querySelector("img, br")) {
      targetTagEl.remove();
    }

    const newRange = document.createRange();
    newRange.setStart(marker, 1);
    newRange.collapse(true);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(newRange);
      savedRange = newRange.cloneRange();
    }
    return true;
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
    const cleanHtml = re.innerHTML.replace(/\u200B/g, "");
    const currentHtml = cleanHtml.trim() === "<br>" ? "" : cleanHtml;
    ta.value = currentHtml;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof renderStats === "function") renderStats();
    if (typeof persist === "function") persist();
    syncingFromRe = false;
    saveSelection();
    updateActiveStates();
  }

  function toggleInlineFormat(key) {
    const spec = FORMAT_SPECS[key];
    if (!spec) return;
    const pos = captureScroll();

    if (!restoreSelection()) {
      re.focus({ preventScroll: true });
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const activeEl = findAncestorTag(range.startContainer, spec.tags);

    if (range.collapsed && activeEl) {
      // Kursor kosong di dalam tag format -> pecah & keluar dari tag tersebut
      splitOutOfTagAtCaret(range, activeEl);
    } else {
      try {
        document.execCommand(spec.cmd, false, null);
      } catch (_) {}
      cleanupEmptyFormatTags();
    }

    syncTextareaFromRich();
    restoreScroll(pos);
  }

  function runBlockCommand(cmd, value = null) {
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

  function getClosestBlockquote() {
    const node = getActiveNode();
    return node && node.closest ? node.closest("blockquote") : null;
  }

  re.addEventListener("input", () => {
    // Hapus karakter zero-width setelah user mengetik karakter nyata
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const node = sel.getRangeAt(0).startContainer;
      if (node && node.nodeType === 3 && node.nodeValue && node.nodeValue.includes("\u200B") && node.nodeValue.length > 1) {
        const offset = sel.getRangeAt(0).startOffset;
        const removedBefore = (node.nodeValue.slice(0, offset).match(/\u200B/g) || []).length;
        node.nodeValue = node.nodeValue.replace(/\u200B/g, "");
        const r = document.createRange();
        const nextOffset = Math.max(0, Math.min(node.nodeValue.length, offset - removedBefore));
        r.setStart(node, nextOffset);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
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
    syncTextareaFromRich();
    restoreScroll(pos);
  };

  window.editorRedo = function () {
    const pos = captureScroll();
    restoreSelection();
    try {
      document.execCommand("redo");
    } catch (_) {}
    syncTextareaFromRich();
    restoreScroll(pos);
  };

  window.insertBlockQuote = function () {
    const pos = captureScroll();
    restoreSelection();
    const bq = getClosestBlockquote();
    if (bq) {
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
      runBlockCommand("formatBlock", "blockquote");
    }
    restoreScroll(pos);
  };

  window.insertStrikethrough = function () {
    toggleInlineFormat("strike");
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
        else if (act === "strike") toggleInlineFormat("strike");
        else if (act === "link") window.insertLink();
        else if (act === "image" && typeof triggerEditorImagePicker === "function") triggerEditorImagePicker();
        restoreScroll(pos);
        return;
      }

      if (wrap === "**") toggleInlineFormat("bold");
      else if (wrap === "*") toggleInlineFormat("italic");
      else if (wrap === "__") toggleInlineFormat("underline");
      else if (prefix === "# ") runBlockCommand("formatBlock", "h1");
      else if (prefix === "## ") runBlockCommand("formatBlock", "h2");
      else if (prefix === "- ") runBlockCommand("insertUnorderedList");

      restoreScroll(pos);
    }, true);
  }

  syncRichFromTextarea();
})();

setInterval(() => {
  const re = document.getElementById("richEditor");
  const isVisible = Boolean(re && re.offsetParent !== null);
  document.body.classList.toggle("editor-active", isVisible);
}, 200);

(function setupIndependentBiuAndSticky() {
  const re = document.getElementById("richEditor");
  const ta = document.getElementById("editor");
  const toolbar = document.querySelector(".toolbar");
  if (!re || !toolbar) return;


(function setupIndependentBiuV2() {
  const re = document.getElementById("richEditor");
  const ta = document.getElementById("editor");
  const toolbar = document.querySelector(".toolbar");
  if (!re || !toolbar) return;

  const biuState = {
    bold: false,
    italic: false,
    underline: false
  };

  const bBtn = toolbar.querySelector('button[data-wrap="**"]');
  const iBtn = toolbar.querySelector('button[data-wrap="*"]');
  const uBtn = toolbar.querySelector('button[data-wrap="__"]');

  function syncButtons() {
    if (bBtn) bBtn.classList.toggle("is-active", Boolean(biuState.bold));
    if (iBtn) iBtn.classList.toggle("is-active", Boolean(biuState.italic));
    if (uBtn) uBtn.classList.toggle("is-active", Boolean(biuState.underline));
  }

  function persistEditorSilent() {
    if (!ta) return;
    const htmlVal = re.innerHTML.trim() === "<br>" ? "" : re.innerHTML;
    const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
    if (desc && desc.set) {
      desc.set.call(ta, htmlVal);
    } else {
      ta.value = htmlVal;
    }
    if (typeof renderStats === "function") renderStats();
    if (typeof persist === "function") persist();
  }

  function applyStateToCollapsedCaret() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!range.collapsed || !re.contains(range.startContainer)) return;

    const map = [
      { active: biuState.bold, cmd: "bold" },
      { active: biuState.italic, cmd: "italic" },
      { active: biuState.underline, cmd: "underline" }
    ];

    map.forEach(({ active, cmd }) => {
      try {
        const now = Boolean(document.queryCommandState(cmd));
        if (now !== Boolean(active)) {
          document.execCommand(cmd, false, null);
        }
      } catch (_) {}
    });
  }

  function unwrapTagInsideRange(range, tagNames) {
    const container = range.commonAncestorContainer.nodeType === 3
      ? range.commonAncestorContainer.parentElement
      : range.commonAncestorContainer;
    if (!container || !re.contains(container)) return;

    const targets = Array.from(re.querySelectorAll(tagNames.join(","))).filter((el) => {
      try {
        return range.intersectsNode(el);
      } catch (_) {
        return false;
      }
    });

    targets.forEach((el) => {
      const parent = el.parentNode;
      if (!parent) return;
      while (el.firstChild) {
        parent.insertBefore(el.firstChild, el);
      }
      parent.removeChild(el);
    });
  }

  function wrapRangeWithTag(range, tagName) {
    if (range.collapsed) return;
    const wrapper = document.createElement(tagName);
    try {
      range.surroundContents(wrapper);
    } catch (_) {
      const frag = range.extractContents();
      wrapper.appendChild(frag);
      range.insertNode(wrapper);
    }
    const nextRange = document.createRange();
    nextRange.selectNodeContents(wrapper);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
  }

  function toggleBiu(key) {
    biuState[key] = !biuState[key];
    syncButtons();

    const winX = window.scrollX;
    const winY = window.scrollY;
    const reTop = re.scrollTop;

    if (document.activeElement !== re) {
      re.focus({ preventScroll: true });
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && re.contains(sel.getRangeAt(0).startContainer)) {
      const range = sel.getRangeAt(0);
      if (!range.collapsed) {
        const tagMap = {
          bold: { tag: "b", all: ["b", "strong"] },
          italic: { tag: "i", all: ["i", "em"] },
          underline: { tag: "u", all: ["u"] }
        };
        const spec = tagMap[key];
        if (spec) {
          unwrapTagInsideRange(range, spec.all);
          if (biuState[key]) {
            const freshRange = window.getSelection().getRangeAt(0);
            wrapRangeWithTag(freshRange, spec.tag);
          }
        }
      } else {
        applyStateToCollapsedCaret();
      }
    }

    persistEditorSilent();
    syncButtons();

    requestAnimationFrame(() => {
      re.scrollTop = reTop;
      window.scrollTo(winX, winY);
    });
  }

  [
    { btn: bBtn, key: "bold" },
    { btn: iBtn, key: "italic" },
    { btn: uBtn, key: "underline" }
  ].forEach(({ btn, key }) => {
    if (!btn) return;
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
    }, true);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggleBiu(key);
    }, true);
  });

  re.addEventListener("beforeinput", () => {
    applyStateToCollapsedCaret();
  }, true);

  re.addEventListener("input", () => {
    persistEditorSilent();
    syncButtons();
  });

  // Tombol toolbar lain tidak mematikan B/I/U
  toolbar.addEventListener("click", () => {
    setTimeout(syncButtons, 0);
  }, false);

  setInterval(() => {
    const isVisible = Boolean(re && re.offsetParent !== null);
    document.body.classList.toggle("editor-active", isVisible);
    if (isVisible) syncButtons();
  }, 200);

  syncButtons();
})();
