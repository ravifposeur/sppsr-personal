# Panduan Deployment & Hardening Azure VPS

Dokumen ini menyiapkan infrastruktur production berbasis Docker Compose yang **tahan crash (`restart: always`)**, **terkunci di loopback lokal (`127.0.0.1:8088`)**, dan siap disambungkan ke tunnel pilihanmu (misalnya `cloudflared`).

## Ringkasan Arsitektur & Keamanan

```text
Internet ──(HTTPS)──▶ Cloudflare Edge ──▶ ravif-cloudflared (Docker)
                                                │
                                     [Docker network: internal]
                                                │
                                          ravif-web:8080 (nginx-unprivileged + 127.0.0.1:8088)
                                                │
                                        ravif-cms-api:8080 (Rust + SQLite WAL)
                                                │
                                         volume: cms_data (/data)
```

Fitur proteksi yang sudah aktif di level stack:
- **Loopback-only exposure**: Port host hanya terbuka di `127.0.0.1:8088` (`ravif-web`), sementara `ravif-cms-api` sama sekali tidak terekspos ke host.
- **Auto-restart saat crash & boot**: Kedua container memakai `restart: always`, `init: true`, healthcheck aktif, serta graceful `SIGTERM` + checkpoint SQLite WAL (`PRAGMA wal_checkpoint(TRUNCATE);`).
- **Least-privilege containers**: `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, non-root user (`cms` UID `10001`, Nginx unprivileged UID `101`), serta batas RAM/CPU/PID.
- **Proxy-aware rate limit & headers**: `cms-api` memprioritaskan `CF-Connecting-IP` agar rotasi `X-Forwarded-For` palsu tidak bisa mem-bypass rate limit login (`5/60s` + limit Nginx `10r/m`), serta mengirim `CSP`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, dan `Cache-Control: no-store, private` pada route `/api/auth/*` dan `/api/admin/*`.

---

## Langkah 1 — Hardening OS & Firewall Azure VPS

> **Azure NSG (Portal Azure):** Buka hanya port SSH (`22/tcp`, lebih bagus dibatasi ke IP-mu sendiri). **Jangan** buka port `80`, `443`, `8080`, atau `8088` ke internet karena tunnel bekerja outbound dari VPS.

Jalankan perintah berikut di VPS Ubuntu/Debian sebagai user dengan akses `sudo`:

```bash
# 1. Update paket & pasang tool keamanan dasar
sudo apt update && sudo apt upgrade -y
sudo apt install -y ufw fail2ban unattended-upgrades sqlite3 curl

# 2. Firewall UFW: tolak semua inbound kecuali SSH
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw --force enable
sudo ufw status verbose

# 3. Aktifkan Fail2Ban & auto security patch
sudo systemctl enable --now fail2ban
sudo dpkg-reconfigure -plow unattended-upgrades
```

Hardening daemon SSH (`/etc/ssh/sshd_config.d/99-hardening.conf`) — pastikan SSH key sudah teruji sebelum menonaktifkan password login:

```bash
sudo tee /etc/ssh/sshd_config.d/99-hardening.conf >/dev/null <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
X11Forwarding no
MaxAuthTries 3
EOF

sudo sshd -t && sudo systemctl restart ssh
```

Konfigurasi Docker daemon (`/etc/docker/daemon.json`) agar container tetap hidup saat upgrade minor Docker (`live-restore`) dan log tidak memenuhi disk:

```bash
sudo mkdir -p /etc/docker
sudo tee /etc/docker/daemon.json >/dev/null <<'EOF'
{
  "live-restore": true,
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
sudo systemctl restart docker
```

---

## Langkah 2 — Setup Awal & Deploy Pertama

Asumsi repo sudah di-clone lewat SSH di VPS (misalnya `/opt/ravif-personal`):

```bash
cd /opt/ravif-personal

# 1. Buat deploy/.env secara interaktif (generate Argon2id hash, SESSION_SECRET 64-hex, chmod 600)
./scripts/init-env.sh

# 2. Build image & nyalakan stack (lewati git pull jika sudah posisi terbaru)
./scripts/deploy.sh --no-pull
```

> [!IMPORTANT]
> Jika mengedit `deploy/.env` secara manual dari `deploy/.env.example`:
> - **Pertahankan tanda kutip tunggal** di `ADMIN_PASSWORD_HASH='$argon2id$...'` agar Docker Compose tidak menganggap tanda `$` sebagai substitusi variabel kosong.
> - Pastikan izin file tetap `chmod 600 deploy/.env`.

---

## Langkah 3 — Setting Service URL di Cloudflare Zero Trust

Karena `ravif-cloudflared` sudah satu jaringan Docker `internal` dengan `ravif-web`, di **Cloudflare Zero Trust Dashboard → Networks → Tunnels → Public Hostname**:
- **Service Type**: `HTTP`
- **URL**: `web:8080`

*(Endpoint lokal `http://127.0.0.1:8088` tetap tersedia khusus untuk healthcheck lokal di VPS.)*

Pastikan dua hal ini selaras:
1. **`COOKIE_SECURE=true`**: Cookie sesi admin memakai flag `Secure; HttpOnly; SameSite=Strict`. Akses website melalui **HTTPS** di domain Cloudflare-mu agar login `/console` tersimpan.
2. **`CORS_ORIGIN`**: Isi dengan origin HTTPS persis milik domain publikmu (contoh: `https://ravif.dev`), tanpa slash di akhir.
3. **`TUNNEL_TOKEN`**: Disimpan hanya di `deploy/.env` (`chmod 600`), dibaca lewat environment variable oleh `cloudflared` (bukan argumen CLI `--token`, sehingga tidak muncul di `ps` / `docker ps`).

---

## Langkah 4 — Opsional: Persistence via Systemd & Backup Harian

Agar stack selalu dipastikan naik saat VPS reboot dan SQLite WAL + folder `uploads/` dibackup otomatis setiap hari pukul `03:15`:

1. Sesuaikan path `WorkingDirectory` dan `ExecStart` di `deploy/systemd/ravif-personal.service` serta `deploy/systemd/ravif-backup.service` jika path clone-mu bukan `/opt/ravif-personal`.
2. Pasang unit systemd di VPS:

```bash
sudo cp deploy/systemd/ravif-personal.service /etc/systemd/system/
sudo cp deploy/systemd/ravif-backup.service /etc/systemd/system/
sudo cp deploy/systemd/ravif-backup.timer /etc/systemd/system/

sudo systemctl daemon-reload
sudo systemctl enable --now ravif-personal.service ravif-backup.timer
sudo systemctl list-timers ravif-backup.timer
```

Backup manual kapan saja (aman saat server aktif menulis ke SQLite WAL):

```bash
./scripts/backup-sqlite.sh --docker ravif-cms-api backups 14 --with-uploads
```

---

## Langkah 5 — Update Rutin & Uji Pemulihan Crash

Untuk merilis perubahan baru yang sudah di-push ke GitHub:

```bash
cd /opt/ravif-personal
./scripts/deploy.sh
```

Script `deploy.sh` otomatis menjalankan `git pull --ff-only`, memvalidasi `deploy/.env`, membuat backup pra-deploy SQLite WAL jika `ravif-cms-api` sedang berjalan, melakukan `docker compose up -d --build --remove-orphans`, dan menunggu endpoint `/api/health` sehat.

### Uji `restart: always` & Verifikasi Binding Port

```bash
# 1. Simulasikan crash proses utama cms-api
docker kill ravif-cms-api

# 2. Tunggu ~15 detik, pastikan container otomatis hidup & healthy kembali
docker ps --filter "name=ravif-"
curl -fsS http://127.0.0.1:8088/api/health

# 3. Pastikan port hanya terikat ke 127.0.0.1 (tidak ke 0.0.0.0 / IP publik)
ss -tulpn | grep 8088
```
