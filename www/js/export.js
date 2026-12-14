/* ==========================================================================
   Ekspor naskah — bisa dari draf saat ini atau dari versi mana pun.
   - DOCX : dibuat langsung di browser (tanpa library), judul bab = Heading 1,
            adegan = Heading 2, sehingga Navigation Pane Word langsung berfungsi.
   - PDF  : lewat dialog cetak browser ("Simpan sebagai PDF").
   - MD   : naskah gabungan dengan penanda # dan ##.
   ========================================================================== */

/* Nama penulis: milik novel (diisi saat membuat novel), cadangannya nama pena akun. */
const authorName = () => (state.author || AUTH.current?.display || "").trim();
const xmlEsc = (s) =>
  String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
const slugify = (s) =>
  (s || "novel")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "novel";
const paragraphsOf = (text) =>
  (text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* --- ZIP minimal (tanpa kompresi) untuk membungkus file .docx -------------- */
function zipStore(files, mime) {
  const enc = new TextEncoder();
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (data) => {
    let c = 0xffffffff;
    for (const b of data) c = table[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];

  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.text);
    const crc = crc32(data);
    const size = data.length;
    const local = new Uint8Array([
      0x50,
      0x4b,
      3,
      4,
      ...u16(20),
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x21),
      ...u32(crc),
      ...u32(size),
      ...u32(size),
      ...u16(name.length),
      ...u16(0),
    ]);
    parts.push(local, name, data);
    central.push(
      new Uint8Array([
        0x50,
        0x4b,
        1,
        2,
        ...u16(20),
        ...u16(20),
        ...u16(0x0800),
        ...u16(0),
        ...u16(0),
        ...u16(0x21),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(name.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
      ]),
      name,
    );
    offset += local.length + name.length + size;
  }
  const cdSize = central.reduce((n, x) => n + x.length, 0);
  const end = new Uint8Array([
    0x50,
    0x4b,
    5,
    6,
    0,
    0,
    0,
    0,
    ...u16(files.length),
    ...u16(files.length),
    ...u32(cdSize),
    ...u32(offset),
    0,
    0,
  ]);
  return new Blob([...parts, ...central, end], { type: mime });
}

/* --- DOCX ------------------------------------------------------------------ */
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const DOCX_STYLES = `${XML_HEAD}<w:styles ${W_NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:lang w:val=UI_LOCALE/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="BodyText"><w:name w:val="Body Text"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="720"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="3600" w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="BodyText"/><w:qFormat/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:spacing w:before="2400" w:after="480"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="BodyText"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="480" w:after="240"/><w:jc w:val="center"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
</w:styles>`;

function docxBlob(docs, opts) {
  const para = (style, text) =>
    `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;
  const body = (text) =>
    paragraphsOf(text)
      .map((p) => {
        const runs = p
          .split("\n")
          .map((l) => `<w:r><w:t xml:space="preserve">${xmlEsc(l)}</w:t></w:r>`)
          .join("<w:r><w:br/></w:r>");
        return `<w:p><w:pPr><w:pStyle w:val="BodyText"/></w:pPr>${runs}</w:p>`;
      })
      .join("");

  let xml = "";
  if (opts.title) xml += para("Title", state.project) + para("Subtitle", authorName());
  outline(docs).forEach((d) => {
    xml += para(d.type === "chapter" ? "Heading1" : "Heading2", d.title) + body(d.content);
  });

  const documentXml = `${XML_HEAD}<w:document ${W_NS}><w:body>${xml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return zipStore(
    [
      {
        name: "[Content_Types].xml",
        text: `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
      },
      {
        name: "_rels/.rels",
        text: `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
      },
      {
        name: "word/_rels/document.xml.rels",
        text: `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
      },
      { name: "word/document.xml", text: documentXml },
      { name: "word/styles.xml", text: DOCX_STYLES },
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
}

/* --- EPUB 3 (dengan toc.ncx untuk pembaca lama) -------------------------------
   Satu berkas XHTML per bab; adegan menjadi sub-bagian di dalam bab. */
function epubBlob(docs, opts) {
  const id = "urn:uuid:" + uid();
  const title = state.project;
  const author = authorName() || "Penulis";
  const page = (t, body) =>
    `${XML_HEAD}<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="id" xml:lang="id"><head><meta charset="utf-8"/><title>${xmlEsc(t)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;
  const paras = (t) =>
    paragraphsOf(t)
      .map((p) => `<p>${p.split("\n").map(xmlEsc).join("<br/>")}</p>`)
      .join("");

  const chapters = [];
  for (const d of outline(docs)) {
    if (d.type === "chapter" || !chapters.length) chapters.push({ doc: d, scenes: [] });
    else chapters.at(-1).scenes.push(d);
  }
  const files = chapters.map((c, i) => {
    const body =
      `<h1 id="c${i}">${xmlEsc(c.doc.title)}</h1>${paras(c.doc.content)}` +
      c.scenes.map((s, j) => `<h2 id="c${i}s${j}">${xmlEsc(s.title)}</h2>${paras(s.content)}`).join("");
    return { id: "ch" + i, href: `ch${i}.xhtml`, text: page(c.doc.title, body), chapter: c, i };
  });
  if (opts.title)
    files.unshift({
      id: "title",
      href: "title.xhtml",
      text: page(
        title,
        `<section class="cover"><h1 class="booktitle">${xmlEsc(title)}</h1><p class="author">${xmlEsc(author)}</p></section>`,
      ),
    });

  const chapterFiles = files.filter((f) => f.chapter);
  const navItems = chapterFiles
    .map(
      (f) =>
        `<li><a href="${f.href}#c${f.i}">${xmlEsc(f.chapter.doc.title)}</a>` +
        (f.chapter.scenes.length
          ? `<ol>${f.chapter.scenes.map((s, j) => `<li><a href="${f.href}#c${f.i}s${j}">${xmlEsc(s.title)}</a></li>`).join("")}</ol>`
          : "") +
        `</li>`,
    )
    .join("");
  const nav = page(
    t("Daftar Isi"),
    `<nav epub:type="toc" id="toc"><h1>${xmlEsc(t("Daftar Isi"))}</h1><ol>${navItems}</ol></nav>`,
  );

  let order = 0;
  const point = (label, src, kids = "") =>
    `<navPoint id="n${++order}" playOrder="${order}"><navLabel><text>${xmlEsc(label)}</text></navLabel><content src="${src}"/>${kids}</navPoint>`;
  const ncx = `${XML_HEAD}<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/><meta name="dtb:depth" content="2"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${xmlEsc(title)}</text></docTitle><navMap>${chapterFiles
    .map((f) => {
      const head = point(f.chapter.doc.title, `${f.href}#c${f.i}`);
      return head.replace(
        "</navPoint>",
        f.chapter.scenes.map((s, j) => point(s.title, `${f.href}#c${f.i}s${j}`)).join("") + "</navPoint>",
      );
    })
    .join("")}</navMap></ncx>`;

  const css = `body{font-family:serif;line-height:1.6}h1{text-align:center;margin:2em 0 1em}h2{text-align:center;margin:1.6em 0 .8em;font-size:1.2em}p{margin:0;text-indent:1.4em;text-align:justify}.cover{text-align:center;margin-top:30%}.booktitle{font-size:2em}.author{text-indent:0;text-align:center;font-style:italic}`;
  const stamp = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const opf = `${XML_HEAD}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${id}</dc:identifier><dc:title>${xmlEsc(title)}</dc:title><dc:creator>${xmlEsc(author)}</dc:creator><dc:language>id</dc:language><meta property="dcterms:modified">${stamp}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${files
    .map((f) => `<item id="${f.id}" href="${f.href}" media-type="application/xhtml+xml"/>`)
    .join(
      "",
    )}</manifest><spine toc="ncx">${files.map((f) => `<itemref idref="${f.id}"/>`).join("")}</spine></package>`;

  return zipStore(
    [
      { name: "mimetype", text: "application/epub+zip" }, // harus berkas pertama dan tidak dikompres
      {
        name: "META-INF/container.xml",
        text: `${XML_HEAD}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
      },
      { name: "OEBPS/content.opf", text: opf },
      { name: "OEBPS/nav.xhtml", text: nav },
      { name: "OEBPS/toc.ncx", text: ncx },
      { name: "OEBPS/style.css", text: css },
      ...files.map((f) => ({ name: "OEBPS/" + f.href, text: f.text })),
    ],
    "application/epub+zip",
  );
}

/* --- PDF (HTML siap cetak) --------------------------------------------------- */
function buildPrintHtml(docs, opts, fileTitle) {
  const css = `@page{size:A4;margin:25mm}body{font:12pt/1.6 "Times New Roman",serif;color:#000}
h1{page-break-before:always;text-align:center;font-size:20pt;margin:60mm 0 12mm}
h2{text-align:center;font-size:15pt;margin:14mm 0 6mm;page-break-after:avoid}
p{margin:0;text-indent:12mm;text-align:justify}
.cover{text-align:center;padding-top:70mm}.cover .t{font-size:30pt;font-weight:700;margin-bottom:8mm}.cover p{text-indent:0;text-align:center;font-style:italic;font-size:15pt}`;
  const paras = (t) =>
    paragraphsOf(t)
      .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
      .join("");
  const cover = opts.title
    ? `<div class="cover"><div class="t">${esc(state.project)}</div><p>${esc(authorName())}</p></div>`
    : "";
  const bodyHtml = outline(docs)
    .map(
      (d) =>
        `<${d.type === "chapter" ? "h1" : "h2"}>${esc(d.title)}</${d.type === "chapter" ? "h1" : "h2"}>${paras(d.content)}`,
    )
    .join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(fileTitle)}</title><style>${css}</style></head><body>${cover}${bodyHtml}</body></html>`;
}

function printHtml(html) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  frame.contentDocument.open();
  frame.contentDocument.write(html);
  frame.contentDocument.close();
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 3000);
  }, 300);
}

/* --- Dialog ekspor ------------------------------------------------------------ */
function exportSource() {
  const v = state.versions.find((x) => x.id === $("exSource").value);
  if (v) return { docs: v.docs || legacyDocs(v), label: "v" + v.version };
  syncEditor();
  return { docs: state.docs, label: "draf" };
}

function runExport() {
  const { docs, label } = exportSource();
  const opts = { title: $("exTitle").checked };
  const base = `${slugify(state.project)}-${label}`;
  const format = $("exFormat").value;
  if (format === "docx") downloadBlob(docxBlob(docs, opts), base + ".docx");
  else if (format === "epub") downloadBlob(epubBlob(docs, opts), base + ".epub");
  else if (format === "md") {
    const head = opts.title ? `<!-- ${state.project} — ${authorName()} -->\n\n` : "";
    downloadBlob(new Blob([head + compile(docs) + "\n"], { type: "text/markdown" }), base + ".md");
  } else printHtml(buildPrintHtml(docs, opts, base));
  $("exportModal").classList.add("hidden");
}

$("exportDocBtn").onclick = () => {
  $("exSource").innerHTML =
    `<option value="">Draf saat ini</option>` +
    [...state.versions]
      .reverse()
      .map((v) => `<option value="${v.id}">v${esc(v.version)} — ${esc(v.title)} (${esc(v.branch)})</option>`)
      .join("");
  $("exportModal").classList.remove("hidden");
};
$("exCancel").onclick = () => $("exportModal").classList.add("hidden");
$("exGo").onclick = runExport;
