# Deployment — Amazon Lightsail VPS (Host Nginx + Docker Compose)

Architecture: **Nginx on the host** terminates TLS (Let's Encrypt/certbot) and
reverse-proxies to Docker services bound only on loopback. Docker runs the app
stack (Angular SSR frontend, Flask backend, scheduler, PostgreSQL, Redis).

```
Internet :80/:443
  -> host Nginx (TLS, certbot webroot /var/www/certbot)
       /api/* -> 127.0.0.1:8000 (backend container)
       /*     -> 127.0.0.1:4000 (frontend SSR wrapper container)

Docker Compose (infra/docker-compose.prod.yml)
  frontend  :127.0.0.1:4000   (Angular SSR, INTERNAL_API_URL=http://backend:8000)
  backend   :127.0.0.1:8000   (Flask/Gunicorn)
  scheduler                  (expiry + verification retention jobs)
  postgres  (internal only, postgres_data volume)
  redis     (internal only, Flask-Limiter storage)
```

## 1. Lightsail preparation

- Create an Ubuntu 22.04/24.04 instance (2 GB+ RAM recommended; 4 GB if building
  the Angular image on the VPS; add swap if using 2 GB).
- Attach a **Static IP**; point DNS **A** records for `luzroja.vip` and
  `www.luzroja.vip` to it.
- Lightsail firewall: allow **22, 80, 443** only (do not expose 4000/8000/5432/6379).
- Harden SSH (key-only, disable password auth), enable unattended-upgrades and fail2ban.

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx certbot python3-certbot-nginx rsync fail2ban unattended-upgrades
# Docker Engine + Compose plugin: follow docs.docker.com/engine/install/ubuntu/
sudo usermod -aG docker "$USER"   # re-login afterwards
```

## 2. Fetch the project and secrets

```bash
sudo mkdir -p /opt/luzroja && sudo chown "$USER":"$USER" /opt/luzroja
git clone <your-repo-url> /opt/luzroja
cd /opt/luzroja
```

Create `infra/.env` from `infra/.env.example` (fill Firebase web config,
`POSTGRES_PASSWORD`, `ALLOWED_HOSTS=luzroja.vip,www.luzroja.vip,localhost,127.0.0.1`,
and optionally `FIREBASE_CREDENTIALS_HOST_PATH`).

Create `backend/.env` from `backend/.env.example` with production values:
`FIREBASE_PROJECT_ID`, `SECRET_KEY`, Bunny storage + private zone credentials,
`FRONTEND_URL=https://luzroja.vip`,
`CORS_ORIGINS=https://luzroja.vip,https://www.luzroja.vip`,
`VERIFICATION_*_RETENTION_DAYS`. `DATABASE_URL`, `FIREBASE_CREDENTIALS_FILE`
and `RATELIMIT_STORAGE_URI` are overridden by compose.

Place the Firebase Admin service account JSON at
`backend/secrets/firebase-service-account.json` (gitignored; `chmod 600`).

## 3. Build and load Docker images

You can build either **on your development machine and upload the image tarballs**
(recommended for a small Lightsail instance, avoids compiling Angular/build on the VPS)
or build directly on the VPS (needs more RAM — 4 GB recommended, or swap).

The images are named:
- `luzroja-frontend:latest`
- `luzroja-backend:latest` (also used by the `scheduler` service)

### Option A — Build on development machine, upload to VPS (recommended)

**On your development machine** (from the repo root):

```bash
# 1. Build-time config for frontend (Firebase web config + allowed hosts)
cp infra/.env.example infra/.env
# edit infra/.env with production FIREBASE_* values and ALLOWED_HOSTS=luzroja.vip,www.luzroja.vip,localhost,127.0.0.1
# optional: add UMAMI_WEBSITE_ID=<umami-cloud-website-id> for production analytics
# (backend/.env can be a placeholder here; build only needs infra/.env build args)

# 2. Build both images locally (uses BuildKit cache, Node 24)
DOCKER_BUILDKIT=1 docker compose --env-file infra/.env -f infra/docker-compose.prod.yml build frontend backend

# 3. Save images to a compressed archive
docker save luzroja-frontend:latest luzroja-backend:latest | gzip -1 > luzroja-images-$(date +%Y%m%d).tar.gz

# 4. Copy archive to the VPS (and ensure deploy files/checkout exist there)
scp luzroja-images-*.tar.gz ubuntu@luzroja.vip:/opt/luzroja/
```

Alternative: push images to a private registry instead of tar/scp:

```bash
docker tag luzroja-frontend:latest registry.example.com/luzroja-frontend:latest
docker tag luzroja-backend:latest  registry.example.com/luzroja-backend:latest
docker push registry.example.com/luzroja-frontend:latest
docker push registry.example.com/luzroja-backend:latest
# on VPS: docker pull ... then docker tag ... luzroja-frontend:latest / luzroja-backend:latest
```

**On the VPS** (after section 2 placeholders/secrets exist — the VPS needs the repo
checkout for `infra/docker-compose.prod.yml`, `infra/.env`, `backend/.env`, Firebase JSON, Nginx configs):

```bash
cd /opt/luzroja
git pull --ff-only                       # ensure compose/nginx scripts are current (no build on VPS)
gunzip -c luzroja-images-YYYYMMDD.tar.gz | docker load
docker images | grep luzroja             # should show luzroja-frontend/luzroja-backend

COMPOSE="docker compose --env-file infra/.env -f infra/docker-compose.prod.yml"
$COMPOSE run --rm backend alembic upgrade head
$COMPOSE up -d --no-build
$COMPOSE ps
$COMPOSE logs -f backend scheduler
```

> `--no-build` keeps the VPS from compiling on deploy; if an image is missing, load it
> first. The `scheduler` service reuses `luzroja-backend:latest` and has `pull_policy: never`.

### Option B — Build directly on the VPS

```bash
cd /opt/luzroja
COMPOSE="docker compose --env-file infra/.env -f infra/docker-compose.prod.yml"
DOCKER_BUILDKIT=1 $COMPOSE build frontend backend
$COMPOSE run --rm backend alembic upgrade head
$COMPOSE up -d --no-build
$COMPOSE ps
$COMPOSE logs -f backend scheduler
```

> Tip: on a 2 GB VPS add swap before building (`fallocate -l 2G /swapfile ...`),
> or use Option A from a development machine.

Local smoke checks (before Nginx):

```bash
curl -s http://127.0.0.1:8000/api/health      # {"status":"ok"}
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4000/en/
```

## 3b. Promote a production user to admin

There is no admin UI for the first admin — use the Flask CLI inside the running
`backend` container on the VPS. The user must have signed in to the site at least
once first so their `models` row exists.

```bash
cd /opt/luzroja
COMPOSE="docker compose --env-file infra/.env -f infra/docker-compose.prod.yml"

# Promote by their sign-in (Firebase/Google) email:
$COMPOSE exec backend flask --app app promote-admin user@example.com
# Expected: Promoted user@example.com to admin.
```

Verify:

```bash
# Refresh the site while signed in; the Admin link should appear in the top navbar.
# Or check the database:
$COMPOSE exec postgres psql -U model_ads -d model_ads \
  -c "SELECT email, is_admin, role FROM models WHERE email = 'user@example.com';"
# Expected: is_admin = t, role = admin
```

List all models if the email is unknown:

```bash
$COMPOSE exec postgres psql -U model_ads -d model_ads \
  -c "SELECT email, display_name, is_admin FROM models;"
```

Remove admin access later:

```bash
$COMPOSE exec backend flask --app app demote-admin user@example.com
```

Fallback SQL (if the CLI command is unavailable because the image is stale — rebuild/reload the backend image first):

```bash
$COMPOSE exec postgres psql -U model_ads -d model_ads \
  -c "UPDATE models SET is_admin = true, role = 'admin' WHERE email = 'user@example.com';"
```

## 4. Nginx + certbot (webroot)

```bash
sudo mkdir -p /var/www/certbot
sudo cp infra/nginx/luzroja.vip.bootstrap.conf /etc/nginx/sites-available/luzroja.vip.conf
sudo ln -sf /etc/nginx/sites-available/luzroja.vip.conf /etc/nginx/sites-enabled/luzroja.vip.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

sudo certbot certonly --webroot -w /var/www/certbot \
  -d luzroja.vip -d www.luzroja.vip \
  --deploy-hook "systemctl reload nginx"

sudo cp infra/nginx/luzroja.vip.conf /etc/nginx/sites-available/luzroja.vip.conf
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
```

Certbot's systemd timer renews certificates; `--deploy-hook` reloads Nginx.

## 5. Backups

```bash
sudo mkdir -p /var/backups/luzroja
# Test once:
./infra/scripts/backup-postgres.sh
# Cron (daily 03:15):
# 15 3 * * * /opt/luzroja/infra/scripts/backup-postgres.sh >> /var/log/luzroja-backup.log 2>&1
```

Copy backups off the VPS (rclone/scp/object storage) and enable Lightsail
instance snapshots. Restore example:

```bash
gunzip -c /var/backups/luzroja/luzroja-db-<stamp>.sql.gz | \
  docker compose --env-file infra/.env -f infra/docker-compose.prod.yml exec -T postgres \
  psql -U model_ads -d model_ads
```

## 6. Deploy updates

**If building on the dev machine (Option A):**

```bash
# on dev machine
git pull --ff-only
DOCKER_BUILDKIT=1 docker compose --env-file infra/.env -f infra/docker-compose.prod.yml build frontend backend
docker save luzroja-frontend:latest luzroja-backend:latest | gzip -1 > luzroja-images-$(date +%Y%m%d).tar.gz
scp luzroja-images-*.tar.gz ubuntu@luzroja.vip:/opt/luzroja/

# on VPS
cd /opt/luzroja
git pull --ff-only
gunzip -c luzroja-images-YYYYMMDD.tar.gz | docker load
COMPOSE="docker compose --env-file infra/.env -f infra/docker-compose.prod.yml"
$COMPOSE run --rm backend alembic upgrade head
$COMPOSE up -d --force-recreate --no-build --remove-orphans
```

**If building on the VPS (Option B):**

```bash
cd /opt/luzroja
git pull --ff-only
COMPOSE="docker compose --env-file infra/.env -f infra/docker-compose.prod.yml"
$COMPOSE build frontend backend
$COMPOSE run --rm backend alembic upgrade head
$COMPOSE up -d --force-recreate --no-build --remove-orphans
```

## 7. External services

- **Media worker:** the production Compose stack includes a `worker` service using the same `luzroja-backend` image (`python -m app.media.worker`). Run `alembic upgrade head` (adds media processing columns) and recreate the stack; verify `docker compose ... logs -f worker` shows `Media worker started`. The image installs `fonts-dejavu-core` for watermark rendering. No separate frontend build needed for worker; backend image includes Pillow.
- **Host monitoring cron:** install a 5-minute cron job:
  ```cron
  */5 * * * * /opt/luzroja/infra/scripts/monitor.sh >> /var/log/luzroja-monitor.log 2>&1
  ```
  Verify with `infra/scripts/monitor.sh --test` (sends Telegram test) and `--dry-run`. Checks HTTP endpoints, compose services, Postgres/Redis, disk, backup freshness (`BACKUP_DIR`, default `/var/backups/luzroja`), and TLS cert expiry.
- **Optional Telegram admin alerts:** create a bot with `@BotFather`, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ADMIN_CHAT_IDS` in `backend/.env`, restart backend, then run `docker compose --env-file infra/.env -f infra/docker-compose.prod.yml exec backend flask --app app telegram-test`. Use `telegram-chat-ids` to discover your chat/group id after messaging the bot.
- **Firebase Auth → Authorized domains:** add `luzroja.vip` (and `www.luzroja.vip`).
  Ensure backend service account and frontend config point to the same Firebase project.
- **Firebase Auth → Sign-in method:** enable **Email/Password** and **Email link (passwordless sign-in)** in addition to Google, so `/login` email/password registration/reset/verification and optional email magic-link sign-in work. Keep the Firebase email templates/authorized domains configured for both `luzroja.vip` and localhost (dev).
- **Bunny:** public storage zone (`luzroja-media`) + private zone (`luzroja-private`),
  both with S3 compatibility enabled; set passwords/regions in `backend/.env`.
- **Google Search Console / Bing Webmaster Tools:** after TLS works, submit
  `https://luzroja.vip/sitemap.xml`. Confirm `https://luzroja.vip/robots.txt`
  returns the sitemap directive and disallows `/dashboard` + `/admin`.
  `PUBLIC_SITE_URL` defaults to `https://luzroja.vip` in compose (override in `infra/.env` if domain changes).
- After updating `infra/nginx/luzroja.vip.conf`, copy it to the host Nginx site config, run `nginx -t`, and reload Nginx. The config overwrites `X-Forwarded-For` with `$remote_addr` so Flask-Limiter sees the real client IP (the backend trusts one proxy hop via `ProxyFix`).
- **Stripe not used** in MVP (manual premium grants).

## Security checklist

- TLS via Let's Encrypt, HSTS/security headers in Nginx config.
- Containers exposed only on 127.0.0.1 (except nothing public directly).
- Postgres/Redis only on private Docker network.
- Firebase JSON mounted as Docker secret, `backend/.env`/`infra/.env` chmod 600.
- Firewall only 22/80/443, fail2ban, unattended upgrades, off-VPS DB backups.
