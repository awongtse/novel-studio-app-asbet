/* ==========================================================================
   templates.js — template novel siap pakai. Tiap template menyiapkan struktur bab
   dan adegan, titik plot yang saling terhubung (dan tertaut ke bab), serta catatan
   dunia awal. Isi memakai bahasa antarmuka saat novel dibuat (P = Indonesia/Inggris).
   Menambah template: tambahkan objek di TEMPLATES.
   ========================================================================== */


/* ch = indeks bab tempat titik plot ditulis; type = jenis titik (lihat PLOT_TYPES). */
const TEMPLATES = [
  {
    key: "blank",
    icon: "write",
    name: P("Novel kosong", "Blank novel"),
    desc: P(
      "Mulai dari satu bab kosong dan bangun strukturmu sendiri.",
      "Start from one empty chapter and build your own structure.",
    ),
    chapters: [{ t: P("Bab 1", "Chapter 1") }],
    nodes: [],
    world: [],
  },
  {
    key: "threeact",
    icon: "plot",
    name: P("Tiga Babak", "Three Acts"),
    desc: P(
      "Struktur klasik: pengenalan, konflik, resolusi. Cocok untuk hampir semua genre.",
      "The classic structure: setup, confrontation, resolution. Fits almost any genre.",
    ),
    chapters: [
      {
        t: P("Babak I — Pengenalan", "Act I — Setup"),
        scenes: [P("Dunia biasa", "Ordinary world"), P("Pemicu", "Inciting incident")],
      },
      {
        t: P("Babak IIA — Konflik naik", "Act IIA — Rising conflict"),
        scenes: [P("Rintangan pertama", "First obstacles"), P("Titik tengah", "Midpoint")],
      },
      {
        t: P("Babak IIB — Segalanya memburuk", "Act IIB — Everything worsens"),
        scenes: [P("Kehilangan", "Losses"), P("Titik terendah", "Lowest point")],
      },
      {
        t: P("Babak III — Resolusi", "Act III — Resolution"),
        scenes: [P("Klimaks", "Climax"), P("Penutup", "Ending")],
      },
    ],
    nodes: [
      {
        t: P("Pembuka", "Opening"),
        type: "awal",
        ch: 0,
        note: P("Kenalkan tokoh utama dan dunianya.", "Introduce the protagonist and their world."),
      },
      {
        t: P("Pemicu", "Inciting incident"),
        type: "konflik",
        ch: 0,
        note: P("Peristiwa yang mengubah hidup tokoh.", "The event that upends the protagonist's life."),
      },
      {
        t: P("Titik balik 1", "Plot point 1"),
        type: "twist",
        ch: 0,
        note: P("Tokoh memutuskan masuk ke dalam konflik.", "The protagonist commits to the conflict."),
      },
      {
        t: P("Rintangan", "Obstacles"),
        type: "konflik",
        ch: 1,
        note: P("Tantangan makin berat, taruhan makin tinggi.", "Challenges grow and the stakes rise."),
      },
      {
        t: P("Titik tengah", "Midpoint"),
        type: "twist",
        ch: 1,
        note: P("Kemenangan semu atau pengungkapan besar.", "A false victory or a major revelation."),
      },
      {
        t: P("Titik terendah", "Lowest point"),
        type: "konflik",
        ch: 2,
        note: P("Semua tampak hilang.", "All seems lost."),
      },
      {
        t: P("Titik balik 2", "Plot point 2"),
        type: "twist",
        ch: 2,
        note: P("Pencerahan yang memicu serangan terakhir.", "The insight that triggers the final push."),
      },
      {
        t: P("Klimaks", "Climax"),
        type: "klimaks",
        ch: 3,
        note: P("Konfrontasi utama.", "The main confrontation."),
      },
      {
        t: P("Resolusi", "Resolution"),
        type: "resolusi",
        ch: 3,
        note: P("Dunia baru setelah perubahan.", "The new world after the change."),
      },
    ],
    world: [
      {
        type: "character",
        role: "main",
        name: P("Tokoh utama", "Protagonist"),
        meta: "",
        summary: P(
          "Apa yang diinginkan, ditakuti, dan perlu dipelajari tokoh ini?",
          "What does this character want, fear, and need to learn?",
        ),
      },
      { type: "character", role: "antag", name: P("Antagonis", "Antagonist"), meta: "" },
      {
        type: "place",
        name: P("Latar utama", "Main setting"),
        meta: P("Tempat cerita berlangsung", "Where the story happens"),
      },
    ],
  },
  {
    key: "hero",
    icon: "branch",
    name: P("Perjalanan Pahlawan", "Hero's Journey"),
    desc: P(
      "Dua belas tahap ala Campbell/Vogler: keberangkatan, inisiasi, kepulangan.",
      "Twelve stages after Campbell/Vogler: departure, initiation, return.",
    ),
    chapters: [
      {
        t: P("Keberangkatan", "Departure"),
        scenes: [
          P("Dunia biasa", "Ordinary world"),
          P("Panggilan petualangan", "Call to adventure"),
          P("Penolakan", "Refusal of the call"),
          P("Bertemu mentor", "Meeting the mentor"),
          P("Melewati ambang", "Crossing the threshold"),
        ],
      },
      {
        t: P("Inisiasi", "Initiation"),
        scenes: [
          P("Ujian, sekutu, musuh", "Tests, allies, enemies"),
          P("Gua terdalam", "Inmost cave"),
          P("Cobaan berat", "The ordeal"),
          P("Hadiah", "Reward"),
        ],
      },
      {
        t: P("Kepulangan", "Return"),
        scenes: [
          P("Jalan pulang", "The road back"),
          P("Kebangkitan", "Resurrection"),
          P("Kembali dengan elixir", "Return with the elixir"),
        ],
      },
    ],
    nodes: [
      ["Dunia Biasa", "Ordinary World", "awal", 0],
      ["Panggilan Petualangan", "Call to Adventure", "konflik", 0],
      ["Penolakan", "Refusal of the Call", "sub", 0],
      ["Bertemu Mentor", "Meeting the Mentor", "sub", 0],
      ["Melewati Ambang", "Crossing the Threshold", "twist", 0],
      ["Ujian, Sekutu, Musuh", "Tests, Allies, Enemies", "konflik", 1],
      ["Mendekati Gua Terdalam", "Approach to the Inmost Cave", "konflik", 1],
      ["Cobaan Berat", "The Ordeal", "klimaks", 1],
      ["Hadiah", "Reward", "twist", 1],
      ["Jalan Pulang", "The Road Back", "konflik", 2],
      ["Kebangkitan", "Resurrection", "klimaks", 2],
      ["Kembali dengan Elixir", "Return with the Elixir", "resolusi", 2],
    ].map(([a, b, type, ch]) => ({ t: P(a, b), type, ch })),
    world: [
      { type: "character", role: "main", name: P("Pahlawan", "Hero"), meta: "" },
      { type: "character", role: "mentor", name: P("Mentor", "Mentor"), meta: "" },
      { type: "character", role: "antag", name: P("Bayangan", "Shadow"), meta: "" },
    ],
  },
  {
    key: "kisho",
    icon: "history",
    name: P("Kishōtenketsu", "Kishōtenketsu"),
    desc: P(
      "Empat bagian asal Asia Timur: cerita yang digerakkan perubahan sudut pandang, bukan konflik.",
      "Four-part East Asian structure: driven by a shift in perspective rather than conflict.",
    ),
    chapters: [
      { t: P("Ki — Pengenalan", "Ki — Introduction") },
      { t: P("Shō — Perkembangan", "Shō — Development") },
      { t: P("Ten — Perubahan", "Ten — Twist") },
      { t: P("Ketsu — Penyatuan", "Ketsu — Reconciliation") },
    ],
    nodes: [
      {
        t: "Ki",
        type: "awal",
        ch: 0,
        note: P(
          "Kenalkan tokoh dan latar tanpa konflik besar.",
          "Introduce characters and setting without major conflict.",
        ),
      },
      {
        t: "Shō",
        type: "sub",
        ch: 1,
        note: P("Kembangkan situasi dan hubungan antartokoh.", "Develop the situation and relationships."),
      },
      {
        t: "Ten",
        type: "twist",
        ch: 2,
        note: P(
          "Unsur tak terduga yang mengubah cara pandang.",
          "An unexpected element that reframes everything.",
        ),
      },
      {
        t: "Ketsu",
        type: "resolusi",
        ch: 3,
        note: P("Satukan semuanya dalam makna baru.", "Bring everything together in a new meaning."),
      },
    ],
    world: [{ type: "character", role: "main", name: P("Tokoh utama", "Main character"), meta: "" }],
  },
  {
    key: "mystery",
    icon: "search",
    name: P("Misteri / Detektif", "Mystery / Detective"),
    desc: P(
      "Kejahatan, penyelidikan, petunjuk palsu, dan pengungkapan.",
      "A crime, an investigation, red herrings, and the reveal.",
    ),
    chapters: [
      { t: P("Kejahatan", "The Crime") },
      { t: P("Penyelidikan", "The Investigation") },
      { t: P("Petunjuk Palsu", "Red Herrings") },
      { t: P("Pengungkapan", "The Reveal") },
      { t: P("Penutup", "Aftermath") },
    ],
    nodes: [
      ["Kejahatan ditemukan", "The crime is discovered", "awal", 0],
      ["Tersangka diperkenalkan", "Suspects introduced", "sub", 1],
      ["Petunjuk pertama", "First clue", "konflik", 1],
      ["Petunjuk palsu", "Red herring", "sub", 2],
      ["Bukti baru mengubah segalanya", "New evidence changes everything", "twist", 2],
      ["Pelaku terungkap", "The culprit revealed", "klimaks", 3],
      ["Konfrontasi", "Confrontation", "konflik", 3],
      ["Penutup", "Aftermath", "resolusi", 4],
    ].map(([a, b, type, ch]) => ({ t: P(a, b), type, ch })),
    world: [
      {
        type: "character",
        role: "main",
        name: P("Detektif", "Detective"),
        meta: P("Penyelidik", "Investigator"),
      },
      { type: "character", role: "minor", name: P("Korban", "Victim"), meta: "" },
      {
        type: "character",
        role: "support",
        name: P("Tersangka A", "Suspect A"),
        meta: P("Motif: …", "Motive: …"),
      },
      {
        type: "character",
        role: "support",
        name: P("Tersangka B", "Suspect B"),
        meta: P("Motif: …", "Motive: …"),
      },
      { type: "place", name: P("Tempat kejadian", "Crime scene"), meta: "" },
      {
        type: "event",
        name: P("Malam kejadian", "The night of the crime"),
        meta: P("Waktu kejadian", "Time of the crime"),
        summary: P("Susun kronologi: siapa di mana, kapan.", "Reconstruct who was where, and when."),
      },
    ],
  },
  {
    key: "romance",
    icon: "world",
    name: P("Kisah Cinta", "Romance"),
    desc: P(
      "Alur romansa: pertemuan, kedekatan, retak, dan bersatu kembali.",
      "A romance arc: meeting, closeness, the rift, and reunion.",
    ),
    chapters: [
      { t: P("Bertemu", "Meet") },
      { t: P("Mendekat", "Getting Close") },
      { t: P("Retak", "The Rift") },
      { t: P("Bersama Kembali", "Together Again") },
    ],
    nodes: [
      ["Pertemuan pertama", "Meet-cute", "awal", 0],
      ["Alasan mereka tak bisa bersama", "Why they can't be together", "konflik", 0],
      ["Mulai mendekat", "Growing closer", "sub", 1],
      ["Titik tengah: pengakuan", "Midpoint: the confession", "twist", 1],
      ["Konflik besar", "The black moment", "konflik", 2],
      ["Titik terendah", "Dark night of the soul", "konflik", 2],
      ["Gestur besar", "Grand gesture", "klimaks", 3],
      ["Bahagia bersama", "Happily together", "resolusi", 3],
    ].map(([a, b, type, ch]) => ({ t: P(a, b), type, ch })),
    world: [
      { type: "character", role: "main", name: P("Tokoh utama", "Lead"), meta: "" },
      { type: "character", role: "love", name: P("Pasangan", "Love interest"), meta: "" },
      { type: "place", name: P("Tempat bertemu", "Where they meet"), meta: "" },
    ],
  },
  {
    key: "fantasy",
    icon: "impact",
    name: P("Fantasi / Dunia Baru", "Fantasy / New World"),
    desc: P(
      "Berfokus pada penyusunan dunia: tokoh, tempat, dan sejarah.",
      "Worldbuilding first: characters, places, and history.",
    ),
    chapters: [
      { t: P("Prolog", "Prologue") },
      { t: P("Bab 1", "Chapter 1") },
      { t: P("Bab 2", "Chapter 2") },
    ],
    nodes: [
      { t: P("Dunia diperkenalkan", "The world introduced"), type: "awal", ch: 0 },
      { t: P("Ancaman muncul", "A threat emerges"), type: "konflik", ch: 1 },
      { t: P("Perjalanan dimulai", "The journey begins"), type: "twist", ch: 2 },
    ],
    world: [
      { type: "character", role: "main", name: P("Pahlawan", "Hero"), meta: "" },
      { type: "character", role: "antag", name: P("Penguasa kegelapan", "Dark lord"), meta: "" },
      { type: "place", name: P("Desa asal", "Home village"), meta: "" },
      { type: "place", name: P("Ibu kota", "The capital"), meta: "" },
      { type: "place", name: P("Hutan terlarang", "The forbidden forest"), meta: "" },
      {
        type: "event",
        name: P("Penciptaan dunia", "Creation of the world"),
        meta: P("Zaman kuno", "Ancient times"),
      },
      {
        type: "event",
        name: P("Perang besar", "The great war"),
        meta: P("Ratusan tahun lalu", "Centuries ago"),
      },
    ],
  },
  {
    key: "stories",
    icon: "restore",
    name: P("Kumpulan Cerpen", "Short Story Collection"),
    desc: P(
      "Satu bab untuk tiap cerita pendek dalam kumpulanmu.",
      "One chapter for each short story in your collection.",
    ),
    chapters: [1, 2, 3, 4, 5].map((n) => ({ t: P(`Cerita ${n}`, `Story ${n}`) })),
    nodes: [],
    world: [],
  },
];

/* Menyusun keadaan novel baru dari template: bab/adegan, plot (titik dirangkai berurutan), dan dunia. */
function buildFromTemplate(name, tpl) {
  const st = seed(name, false);
  const docs = [];
  const ids = [];
  tpl.chapters.forEach((c) => {
    const d = { id: uid(), title: c.t, type: "chapter", parent: null, content: "" };
    docs.push(d);
    ids.push(d.id);
    (c.scenes || []).forEach((s) =>
      docs.push({ id: uid(), title: s, type: "scene", parent: d.id, content: "" }),
    );
  });
  st.docs = docs;
  st.activeDoc = docs[0].id;
  delete st.draft;
  const nodes = (tpl.nodes || []).map((n, i) => ({
    id: uid(),
    title: n.t,
    type: n.type,
    note: n.note || "",
    versionId: "",
    docId: ids[n.ch] || "",
    x: 40 + (i % 4) * 230,
    y: 40 + Math.floor(i / 4) * 110,
  }));
  st.plot = { nodes, edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })) };
  st.world = {
    entries: (tpl.world || []).map((w) => ({
      id: uid(),
      type: w.type,
      name: w.name,
      meta: w.meta || "",
      aliases: [],
      summary: w.summary || "",
      notes: "",
      docIds: [],
      ...(w.type === "character"
        ? { role: w.role || "", answers: {}, traits: [], props: [], avatar: null }
        : {}),
    })),
  };
  return st;
}
