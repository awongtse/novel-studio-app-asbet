# Panduan: server sinkronisasi Novel Studio di VPS (Caddy + HTTPS)

Panduan ini memasang `sync_server.py` di VPS Ubuntu 22.04/24.04 dengan HTTPS otomatis
(Caddy + Let's Encrypt), berjalan sebagai layanan, dan aman dipakai dari beberapa perangkat.

> Status: perintah di bawah adalah prosedur standar. Pembacaan token dari `NS_TOKEN`, penolakan
> token salah/pendek, dan respons CORS sudah diuji pada server ini; langkah VPS, DNS, dan Caddy
> belum dijalankan di VPS sungguhan oleh penulis panduan. Bila ada langkah yang berbeda di
> penyedia VPS-mu, ikuti pesan error dan dokumentasi Caddy (caddyserver.com/docs).

## 0. Yang dibutuhkan
- VPS Ubuntu (1 vCPU dan 512 MB RAM sudah cukup) dengan akses SSH dan `sudo`.
- Sebuah domain atau subdomain, mis. `sync.contohdomain.com`, dengan **A record** ke IP VPS.
  HTTPS memerlukan nama domain (alamat IP saja tidak cukup untuk sertifikat otomatis).
- Folder proyek `novel_studio_mvp_v2` di komputermu (berisi `server/`).

## 1. Siapkan VPS
```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install python3 curl ufw

# Firewall: hanya SSH, HTTP, HTTPS. Port 8787 TIDAK dibuka (server hanya mendengar di 127.0.0.1).
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 2. Pasang Caddy (repositori resmi)
```bash
sudo apt -y install debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt -y install caddy
```

## 3. Pasang server sinkronisasi
Di **komputermu**, kirim berkas server ke VPS:
```bash
scp novel_studio_mvp_v2/server/sync_server.py            USER@IP_VPS:/tmp/
scp novel_studio_mvp_v2/server/deploy/novelstudio.service USER@IP_VPS:/tmp/
```
Di **VPS**:
```bash
sudo useradd --system --home /var/lib/novelstudio --shell /usr/sbin/nologin novelstudio
sudo mkdir -p /opt/novelstudio /var/lib/novelstudio
sudo mv /tmp/sync_server.py /opt/novelstudio/
sudo chown -R novelstudio:novelstudio /var/lib/novelstudio
sudo chmod 700 /var/lib/novelstudio

# Token rahasia (simpan di password manager; dipakai di tiap perangkat)
TOKEN=$(openssl rand -hex 24); echo "Token-mu: $TOKEN"
echo "NS_TOKEN=$TOKEN" | sudo tee /etc/novelstudio.env >/dev/null
sudo chmod 600 /etc/novelstudio.env

sudo mv /tmp/novelstudio.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now novelstudio
sudo systemctl status novelstudio --no-pager      # harus "active (running)"
```
Cek lokal di VPS (harus menjawab `{"ok": true}`):
```bash
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8787/ping
```

## 4. Arahkan Caddy ke server
Edit `/etc/caddy/Caddyfile` (contoh: `server/deploy/Caddyfile.example`):
```
sync.contohdomain.com {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}
```
```bash
sudo systemctl reload caddy
sudo journalctl -u caddy -n 30 --no-pager         # cari baris sertifikat berhasil diperoleh
```
Uji dari komputermu:
```bash
curl -H "Authorization: Bearer TOKEN_KAMU" https://sync.contohdomain.com/ping
```
Tanpa header `Authorization` jawabannya harus `401`.

## 5. Hubungkan Novel Studio
1. Buka Novel Studio, **Settings → Sinkronisasi cloud**.
2. URL: `https://sync.contohdomain.com` (tanpa garis miring di akhir), Token: token dari langkah 3 → **Simpan** → **Uji koneksi**.
3. Di perangkat pertama: buka novelnya → **Sinkronkan novel ini**.
4. Di perangkat lain: isi URL dan token yang sama → **Novel di server…** → pilih novel (ditarik sebagai novel baru).
5. Centang **Sinkron otomatis** bila mau sinkron tiap commit dan berkala.

### Penting: samakan alamat tempat aplikasi dibuka
Data lokal browser (akun, naskah) terikat pada alamat/origin tempat aplikasi dibuka. Membuka
`file:///…/index.html` dan `https://novel.contohdomain.com` berarti dua penyimpanan terpisah. Pilih satu
cara dan pakai di semua perangkat. Cara termudah: sajikan aplikasi dari domainmu sendiri (blok kedua
di `Caddyfile.example`):
Di **komputermu**:
```bash
rsync -a --exclude server novel_studio_mvp_v2/ USER@IP_VPS:/tmp/novelstudio-web/
```
Di **VPS**:
```bash
sudo mkdir -p /var/www/novelstudio
sudo rsync -a /tmp/novelstudio-web/ /var/www/novelstudio/
sudo systemctl reload caddy
```
Bila aplikasi dibuka lewat `https://`, alamat server sinkron juga harus `https://`
(browser memblokir permintaan `http://` dari halaman `https://`).

## 6. Perawatan
**Backup data server.** Semua novel ada di `/var/lib/novelstudio/*.json`.
```bash
sudo tar czf ~/novelstudio-$(date +%F).tgz -C /var/lib/novelstudio .
```
Salin ke komputermu secara berkala (`scp` atau `rsync`). Fitur backup otomatis ke folder di aplikasi
tetap berguna sebagai lapis kedua.

**Ganti token.** Ubah `NS_TOKEN` di `/etc/novelstudio.env`, lalu `sudo systemctl restart novelstudio`,
dan perbarui token di Settings tiap perangkat.

**Perbarui server.** Kirim `sync_server.py` baru ke `/opt/novelstudio/`, lalu `sudo systemctl restart novelstudio`.

**Lihat log.** `sudo journalctl -u novelstudio -f` (server sengaja tidak mencatat tiap permintaan;
yang tampil hanya status layanan).

## 7. Tanpa domain atau tanpa VPS
- **Jaringan rumah/kantor (LAN):** jalankan `python3 sync_server.py --token TOKEN --host 0.0.0.0 --port 8787`
  di satu komputer, lalu pakai `http://IP-KOMPUTER:8787` di perangkat lain. Ini HTTP polos, jadi hanya
  untuk jaringan tepercaya, dan aplikasi harus dibuka dari `file://` atau `http://` (bukan `https://`).
- **Akses dari mana saja tanpa membuka port:** Tailscale atau Cloudflare Tunnel di depan server
  (ikuti dokumentasi masing-masing; server tetap `--host 127.0.0.1`).

## 8. Pemecahan masalah
| Pesan / gejala | Penyebab umum | Perbaikan |
|---|---|---|
| "Koneksi gagal: token salah" | Token di aplikasi tidak sama dengan `NS_TOKEN` | Cek `/etc/novelstudio.env`, simpan ulang token di Settings |
| "Tidak bisa menghubungi server…" | DNS belum menyebar, firewall, URL salah, atau http/https tidak cocok | `curl` alamat yang sama dari komputermu; pastikan port 80/443 terbuka dan skema URL sesuai |
| Caddy tidak memperoleh sertifikat | A record belum mengarah ke VPS, atau port 80 diblokir | Periksa DNS, `sudo ufw status`, dan `journalctl -u caddy` |
| `systemctl status` gagal | Token kosong/kurang dari 8 karakter, atau izin folder data | `journalctl -u novelstudio`; pastikan `/var/lib/novelstudio` milik `novelstudio` |
| HTTP 413 | Novel lebih dari 50 MB (batas di server) | Hapus data besar yang tak perlu (mis. snapshot) atau ubah `MAX_BYTES` di `sync_server.py` |
| Dialog konflik muncul saat sinkron | Bagian naskah yang sama diubah di dua perangkat | Pilih sisi yang dipakai atau sisipkan penanda konflik lalu rapikan di editor |

## 9. Catatan keamanan
- Satu token = akses penuh ke **semua** novel di server (tidak ada pemisahan per pengguna). Pakai satu server per orang/tim tepercaya.
- Token dikirim di setiap permintaan, jadi **selalu gunakan HTTPS** bila server di internet.
- Server tidak membatasi jumlah percobaan token. Token acak yang panjang (`openssl rand -hex 24`) membuat tebakan tidak realistis.
- Token dan kunci API disimpan di localStorage browser perangkatmu. Jangan pakai perangkat yang tidak kamu percaya.
