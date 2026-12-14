/* ==========================================================================
   characters.js — profil karakter di Dunia cerita. Mengacu pada pola profil karakter
   ala Dabble Writer: peran/judul karakter, foto, sifat (traits), pertanyaan
   pengembangan karakter yang dikelompokkan, wawancara karakter, dan properti khusus.
   Data per catatan karakter:
     role (kunci peran), answers { idPertanyaan: teks }, traits [teks], props [{k,v}], avatar (dataURL|null)
   Isi (peran, pertanyaan, sifat) memakai bahasa antarmuka lewat P().
   ========================================================================== */

const CHAR_ROLES = [
  { key: "main", label: P("Karakter utama", "Main character"), tone: "good" },
  { key: "deuter", label: P("Karakter utama kedua", "Second lead"), tone: "good" },
  { key: "support", label: P("Karakter pendukung", "Supporting character"), tone: "" },
  { key: "antag", label: P("Antagonis utama", "Main antagonist"), tone: "bad" },
  { key: "antag2", label: P("Antagonis pendukung", "Secondary antagonist"), tone: "bad" },
  { key: "mentor", label: P("Mentor / pembimbing", "Mentor / guide"), tone: "" },
  { key: "ally", label: P("Sekutu / sahabat", "Ally / sidekick"), tone: "" },
  { key: "love", label: P("Kepentingan romantis", "Love interest"), tone: "warn" },
  { key: "foil", label: P("Foil (pembanding)", "Foil"), tone: "" },
  { key: "rival", label: P("Rival", "Rival"), tone: "warn" },
  { key: "narrator", label: P("Narator", "Narrator"), tone: "" },
  { key: "minor", label: P("Karakter figuran", "Minor character"), tone: "" },
];
const roleOf = (e) => CHAR_ROLES.find((r) => r.key === e.role);

/* Pertanyaan pengembangan karakter, dikelompokkan. h = contoh isian (placeholder). */
const CHAR_SECTIONS = [
  {
    id: "basic",
    title: P("Identitas dasar", "Basic identity"),
    qs: [
      {
        id: "age",
        q: P(
          "Berapa usianya, dan kapan atau di mana ia lahir?",
          "How old is the character, and when or where were they born?",
        ),
        h: P("mis. 27 tahun, lahir di Surabaya", "e.g. 27, born in Surabaya"),
      },
      {
        id: "origin",
        q: P(
          "Dari mana asalnya (suku, kota, kebangsaan)?",
          "Where do they come from (ethnicity, city, nationality)?",
        ),
      },
      {
        id: "job",
        q: P("Apa pekerjaan atau peran sosialnya?", "What is their job or social role?"),
        h: P("mis. nelayan, guru, detektif swasta", "e.g. fisherman, teacher, private detective"),
      },
      { id: "home", q: P("Di mana dan bagaimana ia tinggal?", "Where and how do they live?") },
    ],
  },
  {
    id: "body",
    title: P("Fisik", "Physical appearance"),
    qs: [
      {
        id: "build",
        q: P("Seperti apa postur dan tinggi tubuhnya?", "What are their build and height?"),
        h: P("mis. tinggi, kurus, bahu sedikit bungkuk", "e.g. tall, lean, slightly hunched"),
      },
      {
        id: "face",
        q: P("Bagaimana wajah, rambut, dan matanya?", "What do their face, hair, and eyes look like?"),
      },
      {
        id: "marks",
        q: P(
          "Apa ciri khas yang mudah diingat (bekas luka, tato, gaya rambut)?",
          "What memorable marks do they have (scars, tattoos, hairstyle)?",
        ),
      },
      { id: "dress", q: P("Bagaimana cara berpakaiannya?", "How do they dress?") },
      {
        id: "move",
        q: P("Bagaimana gestur, cara berjalan, dan suaranya?", "How do they move, walk, and sound?"),
      },
      {
        id: "health",
        q: P(
          "Adakah kondisi kesehatan atau keterbatasan fisik?",
          "Any health conditions or physical limits?",
        ),
      },
    ],
  },
  {
    id: "mind",
    title: P("Sifat & kepribadian", "Personality"),
    qs: [
      { id: "strengths", q: P("Sebutkan tiga sifat terkuatnya.", "Name their three strongest traits.") },
      {
        id: "flaws",
        q: P("Apa kelemahan atau sifat buruk terbesarnya?", "What is their greatest weakness or flaw?"),
      },
      { id: "fear", q: P("Apa yang paling ia takuti?", "What do they fear most?") },
      {
        id: "habits",
        q: P(
          "Apa kebiasaan, hobi, atau keanehan kecilnya?",
          "What are their habits, hobbies, or small quirks?",
        ),
      },
      {
        id: "stress",
        q: P("Bagaimana ia bereaksi saat tertekan atau marah?", "How do they react under stress or anger?"),
      },
      {
        id: "speech",
        q: P(
          "Bagaimana cara bicaranya (kata atau kalimat khas, logat)?",
          "How do they speak (catchphrases, accent)?",
        ),
        h: P("mis. sering memotong kalimat dengan “ya kan?”", "e.g. often cuts in with “right?”"),
      },
      {
        id: "values",
        q: P(
          "Prinsip apa yang ia pegang, dan apa yang tak akan pernah ia lakukan?",
          "What principles do they hold, and what would they never do?",
        ),
      },
    ],
  },
  {
    id: "past",
    title: P("Latar belakang", "Background"),
    qs: [
      { id: "childhood", q: P("Seperti apa masa kecilnya?", "What was their childhood like?") },
      {
        id: "event",
        q: P("Peristiwa apa yang paling membentuk dirinya?", "What event shaped them the most?"),
      },
      {
        id: "edu",
        q: P("Apa pendidikan atau keahlian yang ia punya?", "What education or skills do they have?"),
      },
      {
        id: "secret",
        q: P("Rahasia apa yang ia sembunyikan, dan dari siapa?", "What secret do they hide, and from whom?"),
      },
    ],
  },
  {
    id: "social",
    title: P("Hubungan sosial", "Social relationships"),
    qs: [
      {
        id: "family",
        q: P(
          "Siapa keluarganya, dan bagaimana hubungannya?",
          "Who is their family, and how do they get along?",
        ),
      },
      {
        id: "friends",
        q: P(
          "Siapa sahabat atau orang yang paling ia percaya?",
          "Who are their closest friends or most trusted people?",
        ),
      },
      {
        id: "foes",
        q: P(
          "Siapa musuh, rival, atau orang yang ia hindari?",
          "Who are their enemies, rivals, or people they avoid?",
        ),
      },
      { id: "love", q: P("Bagaimana kehidupan asmaranya?", "What is their romantic life like?") },
      {
        id: "status",
        q: P(
          "Bagaimana lingkungan memandang dirinya (status, reputasi)?",
          "How does society see them (status, reputation)?",
        ),
      },
      {
        id: "group",
        q: P("Kelompok atau komunitas apa yang ia ikuti?", "Which groups or communities do they belong to?"),
      },
    ],
  },
  {
    id: "goal",
    title: P("Tujuan & konflik", "Goals & conflict"),
    qs: [
      {
        id: "want",
        q: P("Apa yang ia inginkan (tujuan yang disadari)?", "What do they want (their conscious goal)?"),
      },
      {
        id: "need",
        q: P(
          "Apa yang sebenarnya ia butuhkan (yang belum ia sadari)?",
          "What do they actually need (what they do not yet realize)?",
        ),
        h: P(
          "berbeda dari yang diinginkan; sering terkait luka masa lalu",
          "different from what they want; often tied to a past wound",
        ),
      },
      {
        id: "why",
        q: P(
          "Apa motivasi terdalam di balik tujuannya?",
          "What is the deepest motivation behind their goal?",
        ),
      },
      {
        id: "obstacle",
        q: P("Apa rintangan terbesar yang menghalanginya?", "What is the biggest obstacle in their way?"),
      },
      { id: "stakes", q: P("Apa yang dipertaruhkan bila ia gagal?", "What is at stake if they fail?") },
      {
        id: "arc",
        q: P(
          "Bagaimana ia berubah dari awal hingga akhir cerita?",
          "How do they change from the start to the end of the story?",
        ),
      },
    ],
  },
  {
    id: "story",
    title: P("Peran dalam cerita", "Role in the story"),
    qs: [
      {
        id: "first",
        q: P("Kapan dan bagaimana ia pertama kali muncul?", "When and how do they first appear?"),
      },
      {
        id: "function",
        q: P(
          "Apa fungsinya bagi alur dan tokoh lain?",
          "What is their function for the plot and other characters?",
        ),
      },
      { id: "fate", q: P("Bagaimana nasib akhirnya?", "What is their final fate?") },
    ],
  },
];

/* Wawancara karakter: pertanyaan ringan untuk menemukan suara tokoh. */
const CHAR_INTERVIEW = {
  id: "interview",
  title: P("Wawancara karakter", "Character interview"),
  qs: [
    { id: "i_food", q: P("Apa makanan atau minuman favoritnya?", "What is their favorite food or drink?") },
    {
      id: "i_free",
      q: P(
        "Bagaimana ia menghabiskan satu hari bebas tanpa kewajiban?",
        "How would they spend a free day with no obligations?",
      ),
    },
    { id: "i_proud", q: P("Apa momen yang paling ia banggakan?", "What moment are they proudest of?") },
    { id: "i_regret", q: P("Apa penyesalan terbesarnya?", "What is their biggest regret?") },
    {
      id: "i_carry",
      q: P("Apa benda yang selalu ia bawa, dan mengapa?", "What item do they always carry, and why?"),
    },
    {
      id: "i_laugh",
      q: P("Apa yang bisa membuatnya tertawa terbahak?", "What makes them burst out laughing?"),
    },
    {
      id: "i_motto",
      q: P("Apa semboyan atau kalimat yang ia pegang?", "What motto or phrase do they live by?"),
    },
    {
      id: "i_say",
      q: P(
        "Jika bertemu tokoh utama (atau lawannya) malam ini, apa yang akan ia katakan?",
        "If they met the lead (or their opponent) tonight, what would they say?",
      ),
    },
  ],
};

/* Pertanyaan khusus peran. */
const ROLE_QS = {
  main: [
    {
      id: "r_lie",
      q: P(
        "Kebohongan apa yang ia yakini tentang dirinya atau dunia?",
        "What lie do they believe about themselves or the world?",
      ),
    },
    {
      id: "r_ghost",
      q: P("Luka masa lalu apa yang masih menghantuinya?", "What past wound still haunts them?"),
    },
  ],
  antag: [
    {
      id: "r_right",
      q: P("Mengapa ia merasa tindakannya benar?", "Why does the character feel their actions are right?"),
    },
    {
      id: "r_threat",
      q: P("Apa yang membuatnya berbahaya bagi tokoh utama?", "What makes them dangerous to the lead?"),
    },
    { id: "r_weak", q: P("Apa titik lemahnya?", "What is their weak point?") },
  ],
  mentor: [
    { id: "r_teach", q: P("Apa yang ia ajarkan kepada tokoh utama?", "What do they teach the lead?") },
    {
      id: "r_mflaw",
      q: P(
        "Apa kelemahan atau rahasia yang membuat bimbingannya tidak sempurna?",
        "What flaw or secret makes their guidance imperfect?",
      ),
    },
  ],
  ally: [
    { id: "r_loyal", q: P("Mengapa ia setia pada tokoh utama?", "Why are they loyal to the lead?") },
    {
      id: "r_cost",
      q: P("Apa yang ia korbankan demi persahabatan itu?", "What do they sacrifice for that friendship?"),
    },
  ],
  love: [
    {
      id: "r_spark",
      q: P("Apa yang membuat mereka saling tertarik?", "What draws the two of them together?"),
    },
    {
      id: "r_barrier",
      q: P("Apa yang membuat hubungan ini sulit?", "What makes this relationship difficult?"),
    },
  ],
  foil: [
    {
      id: "r_contrast",
      q: P(
        "Dalam hal apa ia berlawanan dengan tokoh utama?",
        "In what ways are they the opposite of the lead?",
      ),
    },
  ],
  rival: [{ id: "r_duel", q: P("Apa yang mereka perebutkan?", "What are they competing over?") }],
  narrator: [
    {
      id: "r_pov",
      q: P(
        "Seberapa bisa dipercaya sudut pandangnya, dan mengapa?",
        "How reliable is their point of view, and why?",
      ),
    },
  ],
  support: [
    {
      id: "r_help",
      q: P("Bagaimana ia membantu atau menyulitkan tokoh utama?", "How do they help or hinder the lead?"),
    },
  ],
};
ROLE_QS.deuter = ROLE_QS.main;
ROLE_QS.antag2 = ROLE_QS.antag;

const TRAIT_SUGGEST = [
  ["pemberani", "brave"],
  ["penakut", "fearful"],
  ["cerdas", "clever"],
  ["ceroboh", "careless"],
  ["setia", "loyal"],
  ["pendendam", "vengeful"],
  ["humoris", "humorous"],
  ["pendiam", "reserved"],
  ["ambisius", "ambitious"],
  ["idealis", "idealistic"],
  ["pragmatis", "pragmatic"],
  ["keras kepala", "stubborn"],
  ["pengasih", "caring"],
  ["licik", "cunning"],
  ["jujur", "honest"],
  ["tertutup", "guarded"],
  ["impulsif", "impulsive"],
  ["tenang", "calm"],
  ["perfeksionis", "perfectionist"],
  ["pemalu", "shy"],
  ["karismatik", "charismatic"],
  ["sinis", "cynical"],
  ["optimis", "optimistic"],
  ["pesimis", "pessimistic"],
].map(([a, b]) => P(a, b));

const CHAR_UI = { traits: [], props: [], open: new Set(["basic"]) };

/* Himpunan pertanyaan untuk satu karakter: kelompok umum + wawancara + (bila ada) pertanyaan khusus peran. */
function charSections(e) {
  const roleQs = ROLE_QS[e.role] || [];
  return [
    ...CHAR_SECTIONS,
    ...(roleQs.length ? [{ id: "role", title: P("Khusus peran", "Role-specific"), qs: roleQs }] : []),
    CHAR_INTERVIEW,
  ];
}

function charProgress(e) {
  const all = charSections(e).flatMap((s) => s.qs);
  const done = all.filter((q) => (e.answers?.[q.id] || "").trim()).length;
  return { done, total: all.length };
}

function charAvatar(e, size = 40) {
  const colors = Object.values(AVATAR_COLORS);
  const inner = e.avatar ? `<img src="${esc(e.avatar)}" alt="" />` : esc(initialsOf(e.name || "?"));
  return `<span class="avatar" style="--sz:${size}px;background:${colors[hashOf(e.name || "") % colors.length]}">${inner}</span>`;
}

/* --- Formulir karakter ------------------------------------------------------------------------ */
function renderCharForm(e) {
  CHAR_UI.traits = [...(e.traits || [])];
  CHAR_UI.props = (e.props || []).map((p) => ({ ...p }));
  const p = charProgress(e);
  const sections = charSections(e)
    .map((s) => {
      const done = s.qs.filter((q) => (e.answers?.[q.id] || "").trim()).length;
      return (
        `<details class="cq" data-sec="${s.id}"${CHAR_UI.open.has(s.id) ? " open" : ""}><summary><b>${esc(s.title)}</b><small data-count="${s.id}">${done}/${s.qs.length}</small></summary><div class="cq-body">` +
        s.qs
          .map(
            (q) =>
              `<div class="field"><label for="cq_${q.id}">${esc(q.q)}</label><textarea id="cq_${q.id}" data-q="${q.id}" rows="2" placeholder="${esc(q.h || "")}">${esc(e.answers?.[q.id] || "")}</textarea></div>`,
          )
          .join("") +
        `</div></details>`
      );
    })
    .join("");
  $("wCharOnly").innerHTML =
    `<div class="row char-top"><div class="char-photo"><div id="wAvatar">${charAvatar(e, 72)}</div><div class="row"><button type="button" id="wPhotoBtn">${P("Unggah foto", "Upload photo")}</button><button type="button" id="wPhotoDel">${P("Hapus foto", "Remove photo")}</button><input type="file" id="wPhotoInput" accept="image/*" hidden /></div></div>` +
    `<div class="field grow"><label for="wRole">${P("Peran dalam cerita", "Role in the story")}</label><select id="wRole"><option value="">${P("— pilih peran —", "— choose a role —")}</option>${CHAR_ROLES.map((r) => `<option value="${r.key}"${e.role === r.key ? " selected" : ""}>${esc(r.label)}</option>`).join("")}</select></div></div>` +
    `<div class="field"><label>${P("Sifat utama", "Key traits")}</label><div id="wTraits" class="traits"></div></div>` +
    `<div class="cq-meter"><label for="cqMeter">${P("Kelengkapan profil", "Profile completeness")}</label><progress id="cqMeter" max="${p.total}" value="${p.done}"></progress><small id="cqMeterText">${p.done}/${p.total} ${P("terjawab", "answered")}</small></div>` +
    `<div class="cq-wrap">${sections}</div>` +
    `<div class="field"><label>${P("Properti khusus", "Custom properties")}</label><div id="wProps"></div><button type="button" id="wPropAdd">${P("+ Properti", "+ Property")}</button></div>`;
  renderTraits();
  renderProps();
  bindCharForm(e);
}

function renderTraits() {
  const typing = $("wTraitInput")?.value || "";
  const sug = TRAIT_SUGGEST.filter((t) => !CHAR_UI.traits.includes(t)).slice(0, 12);
  $("wTraits").innerHTML =
    `<div class="chips">${CHAR_UI.traits.map((t, i) => `<span class="chip trait">${esc(t)}<button type="button" data-rmtrait="${i}" aria-label="${P("Hapus sifat", "Remove trait")}">×</button></span>`).join("")}</div>` +
    `<input id="wTraitInput" placeholder="${P("Tambah sifat lalu tekan Enter", "Add a trait and press Enter")}" maxlength="30" value="${esc(typing)}" />` +
    `<div class="chips sug-row">${sug.map((t) => `<button type="button" class="chip sug" data-sug="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div>`;
}

function renderProps() {
  $("wProps").innerHTML = CHAR_UI.props
    .map(
      (p, i) =>
        `<div class="prop"><input data-pk="${i}" value="${esc(p.k)}" placeholder="${P("Nama properti", "Property name")}" /><input data-pv="${i}" value="${esc(p.v)}" placeholder="${P("Isi", "Value")}" /><button type="button" data-rmprop="${i}" aria-label="${P("Hapus properti", "Remove property")}">×</button></div>`,
    )
    .join("");
}

/* Salin isian properti dari layar ke CHAR_UI sebelum daftar digambar ulang (agar ketikan belum tersimpan tidak hilang). */
function syncProps() {
  const keys = [...document.querySelectorAll("#wProps [data-pk]")].map((i) => i.value);
  const vals = [...document.querySelectorAll("#wProps [data-pv]")].map((i) => i.value);
  CHAR_UI.props = keys.map((k, i) => ({ k, v: vals[i] || "" }));
}

function bindCharForm(e) {
  const box = $("wCharOnly");
  box
    .querySelectorAll("details.cq")
    .forEach(
      (d) =>
        (d.ontoggle = () => (d.open ? CHAR_UI.open.add(d.dataset.sec) : CHAR_UI.open.delete(d.dataset.sec))),
    );
  $("wRole").onchange = async () => {
    readWorldForm(e);
    e.role = $("wRole").value;
    await persist();
    renderWorld(); // pertanyaan khusus peran berganti
  };
  $("wPhotoBtn").onclick = () => $("wPhotoInput").click();
  $("wPhotoInput").onchange = async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height);
      const cv = document.createElement("canvas");
      cv.width = cv.height = 160;
      cv.getContext("2d").drawImage(
        bmp,
        (bmp.width - side) / 2,
        (bmp.height - side) / 2,
        side,
        side,
        0,
        0,
        160,
        160,
      );
      e.avatar = cv.toDataURL("image/jpeg", 0.82);
      await persist();
      $("wAvatar").innerHTML = charAvatar(e, 72);
      renderWorldList();
    } catch (err) {
      toast("Gambar tidak bisa dibaca. Coba file JPG atau PNG lain.", "error");
    }
  };
  $("wPhotoDel").onclick = async () => {
    e.avatar = null;
    await persist();
    $("wAvatar").innerHTML = charAvatar(e, 72);
    renderWorldList();
  };
  // sifat
  const addTrait = (t) => {
    t = t.trim();
    if (t && !CHAR_UI.traits.includes(t)) CHAR_UI.traits.push(t);
    renderTraits();
    worldAutoSave();
  };
  $("wTraits").onclick = (ev) => {
    const rm = ev.target.closest("[data-rmtrait]");
    const sug = ev.target.closest("[data-sug]");
    if (rm) {
      CHAR_UI.traits.splice(+rm.dataset.rmtrait, 1);
      renderTraits();
      worldAutoSave();
    } else if (sug) addTrait(sug.dataset.sug);
  };
  $("wTraits").onkeydown = (ev) => {
    if (ev.key === "Enter" && ev.target.id === "wTraitInput") {
      ev.preventDefault();
      addTrait(ev.target.value);
      $("wTraitInput").focus();
    }
  };
  // properti
  $("wPropAdd").onclick = () => {
    syncProps();
    CHAR_UI.props.push({ k: "", v: "" });
    renderProps();
    $("wProps")
      .querySelector(`[data-pk="${CHAR_UI.props.length - 1}"]`)
      .focus();
  };
  $("wProps").onclick = (ev) => {
    const rm = ev.target.closest("[data-rmprop]");
    if (!rm) return;
    syncProps();
    CHAR_UI.props.splice(+rm.dataset.rmprop, 1);
    renderProps();
    worldAutoSave();
  };
}

/* Membaca isian karakter ke catatan. */
function readCharForm(e) {
  e.role = $("wRole")?.value ?? e.role ?? "";
  const answers = { ...(e.answers || {}) };
  document.querySelectorAll("#wCharOnly textarea[data-q]").forEach((t) => {
    if (t.value.trim()) answers[t.dataset.q] = t.value;
    else delete answers[t.dataset.q];
  });
  e.answers = answers;
  e.traits = [...CHAR_UI.traits];
  const keys = [...document.querySelectorAll("#wProps [data-pk]")].map((i) => i.value);
  const vals = [...document.querySelectorAll("#wProps [data-pv]")].map((i) => i.value);
  e.props = keys.map((k, i) => ({ k: k.trim(), v: vals[i] || "" })).filter((p) => p.k || p.v);
  CHAR_UI.props = e.props.map((p) => ({ ...p }));
}

/* Perbarui meteran dan hitungan per kelompok tanpa membangun ulang formulir (fokus tetap). */
function refreshCharMeter(e) {
  const p = charProgress(e);
  const m = $("cqMeter");
  if (!m) return;
  m.max = p.total;
  m.value = p.done;
  $("cqMeterText").textContent = `${p.done}/${p.total} ${P("terjawab", "answered")}`;
  charSections(e).forEach((s) => {
    const el = document.querySelector(`[data-count="${s.id}"]`);
    if (el) el.textContent = `${s.qs.filter((q) => (e.answers?.[q.id] || "").trim()).length}/${s.qs.length}`;
  });
}
