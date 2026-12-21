> 🌐 Language: **English** | [Tiếng Việt](vi/DEPLOYMENT.md)

# Deployment & Operations Runbook

Production and local deployment guide for the 5-container **Smart Attendance System** using Docker Compose, Nginx, and Cloudflare SSL.

---

## 1. Infrastructure Requirements & Reference Footprint

| Requirement | Minimum | Recommended |
| --- | --- | --- |
| Docker Engine / Compose | Docker 24+, Compose v2 plugin | Latest LTS |
| CPU | 2 vCPUs (`x86-64` with AVX2) | 4+ vCPUs (for peak morning check-in bursts) |
| RAM | 3.8–4 GB *(with swap enabled for builds)* | 8 GB |
| Free Disk | ≥ 8 GB free | 20+ GB (images + `buffalo_l` + DB + encrypted photos) |

**Verified Production Reference (`cit-sas` VM: Ubuntu 5.15 x86_64, 2 vCPUs Intel Core i7-12700K, 3.8 GiB RAM, 30 GB disk — idle footprint):**

| Container | Idle RAM |
| --- | --- |
| `smart-attendance-ai` | `~777.5 MiB` |
| `attendance-backend` | `~152.8 MiB` |
| `attendance-frontend` | `~103.8 MiB` |
| `vector-geo-db` | `~59.4 MiB` |
| `attendance-redis` | `~8.6 MiB` |

> Watch disk space carefully on 30 GB VMs (the reference VM reached `81%` used / `5.5 GB` free after repeated image rebuilds). Run `docker image prune` periodically.

## 2. Environment Configuration

Copy the templates once (never commit `.env` files to Git):

```sh
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
python scripts/setup_ai_service_key.py
```

Generate strong secrets with Node.js:

```sh
# JWT_SECRET (run twice — access & refresh secrets MUST differ)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# BIOMETRIC_ENCRYPTION_KEY (exact 64 hex chars = 32 bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Critical `backend/.env` Values

```env
PORT=3001
NODE_ENV=production

# Database & Redis (match root .env POSTGRES_* overrides if used)
DATABASE_URL="postgresql://<DB_USER>:<DB_PASSWORD>@db:5432/<DB_NAME>"
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<STRONG_REDIS_PASSWORD>

# JWT (distinct, >= 32 chars each)
JWT_SECRET=<RANDOM_HEX_128_CHARS>
JWT_REFRESH_SECRET=<DIFFERENT_RANDOM_HEX_128_CHARS>
JWT_ACCESS_EXPIRES_IN=24h
JWT_REFRESH_EXPIRES_IN=7d

# CORS — exact public HTTPS origin (no trailing slash)
ALLOWED_ORIGIN=https://<YOUR_DOMAIN>

# AI Service (Docker internal hostname)
AI_SERVICE_URL=http://ai-service:8000
AI_SERVICE_API_KEY=<SYNCED_BY_SETUP_SCRIPT>
AI_SERVICE_TIMEOUT_MS=5000
MASK_THRESHOLD_REGISTER=0.95
MASK_THRESHOLD_CHECKIN=0.95

# Biometrics & Storage
BIOMETRIC_ENCRYPTION_KEY=<EXACT_64_HEX_CHARS>
EMBEDDING_TRANSFORM_SECRET=<STRONG_PASSPHRASE_MIN_32_CHARS>
BIOMETRIC_STORAGE_PATH=/app/storage/biometrics
ATTENDANCE_STORAGE_PATH=/app/storage/attendance

# Auth & SMTP (optional if 2FA/reset emails unused)
ENABLE_2FA=true
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=<SMTP_USER>
MAIL_PASS=<SMTP_APP_PASSWORD>
MAIL_FROM="EIU Smart Attendance <no-reply@eiu.edu.vn>"
```

Optional root `.env` (for `docker-compose.yml` substitution):

```env
POSTGRES_USER=<DB_USER>
POSTGRES_PASSWORD=<STRONG_DB_PASSWORD>
POSTGRES_DB=smart_attendance_db
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<OPTIONAL_GOOGLE_CLIENT_ID>
```

> [!CAUTION]
> **Data Immutability Warning:** Never change or lose `BIOMETRIC_ENCRYPTION_KEY` or `EMBEDDING_TRANSFORM_SECRET` (or delete `matrix_v1.bin` inside the `biometric-storage` volume) after students have registered. Existing `.enc` images cannot be decrypted and existing `512-d` vectors cannot be matched if either secret changes.

## 3. Starting the Stack

### Full Stack (Production / Demo)

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f backend ai-service
```

First build takes ~5–15 minutes (Python C++ extensions for InsightFace + Next.js standalone build); subsequent cached builds take ~1–2 minutes. On first boot with an empty DB, `backend/docker-entrypoint.sh` automatically runs:
1. `npx prisma migrate deploy`
2. `npx tsx prisma/seed.ts` (only if `SELECT COUNT(*) FROM "user"` is `0`)

### Seeded Development Accounts (Empty DB Boot Only)

| Role | Username | Default Password |
| --- | --- | --- |
| Admin | `admin` | `SeedPass@2025` |
| Lecturer | `lec_nguyen`, `lec_tran`, `lec_le` | `SeedPass@2025` |
| Student | `stu_2211001` .. `stu_2211008`, `stu_minhnghia` | `SeedPass@2025` |

> [!WARNING]
> **Change default passwords immediately** and disable/remove demo student accounts on any live server.

### Hybrid Local Development

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

Only `127.0.0.1:8000` is published for AI so host NestJS can reach it; production compose never publishes port `8000`.

## 4. Production Nginx & Cloudflare SSL Reverse Proxy

Mobile browsers (Safari iOS / Chrome Android) **require HTTPS** for camera (`getUserMedia`) and GPS (`navigator.geolocation`). Configure Nginx behind Cloudflare with:
1. **Upload limit:** `client_max_body_size 10M;` (Nginx defaults to 1 MB, which causes `413` on biometric uploads).
2. **Real client IP:** `set_real_ip_from` for Cloudflare IP ranges + `real_ip_header CF-Connecting-IP;` so Layer 1 campus IP verification sees the student's actual IP, not Cloudflare's edge IP.
3. **Unbuffered SSE:** `proxy_buffering off;` and `proxy_read_timeout 3600s;` so real-time check-in streams are never stalled.

Reference `/etc/nginx/sites-available/smart-attendance.conf`:

```nginx
server {
    listen 80;
    server_name <YOUR_DOMAIN>;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name <YOUR_DOMAIN>;

    ssl_certificate     /etc/ssl/certs/smart_attendance.crt;
    ssl_certificate_key /etc/ssl/private/smart_attendance.key;

    client_max_body_size 10M;

    # Trust Cloudflare edge ranges only (keep updated from cloudflare.com/ips)
    set_real_ip_from 173.245.48.0/20;
    set_real_ip_from 103.21.244.0/22;
    set_real_ip_from 103.22.200.0/22;
    set_real_ip_from 103.31.4.0/22;
    set_real_ip_from 141.101.64.0/18;
    set_real_ip_from 108.162.192.0/18;
    set_real_ip_from 190.93.240.0/20;
    set_real_ip_from 188.114.96.0/20;
    set_real_ip_from 197.234.240.0/22;
    set_real_ip_from 198.41.128.0/17;
    set_real_ip_from 162.158.0.0/15;
    set_real_ip_from 104.16.0.0/13;
    set_real_ip_from 104.24.0.0/14;
    set_real_ip_from 172.64.0.0/13;
    set_real_ip_from 131.0.72.0/22;
    real_ip_header CF-Connecting-IP;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Required for SSE streams
        proxy_buffering off;
        proxy_cache off;
        proxy_set_header Connection '';
        chunked_transfer_encoding off;

        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

### Mandatory Production Hardening Checklist
- [ ] Block host ports **`3001`**, **`5432`**, and **`6379`** in UFW/firewall (or remove `ports:` from those services via a `docker-compose.prod.yml` override). Only Nginx (`80`/`443`) should be externally reachable.
- [ ] Bind frontend to `127.0.0.1:3000:3000` in production so clients cannot bypass Nginx and spoof `CF-Connecting-IP`.
- [ ] Restrict or disable public access to Swagger `/api/docs`.
- [ ] Add active campus CIDR subnets in Admin → Network (`/admin/network`) and verify Layer 1 from both campus Wi-Fi and cellular data.
- [ ] Set `CRON_IMAGE_RETENTION_GRACE_DAYS` (e.g., `14` or `30`) if you want a post-semester dispute window before encrypted check-in photos are purged.

## 5. Offline AI Model Setup

`MiniFASNetV2.onnx` (~1.7 MB) and `mask_detector.onnx` (~9.6 MB) are already committed under `ai-service/models/`. If deploying to an air-gapped server without Internet access to download InsightFace `buffalo_l` (~300 MB):

```sh
docker cp ./buffalo_l smart-attendance-ai:/root/.insightface/models/
docker compose restart ai-service
```

## 6. Backup, Restore & Maintenance

### Backup PostgreSQL + Encrypted Biometric Storage

```sh
# 1. Dump PostgreSQL 18 database
docker exec -t vector-geo-db pg_dump -U "${POSTGRES_USER:-admin}" -d "${POSTGRES_DB:-smart_attendance_db}" -F c -b -f /tmp/backup.dump
docker cp vector-geo-db:/tmp/backup.dump ./backup_$(date +%F).dump
docker exec vector-geo-db rm -f /tmp/backup.dump

# 2. Backup encrypted images & matrix_v1.bin
docker cp attendance-backend:/app/storage ./storage_backup_$(date +%F)
```

Store backups **off-server** and **outside Git** (never commit `.dump`, `.enc`, or `matrix_v1.bin`).

### Restore Database

```sh
docker cp ./backup_YYYY-MM-DD.dump vector-geo-db:/tmp/restore.dump
docker exec -t vector-geo-db pg_restore -U "${POSTGRES_USER:-admin}" -d "${POSTGRES_DB:-smart_attendance_db}" --clean --if-exists /tmp/restore.dump
docker exec vector-geo-db rm -f /tmp/restore.dump
```

### Everyday Operations & Troubleshooting

```sh
docker compose ps                                # Container health
docker compose logs -f --tail=100 backend        # Tail NestJS logs
docker compose logs -f --tail=100 ai-service     # Tail FastAPI logs
docker compose logs backend | grep -E "migration|seed"
docker compose restart backend                   # Restart single service
docker compose up -d --build backend             # Rebuild after code update
docker image prune -f                            # Reclaim disk space safely
docker compose down                              # Stop stack (preserves volumes)
# WARNING: `docker compose down -v` WIPES ALL DB & BIOMETRIC VOLUMES!
```
