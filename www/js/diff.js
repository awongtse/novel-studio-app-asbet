/* ==========================================================================
   diff.js — fungsi murni (tanpa DOM, tanpa state): diff per kata, statistik
   perubahan, dan merge tiga arah (base / ours / theirs) untuk naskah & plot.
   ========================================================================== */

const words = (s) => (s.trim().match(/\S+/g) || []).length;
const tokenize = (s) => s.match(/\s+|\S+/g) || []; // kata dan spasi sebagai token terpisah
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* --- Diff urutan (LCS) ------------------------------------------------------
   Hasil: [{ t: "eq" | "del" | "ins", items: [...] }]. Awalan/akhiran yang sama
   dibuang dulu. Bila tabel LCS terlalu besar, bagian tengah dianggap diganti
   seluruhnya (hasil kasar tapi aman). */
function diffSeq(a, b, maxCells = 12e6) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const A = a.slice(s, a.length - e);
  const B = b.slice(s, b.length - e);

  const out = [];
  const push = (t, items) => {
    if (!items.length) return;
    const last = out[out.length - 1];
    if (last && last.t === t) last.items.push(...items);
    else out.push({ t, items: [...items] });
  };

  push("eq", a.slice(0, s));
  const n = A.length;
  const m = B.length;
  if (!n || !m || (n + 1) * (m + 1) > maxCells) {
    push("del", A);
    push("ins", B);
  } else {
    const w = m + 1;
    const L = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        L[i * w + j] =
          A[i] === B[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        push("eq", [A[i]]);
        i++;
        j++;
      } else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) push("del", [A[i++]]);
      else push("ins", [B[j++]]);
    }
    push("del", A.slice(i));
    push("ins", B.slice(j));
  }
  push("eq", a.slice(a.length - e));
  return out;
}

/* --- Diff teks: baris dulu, lalu kata di dalam blok yang berubah --------------
   Hasil: { a, b, added, deleted }. `a` dan `b` adalah daftar bagian untuk
   sisi lama/baru: { t: "eq", s } atau { t: "blk", tokens: [{ t: "eq" | "chg", s }] }.
   `added`/`deleted` = jumlah kata yang benar-benar ditambah/dihapus. */
function diffText(oldText, newText) {
  const res = { a: [], b: [], added: 0, deleted: 0 };
  const segs = diffSeq(oldText.split("\n"), newText.split("\n"));
  let i = 0;
  while (i < segs.length) {
    if (segs[i].t === "eq") {
      const s = segs[i++].items.join("\n");
      res.a.push({ t: "eq", s });
      res.b.push({ t: "eq", s });
      continue;
    }
    const del = [];
    const ins = [];
    while (i < segs.length && segs[i].t !== "eq") (segs[i].t === "del" ? del : ins).push(...segs[i++].items);
    const ta = del.join("\n");
    const tb = ins.join("\n");
    const tokA = [];
    const tokB = [];
    for (const sg of diffSeq(tokenize(ta), tokenize(tb), 4e6)) {
      const s = sg.items.join("");
      if (sg.t === "eq") {
        tokA.push({ t: "eq", s });
        tokB.push({ t: "eq", s });
      } else if (sg.t === "del") {
        tokA.push({ t: "chg", s });
        res.deleted += words(s);
      } else {
        tokB.push({ t: "chg", s });
        res.added += words(s);
      }
    }
    if (del.length) res.a.push({ t: "blk", tokens: tokA });
    if (ins.length) res.b.push({ t: "blk", tokens: tokB });
  }
  return res;
}

function diffStats(oldText, newText) {
  if (oldText === newText) return { added: 0, deleted: 0 };
  const { added, deleted } = diffText(oldText, newText);
  return { added, deleted };
}

/* --- Merge tiga arah untuk teks (per baris) ----------------------------------- */
function hunksOf(base, other) {
  const hunks = [];
  let pos = 0;
  let cur = null;
  for (const sg of diffSeq(base, other)) {
    if (sg.t === "eq") {
      cur = null;
      pos += sg.items.length;
      continue;
    }
    if (!cur) hunks.push((cur = { s: pos, e: pos, lines: [] }));
    if (sg.t === "del") {
      cur.e += sg.items.length;
      pos += sg.items.length;
    } else cur.lines.push(...sg.items);
  }
  return hunks;
}

function merge3Lines(base, ours, theirs) {
  const all = [
    ...hunksOf(base, ours).map((h) => ({ ...h, side: 1 })),
    ...hunksOf(base, theirs).map((h) => ({ ...h, side: 2 })),
  ].sort((x, y) => x.s - y.s || x.e - y.e);
  const apply = (hs, from, to) => {
    const r = [];
    let p = from;
    for (const h of hs) {
      r.push(...base.slice(p, h.s), ...h.lines);
      p = h.e;
    }
    r.push(...base.slice(p, to));
    return r;
  };

  const parts = [];
  let pos = 0;
  let conflicts = 0;
  let i = 0;
  while (i < all.length) {
    const cluster = [all[i++]];
    const cs = cluster[0].s;
    let ce = cluster[0].e;
    while (i < all.length) {
      const h = all[i];
      const overlap =
        h.s < ce || (h.s === ce && (h.s === h.e || cluster.some((x) => x.s === x.e && x.e === ce)));
      if (!overlap) break;
      cluster.push(h);
      ce = Math.max(ce, h.e);
      i++;
    }
    parts.push({ ok: base.slice(pos, cs) });
    const h1 = cluster.filter((h) => h.side === 1);
    const h2 = cluster.filter((h) => h.side === 2);
    if (!h2.length) parts.push({ ok: apply(h1, cs, ce) });
    else if (!h1.length) parts.push({ ok: apply(h2, cs, ce) });
    else {
      const o = apply(h1, cs, ce);
      const t = apply(h2, cs, ce);
      if (o.length === t.length && o.every((x, k) => x === t[k])) parts.push({ ok: o });
      else {
        parts.push({ conflict: { ours: o, theirs: t } });
        conflicts++;
      }
    }
    pos = ce;
  }
  parts.push({ ok: base.slice(pos) });
  return { parts, conflicts };
}

/* Gabungkan teks; bagian yang bentrok diberi penanda gaya Git. */
function merge3Text(base, ours, theirs, oursName = "ours", theirsName = "theirs") {
  const r = merge3Lines(base.split("\n"), ours.split("\n"), theirs.split("\n"));
  const lines = [];
  for (const p of r.parts) {
    if (p.ok) lines.push(...p.ok);
    else
      lines.push(
        `<<<<<<< ${oursName}`,
        ...p.conflict.ours,
        "=======",
        ...p.conflict.theirs,
        `>>>>>>> ${theirsName}`,
      );
  }
  return { text: lines.join("\n"), conflicts: r.conflicts };
}

const hasConflictMarkers = (text) => /^<<<<<<< .*$/m.test(text) && /^>>>>>>> .*$/m.test(text);

/* --- Merge dokumen (bab/adegan) per id ----------------------------------------
   Aturan: sama di kedua sisi -> ambil; hanya satu sisi berubah -> ambil sisi itu;
   keduanya berubah -> gabung isi per baris, bentrok bila ada bagian yang tumpang
   tindih. Hasil: { docs, conflicts } dengan docs berisi { __conflict: id } sebagai
   penanda tempat; selesaikan dengan resolveDocs(). */
function mergeDocs(base, ours, theirs, names) {
  const idx = (arr) => new Map(arr.map((d) => [d.id, d]));
  const B = idx(base);
  const O = idx(ours);
  const T = idx(theirs);
  const same = (x, y) =>
    (!x && !y) ||
    (x &&
      y &&
      x.title === y.title &&
      x.type === y.type &&
      (x.parent || null) === (y.parent || null) &&
      (x.content || "") === (y.content || ""));
  const pick = (b, o, t) =>
    o === t ? { v: o } : o === b ? { v: t } : t === b ? { v: o } : { v: o, bad: true };

  const order = [...ours.map((d) => d.id), ...theirs.filter((d) => !O.has(d.id)).map((d) => d.id)];
  const docs = [];
  const conflicts = [];
  for (const id of order) {
    const b = B.get(id);
    const o = O.get(id);
    const t = T.get(id);
    if (same(o, t)) o && docs.push(clone(o));
    else if (same(o, b)) t && docs.push(clone(t));
    else if (same(t, b)) o && docs.push(clone(o));
    else {
      let merged = null;
      let kind = "hapus-ubah";
      if (o && t) {
        const bb = b || { title: o.title, type: o.type, parent: o.parent, content: "" };
        const text = merge3Text(bb.content || "", o.content || "", t.content || "", names.ours, names.theirs);
        const title = pick(bb.title, o.title, t.title);
        const type = pick(bb.type, o.type, t.type);
        const parent = pick(bb.parent || null, o.parent || null, t.parent || null);
        const bad = text.conflicts + [title, type, parent].filter((x) => x.bad).length;
        merged = { id, title: title.v, type: type.v, parent: parent.v, content: text.text };
        kind = b ? "ubah-ubah" : "tambah-tambah";
        if (!bad) {
          docs.push(merged);
          continue;
        }
      }
      conflicts.push({ id, title: (o || t).title, kind, ours: o || null, theirs: t || null, merged });
      docs.push({ __conflict: id });
    }
  }
  return { docs, conflicts };
}

/* choices: { [docId]: "ours" | "theirs" | "markers" } */
function resolveDocs(result, choices) {
  const byId = new Map(result.conflicts.map((c) => [c.id, c]));
  return result.docs
    .map((d) => {
      if (!d.__conflict) return d;
      const c = byId.get(d.__conflict);
      const ch = choices[c.id] || (c.merged ? "markers" : "ours");
      const doc = ch === "theirs" ? c.theirs : ch === "markers" && c.merged ? c.merged : c.ours;
      return doc ? clone(doc) : null; // null = dokumen dihapus
    })
    .filter(Boolean);
}

/* --- Merge daftar objek ber-id (titik plot, catatan dunia) -----------------------
   Sama di kedua sisi -> ambil; hanya satu sisi berubah -> ambil sisi itu;
   keduanya berubah berbeda -> bentrok, pakai versi ours. */
function mergeById(base, ours, theirs) {
  const B = new Map(base.map((x) => [x.id, x]));
  const O = new Map(ours.map((x) => [x.id, x]));
  const T = new Map(theirs.map((x) => [x.id, x]));
  const items = [];
  let conflicts = 0;
  for (const id of [...ours.map((x) => x.id), ...theirs.filter((x) => !O.has(x.id)).map((x) => x.id)]) {
    const b = B.get(id);
    const o = O.get(id);
    const t = T.get(id);
    if (sameJson(o, t)) o && items.push(clone(o));
    else if (sameJson(o, b)) t && items.push(clone(t));
    else if (sameJson(t, b)) o && items.push(clone(o));
    else {
      conflicts++;
      o && items.push(clone(o));
    }
  }
  return { items, conflicts };
}

/* --- Merge plot: titik per id, panah sebagai himpunan ----------------------------- */
function mergePlots(base, ours, theirs) {
  const b = base || { nodes: [], edges: [] };
  const o = ours || { nodes: [], edges: [] };
  const t = theirs || { nodes: [], edges: [] };
  const { items: nodes, conflicts } = mergeById(b.nodes, o.nodes, t.nodes);
  const key = (e) => e.from + ">" + e.to;
  const bs = new Set(b.edges.map(key));
  const os = new Set(o.edges.map(key));
  const ts = new Set(t.edges.map(key));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = [];
  for (const e of [...o.edges, ...t.edges]) {
    const k = key(e);
    if (edges.some((x) => key(x) === k)) continue;
    if (bs.has(k) && (!os.has(k) || !ts.has(k))) continue; // dihapus oleh salah satu sisi
    if (ids.has(e.from) && ids.has(e.to)) edges.push({ ...e });
  }
  return { plot: { nodes, edges }, conflicts };
}

function mergeWorld(base, ours, theirs) {
  const { items, conflicts } = mergeById(base?.entries || [], ours?.entries || [], theirs?.entries || []);
  return { world: { entries: items }, conflicts };
}

/* --- Leluhur bersama dua commit (menelusuri parentId dan mergeParent) ---------- */
function ancestorDistances(versions, id) {
  const byId = new Map(versions.map((v) => [v.id, v]));
  const dist = new Map();
  const queue = [[id, 0]];
  while (queue.length) {
    const [x, d] = queue.shift();
    if (!x || dist.has(x)) continue;
    dist.set(x, d);
    const v = byId.get(x);
    if (v) queue.push([v.parentId, d + 1], [v.mergeParent, d + 1]);
  }
  return dist;
}

function commonAncestor(versions, idA, idB) {
  const A = ancestorDistances(versions, idA);
  const B = ancestorDistances(versions, idB);
  let best = null;
  let bestDist = Infinity;
  for (const [id, d] of B) if (A.has(id) && d + A.get(id) < bestDist) [best, bestDist] = [id, d + A.get(id)];
  return best;
}
