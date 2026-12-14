# Novel Studio MVP

## Struktur proyek (siap diedit di VS Code)
```
novel_studio_mvp/
├─ index.html      ← kerangka halaman
├─ css/styles.css  ← semua gaya; ubah warna di bagian TOKEN paling atas
├─ js/i18n-en.js   ← kamus Indonesia → Inggris (tambah bahasa lain dengan berkas serupa)
├─ js/i18n.js      ← mesin bahasa antarmuka
├─ js/db.js        ← penyimpanan IndexedDB
├─ js/diff.js      ← diff per kata, statistik, merge tiga arah (fungsi murni)
├─ js/ui.js        ← helper DOM, toast, dialog dalam halaman, semua render
├─ js/app.js       ← state novel + aksi: commit, restore, branch, merge, snapshot
├─ js/backup.js    ← backup & restore JSON
├─ js/editor.js    ← autosave, toolbar format, kunci naskah, mode fokus, tema
├─ js/auth.js      ← akun lokal (daftar/masuk/keluar)
├─ js/plot.js      ← peta alur plot (bagan titik & panah)
├─ js/main.js
└─ server/sync_server.py ← server sinkronisasi (Python, tanpa dependensi)      ← titik masuk, dimuat terakhir
```
Tips: pasang ekstensi **Live Server** di VS Code, klik kanan `index.html` → *Open with Live Server*.

## Menjalankan
1. Ekstrak ZIP.
2. Buka `index.html` dengan Chrome, Edge, atau Firefox modern.
3. Data disimpan di IndexedDB browser pada perangkat tersebut.

Jika browser membatasi penyimpanan untuk file lokal, jalankan server lokal:
- Python: `python -m http.server 8000`
- Buka `http://localhost:8000`

## Akun & Peta Plot
- Akun lokal: kata sandi di-hash (PBKDF2), tiap akun punya workspace sendiri. Akun pertama mewarisi data lama. Akun hanya ada di browser ini; belum ada server, sinkron antar-perangkat, atau pemulihan kata sandi.
- Peta Plot: tambah titik, sambungkan dengan panah, seret untuk memindah, susun otomatis, ekspor SVG, dan tautkan tiap titik ke versi (commit) di History.

- Pohon versi: grafik commit ala Git di tab History (jalur per branch, garis putus = hasil restore). Klik versi lalu "Pulihkan" atau "Bandingkan dengan sebelumnya".
- Setiap commit menyimpan snapshot plot. Restore memulihkan naskah sekaligus plotnya. Versi lama (sebelum fitur ini) belum punya snapshot plot.
- Compare menampilkan perubahan plot antar versi: titik baru, diubah, dihapus, dan panah.

- Banyak novel: pilih atau buat novel di sidebar. Tiap novel punya naskah, versi, branch, tag, dan plot sendiri. Backup JSON mengunduh novel yang sedang dibuka.

- Struktur naskah: panel di sidebar berisi bab dan adegan. Tambah, urutkan (↑/↓), hapus, dan ganti judul lewat kolom judul di editor. Satu commit menyimpan seluruh naskah, jadi restore, branch, dan compare bekerja untuk semua bab sekaligus. Naskah lama otomatis menjadi satu bab.

- Pindah adegan ke bab lain (dropdown di panel Struktur), atau ubah adegan jadi bab dan sebaliknya.
- Compare menampilkan ringkasan per bab: baru, diubah, dihapus, dan selisih kata.
- Titik plot bisa ditautkan ke bab/adegan; dari sidebar terlihat titik plot milik bab yang sedang dibuka.
- Ekspor naskah (tombol "Ekspor naskah" di sidebar) dari draf saat ini atau versi mana pun: Word (.docx, bab = Heading 1), PDF (lewat dialog cetak, pilih "Simpan sebagai PDF"), atau Markdown.

- Versi aktif = head branch yang sedang dibuka; label dan status approval ikut berpindah bersama branch.
- Compare memakai diff per kata. Statistik "kata ditambahkan/dihapus" menghitung kata yang benar-benar berubah (versi lama dihitung ulang otomatis).
- Merge tiga arah ke branch aktif: gabung otomatis per bab dan per baris; bila bentrok, dialog menawarkan pakai satu sisi atau sisipkan penanda konflik (<<<<<<<) untuk dirapikan manual. Merge commit tampil di pohon versi.
- Notifikasi dan konfirmasi tampil di dalam halaman (tidak memakai alert/confirm/prompt browser).

- Dunia cerita: catatan karakter, lokasi, dan peristiwa (lini masa berurutan). Tiap catatan bisa ditautkan ke bab/adegan, termasuk otomatis dari sebutan nama. Ikut tersimpan di setiap commit, dipulihkan oleh restore, dan digabung saat merge.
- Cari & ganti: seluruh naskah atau satu bagian; opsi huruf besar/kecil, kata utuh, regex (dengan $1), dan "ikuti huruf besar". Ganti satu per satu atau semua; commit pengaman dibuat otomatis sebelum ganti massal. Kata yang muncul terlalu sering ditandai di daftar dan di pratinjau bersorot.
- Backup otomatis: Settings → "Pilih folder…" (Chrome/Edge). File tersimpan di NovelStudio/<judul-novel>/ setiap commit/restore/merge, berkala bila ada perubahan, dan saat tab ditutup, dengan rotasi jumlah file. Setelah browser dibuka lagi, klik "Izinkan backup" bila diminta.

- Ekspor EPUB 3 (dengan daftar isi per bab dan adegan) selain DOCX, PDF, dan Markdown.
- Pemulihan sebagian: di History pilih versi lalu "Pulihkan sebagian…" untuk mengembalikan hanya bab/adegan, titik plot, atau catatan dunia tertentu; di Compare tiap bab punya tombol "Pulihkan dari vX". Commit pengaman dibuat otomatis bila draf berbeda dari head.
- Analisis dampak: tab "Dampak" menelusuri hubungan bab, titik plot, dan catatan dunia (tautan, sebutan nama, alur panah) dari perubahan draf atau dari bagian yang kamu pilih.
- Review AI: tab "Review AI". Isi kunci API Anthropic milikmu (disimpan hanya di perangkat ini). Naskah yang dipilih (plus konteks plot & dunia bila dicentang) dikirim langsung dari browser; hasil disimpan per novel.
- Sinkronisasi cloud (server mandiri): jalankan server lalu isi URL dan token di Settings.

## Menjalankan server sinkronisasi
```
cd server
python3 sync_server.py --token RAHASIA-MINIMAL-8 --port 8787 --dir data
```
Isi di Novel Studio: Settings → Sinkronisasi cloud → URL `http://localhost:8787` dan token yang sama → "Sinkronkan novel ini". Di perangkat lain: isi URL/token yang sama → "Novel di server…" → pilih novel. Perubahan dari dua perangkat digabung dengan merge tiga arah; bentrok naskah muncul di dialog konflik. Untuk akses dari internet (VPS, Caddy, HTTPS otomatis, systemd), ikuti `server/PANDUAN_VPS.md`.

- Halaman sambutan: tampil sebelum login dengan salam sesuai waktu, latar aliran tinta yang mengikuti kursor, bagan versi dan demo diff yang beranimasi, serta jendela masuk/daftar. Mengikuti pengaturan "kurangi gerakan" di sistem.
- Halaman profil (terbuka setelah login/daftar; kemudian lewat chip nama di bilah atas): nama tampilan, nama pena (dipakai sebagai nama penulis di ekspor), bio, foto atau warna avatar, tema, huruf/ukuran/jarak baris editor, target kata harian dengan progres dan beruntun, daftar novel, ganti nama pengguna dan kata sandi, unduh semua novel, dan hapus akun.

- Bahasa antarmuka: Indonesia (bawaan) dan English, dipilih di halaman sambutan (tombol EN/ID) atau Profil → Preferensi. Teks diterjemahkan lewat kamus pada tampilan saja; naskahmu tidak berubah. Menambah bahasa: salin `js/i18n-en.js` menjadi `i18n-xx.js`, terjemahkan, lalu daftarkan di `js/i18n.js` (objek `dicts`).
- Palet warna: Earth (bawaan), Sepia, Olive, Biru langit, Oranye senja, Lilac wine, dan Hitam putih (foto lama). Masing-masing punya varian terang dan gelap (Profil → Preferensi → Palet warna). Sepia dan hitam-putih diberi butiran film tipis.

- Beranda (halaman setelah login): "Novel saya" berisi kartu novel (Lanjutkan/Buka, sematkan, hapus) dan kartu putus-putus "Buat novel baru"; bila belum ada novel tampil kartu keadaan kosong. Kartu buat novel membuka jendela berisi judul, nama penulis, dan pilihan template, dengan tombol Simpan (tetap di Beranda) atau Simpan & buka. Di bawahnya ada Template: Novel kosong, Tiga Babak, Perjalanan Pahlawan, Kishōtenketsu, Misteri/Detektif, Kisah Cinta, Fantasi/Dunia Baru, dan Kumpulan Cerpen (bab, adegan, titik plot tertaut, dan catatan dunia awal, sesuai bahasa antarmuka).
- Mode editor: sidebar hanya berisi menu (Editor di paling atas) dan catatan autosave. Struktur naskah (bab/adegan: tambah, urutkan, pindah, hapus, ekspor) mengembang di bawah menu Editor setelah Editor diklik; klik Editor lagi untuk melipatnya, dan struktur hanya tampil di tab Editor. Judul bab/adegan yang panjang dipotong dengan "…" agar struktur selalu muat di lebar sidebar (judul lengkap muncul sebagai tooltip). Target menulis hari ini hanya tampil di Beranda; ganti novel lewat Beranda (logo Novel Studio).
- Sidebar: kartu profil (hanya di Beranda dan Pengaturan Akun; di mode editor profil dibuka lewat chip nama di navbar atas), persentase target menulis hari ini (bergerak langsung saat menulis), dan daftar lima novel teratas (yang disematkan lebih dulu, lalu yang terakhir dibuka). Akun baru dimulai tanpa novel; nama penulis disimpan per novel dan dipakai di ekspor.
- Profil mini di sidebar (salam sesuai waktu, foto/inisial, nama) dengan menu pengaturan di bawahnya: Pengaturan profil, Preferensi menulis, Keamanan akun, dan Data. Halaman Pengaturan Akun juga punya tab yang sama.

- Tampilan bersih: di Beranda dan Pengaturan Akun sidebar hanya berisi profil; menu, struktur naskah, dan tombol backup/restore untuk menulis baru tampil setelah sebuah novel dibuka. Klik logo "Novel Studio" di pojok kiri atas untuk kembali ke Beranda (naskah disimpan dulu).

- Bilah atas: tombol Backup, Restore backup, Tema, dan Keluar hanya berupa ikon; penjelasannya muncul sebagai tooltip saat disorot atau difokus keyboard. Chip avatar membuka menu profil (Pengaturan profil, Preferensi menulis, Keamanan akun, Data). Di sebelah kanan logo ada breadcrumb posisi sekarang, mis. "Novel Studio / Judul novel / Editor"; klik nama novel untuk kembali ke editornya.

- Profil karakter (Dunia cerita → Karakter), mengacu pada pola profil karakter ala Dabble Writer: pilih peran (Karakter utama, Karakter utama kedua, Karakter pendukung, Antagonis utama, Antagonis pendukung, Mentor, Sekutu, Kepentingan romantis, Foil, Rival, Narator, Figuran), foto karakter, sifat utama (chip dengan saran), 44+ pertanyaan terkelompok (identitas, fisik, kepribadian, latar belakang, hubungan sosial, tujuan & konflik, peran dalam cerita, wawancara karakter) plus pertanyaan khusus peran, dan properti khusus bebas. Ada meteran kelengkapan, filter peran, pencarian sampai ke isi jawaban, dan simpan otomatis. Profil ikut tersimpan di setiap commit dan dibaca oleh Review AI.

## Fitur yang berfungsi
- Editor naskah dan autosave lokal (IndexedDB)
- Commit dengan nomor versi minor/major
- Catatan, tanggal, jumlah kata, status approval
- Revision history dan pencarian
- Perbandingan versi berbasis baris
- Restore versi lama sebagai commit baru
- Branch dasar dan perpindahan branch
- Merge sederhana berbasis snapshot branch (bukan three-way merge)
- Tag/milestone
- Snapshot lokal
- Lock/unlock editor
- Backup dan restore workspace JSON
- Tema gelap/terang

## Batasan MVP
Belum tersedia cloud sync, akun, kolaborasi, enkripsi end-to-end, conflict resolution three-way, diff granular kata/karakter, selective restore per blok, AI review, dependency graph/impact analysis, ekspor DOCX/PDF/EPUB, dan backup terjadwal.
Jangan gunakan satu-satunya salinan data penting di browser. Unduh backup JSON secara berkala.
