# Model Ads Platform

A classifieds platform where models can self-register, publish free or premium ads,
upload photos and short videos, and interact with guest users through comments.
Premium ads receive better ranking and can run for 7, 15, or 30 days.

## Tech Stack

| Layer          | Technology                                   |
|----------------|----------------------------------------------|
| Frontend       | Angular + Angular Universal (SSR)            |
| Backend        | Python + Flask + Flask-Smorest (REST API)    |
| Database       | PostgreSQL                                   |
| Auth           | Firebase Auth (Google + email/password)      |
| Payments       | None for MVP (manual premium grants)         |
| Media          | Bunny.net (images + video CDN)               |
| Hosting        | Private VPS (Docker, self-contained)         |

## Features

### Public
- Browse and filter model listings (physical characteristics, services)
- View model profiles with up to 12 photos and 2 short videos (max 30s each)
- Comment on listings as a guest (rate-limited, moderated)
- Premium ads ranked above free ads

### Model Dashboard
- Self-registration and login via Firebase Auth (Google + email/password, password reset, email verification)
- Create and edit ads (physical characteristics, services, media)
- Publish free ads
- Request premium upgrade via private communication with admin (off-platform proof)
- Respond to comments
- View ad status and expiration

### Admin
- Moderate listings, media, and comments
- Manage users
- Grant premium manually (7 / 15 / 30 days) with audit record

## Project Structure

```
/model-ads-platform
  /frontend          # Angular + Angular Universal (SSR) app
    /src
      /app
        /public      # SSR/public pages (listings, profiles)
        /dashboard   # Authenticated model area
        /admin       # Admin area
        /core        # Services, guards, interceptors
        /shared      # Reusable components, pipes
    Dockerfile
  /backend           # Flask API
    /app
      /ads           # Ads domain (CRUD, ranking)
      /auth          # Firebase token verification, guards/decorators
      /comments      # Comments domain
      /media         # Bunny.net upload signatures
      /models        # Model profiles
      /admin         # Admin actions (premium grants, moderation)
      /scheduler     # Expiry/demotion jobs
    /migrations      # Alembic migrations
    /tests
    Dockerfile
  /infra
    docker-compose.yml       # Local development
    docker-compose.prod.yml  # VPS production stack
    nginx/                   # Host Nginx + certbot configs (luzroja.vip.conf, bootstrap)
    scripts/                 # backup-postgres.sh and ops helpers
  README.md
  AGENTS.md
```

## Prerequisites

- Docker + Docker Compose
- Node.js 24+ recommended for local frontend development (Docker images use `node:24-alpine`)
- Python 3.12+ (for local backend development)
- PostgreSQL 15+ (or use Docker)
- Firebase project (Auth enabled: Google + Email/Password providers, verified-email sign-in)
- Bunny.net account (storage zone + pull zone) when enabling media uploads

## Getting Started

### 1. Clone and install

```bash
git clone <repo-url> model-ads-platform
cd model-ads-platform
```

Local (optional, outside Docker):

```bash
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd ../frontend && npm install
```

### 2. Environment variables

Create `backend/.env` (from `backend/.env.example`):

```env
DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/model_ads
FLASK_ENV=development
SECRET_KEY=change-me
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CREDENTIALS_FILE=/run/secrets/firebase-service-account.json
BUNNY_STORAGE_ZONE=your-zone
BUNNY_API_KEY=your-key
BUNNY_PULL_ZONE_URL=https://your-pull-zone.b-cdn.net
BUNNY_PRIVATE_STORAGE_ZONE=your-private-zone
BUNNY_PRIVATE_STORAGE_PASSWORD=your-private-zone-password
BUNNY_PRIVATE_STORAGE_REGION=ny
VERIFICATION_REJECTED_RETENTION_DAYS=30
VERIFICATION_APPROVED_RETENTION_DAYS=0
BUNNY_STORAGE_PASSWORD=your-storage-zone-password
BUNNY_STORAGE_REGION=de
RATELIMIT_STORAGE_URI=memory://
FRONTEND_URL=http://localhost:4200
CORS_ORIGINS=http://localhost:4200
# Optional free Telegram admin notifications (leave token empty to disable):
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_CHAT_IDS=
```

Create `frontend/.env.local` (gitignored) from `frontend/.env.example` for local development:

```env
FIREBASE_API_KEY=...
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project
FIREBASE_APP_ID=1:123:web:abc
```

`npm start` / `npm run build` run `scripts/generate-env.mjs`, which writes the gitignored `src/environments/environment.ts` and `environment.prod.ts`. Do not edit or commit those generated files.

For Docker/VPS builds, copy `infra/.env.example` to `infra/.env` (gitignored) and fill the same `FIREBASE_*` values; Compose passes them as Docker build args and the Dockerfile generates the environments during the image build (missing values fail the build).

Do not commit `.env` / `.env.local` files, generated environment files, or Firebase service account credentials.

### 3. Run with Docker (recommended)

Local development:

```bash
docker compose -f infra/docker-compose.yml up --build
```

VPS/production-style stack:

```bash
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml build
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml run --rm backend alembic upgrade head
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml up -d
```

The production stack is self-contained on the VPS (reverse proxy + frontend SSR + backend + PostgreSQL). No Vercel/Firebase Hosting/Railway/Render/Fly hosting is used for the UX or API.

### 4. Database migrations

Generate the initial migration once (included in the repo as
`backend/migrations/versions/*_initial_schema.py`), then apply:

```bash
cd backend
alembic upgrade head
```

If the schema models change later:

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

If running inside Docker, execute the same command in the backend container.

### 5. Run locally without full Docker (optional)

```bash
# Terminal 1 — backend
cd backend
source .venv/bin/activate
flask --app app run --debug --port 8000

# Terminal 2 — media worker (server-side photo processing; same venv/DB)
cd backend
source .venv/bin/activate
python -m app.media.worker

# Terminal 3 — frontend
cd frontend
npm start
```

- Migration `f3a9c7d2b8e4` adds `media.processing_status` / `processing_error`; run `alembic upgrade head`.
- In Docker Compose, the `worker` service runs `python -m app.media.worker` automatically.

Frontend: http://localhost:4200
Backend: http://localhost:8000/api

## Premium Ad Ranking

Ranking is computed server-side in `backend/app/ads/service.py` (`get_ranked_ads()`). Factors:

1. **Tier weight** — platinum > gold > silver > free
2. **Days remaining** — longer remaining premium gets a small boost
3. **Engagement** — comment count and view count
4. **Freshness** — newer ads get a slight bump

The ranking response contract is fixed: `{ items, total, page, pageSize }`.

Expired premium ads are demoted automatically by a scheduled job (every 15 minutes). Free ads expire **3 days** after publishing: the same scheduler marks them `expired`, and the owner can edit/republish them (which starts a fresh 3-day window). Premium grants clear the free expiry; when premium ends, the ad gets a new 3-day free window.

## Free Ad Expiration

- Published **free** ads receive `expires_at = published_at + 3 days` (set when first published or republished after pause/expiry).
- The scheduler (`backend/app/scheduler/jobs.py`, every 15 min) marks published free ads with `expires_at <= now` as `status = expired`. They are hidden from public listings but not deleted (comments/audit remain).
- Editing an expired ad and setting it back to `published` resets the 3-day expiry.
- Premium ads ignore `expires_at` (it is cleared when premium is granted); premium demotion creates a fresh 3-day free window.

## Premium Activation (MVP)

There is no payment gateway in the MVP.

- Models publish free ads.
- A model can request a premium upgrade through private communication with the admin (off-platform).
- After verifying proof of payment privately, an admin grants premium through an admin-only backend action.
- Premium is granted for **7, 15, or 30 days** and recorded in an audit table (`premium_grants`).
- **Only trusted server-side admin actions may set or change premium tier/expiration.** The frontend never activates premium.

Future (post-traction): a payment provider may be added, but premium activation must still be server-side only (verified webhook/IPN).

## Media Handling

- **Media belongs to the model profile** (`media.model_id`), not individual ads — one gallery per model shared by all of that model's ads (and by the dashboard upload UI).
- Dashboard **Gallery** panel lets models upload photos/videos, delete items, and click any item to open a lightbox/carousel (keyboard arrows + Esc) previewing their media; listing cards show the first photo as a 16:10 cover (no placeholder box when the gallery is empty).
- Dashboard **Your ads** shows per-ad view counts and **Copy link / Share** actions (with provider UTM tags) alongside **View ad**, **Edit**, and **Delete**.
- Ad detail contact reveal includes a **Message on WhatsApp** link when a phone number is present.
- Public listings blur cover thumbnails and public ad galleries blur previews by default with an **18+ · Click to view image** overlay; clicking reveals list covers / opens the full gallery lightbox. Dashboard and admin remain unblurred.
- Published ad detail pages have **Share on WhatsApp / Telegram / Copy link** actions with `utm_source` + `utm_medium=share` attribution.
- Photos are first resized/re-encoded to WebP in the browser for upload efficiency, then processed canonically **server-side** by the media worker (`python -m app.media.worker`, separate `worker` container): downloads raw upload from Bunny Storage, auto-orients, strips all metadata, resizes to max 2048px, re-encodes WebP, computes the server-side 64-bit perceptual hash, and applies a **prominent watermark** (repeated diagonal “Luz Roja” pattern + corner badge `Luz Roja / luzroja.vip`). Worker uploads the processed object under a new key, updates `media.url` / `perceptual_hash`, deletes the raw original, and sets `processing_status=processed`.
- Media processing states: `processing_status` (`queued | processing | processed | failed`) + `processing_error`. Existing rows are backfilled as `processed`. New Bunny photo uploads start `queued`; videos/external URLs are `processed`. Public galleries/listings only expose `approved` + `processed` media; admin pending queue only shows processed pending items (approval of unprocessed items blocked with 400).
- Dashboard shows processing feedback: after upload, cards display **Processing…** with spinner overlay, a persistent notice *“Processing uploaded images — this can take a few seconds; the gallery updates automatically”*, and polls `GET /api/media/mine` every 2.5s while items are `queued`/`processing`, then shows **Pending review** or **Processing failed**. Failed items can be deleted and re-uploaded.
- Client requests a **presigned upload URL** from `POST /api/media/sign`; the API uses Bunny Storage's **S3-compatible presigned PUT** (`BUNNY_STORAGE_ZONE` as access key, `BUNNY_STORAGE_PASSWORD` as secret, `BUNNY_STORAGE_REGION` `de`/`ny`/`sg`; zone must have S3 compatibility enabled). The API never proxies media bytes.
- Client uploads directly to Bunny, then saves metadata via `POST /api/media/` (`GET /api/media/mine` lists the model's gallery).
- Limits enforced server-side and client-side: **12 photos**, **2 videos**, **30s max video**, 10 MB max image
- Videos currently upload directly without transcoding, thumbnails or metadata stripping; the video pipeline (Bunny Stream/FFmpeg worker) is deferred until revenue allows.

## Auth

- Firebase Auth handles user identity with **Google**, **email/password**, and optional **Email link (passwordless)** providers.
- Enable **Email/Password** and **Email link (passwordless sign-in)** in Firebase Console → Authentication → Sign-in method (Google remains enabled). Without them, corresponding methods return friendly “not enabled” messages.
- Frontend `/login` page + reusable `AuthPanel` (used in Dashboard/Admin sign-in states) provides:
  - Sign in with email/password
  - Create account: display name, email, password (min 8), confirm password, 18+/Terms/Privacy checkbox
  - Forgot password / reset email
  - Secondary **Email me a sign-in link** option (one-time passwordless magic link; sends via `sendSignInLinkToEmail`, stores email locally for same-device completion, prompts for email when opened on another device/browser; continue URL `/en|es/login` with `handleCodeInApp: true`; handles invalid/expired links)
  - Continue with Google
  - Email verification email sent on signup; Dashboard shows a resend/“Check verification status” banner that auto-refreshes on focus/visibility change (forces token refresh after verify)
  - **Verified email required** for high-impact actions: uploading media metadata/signing, requesting verification, and publishing an ad (admins bypass). Draft creation/profile editing still allowed so users can prepare before verifying; backend raises 403 and frontend shows localized guidance + disables upload/verification buttons.
- AuthService maps Firebase error codes to localized EN/ES messages; email/password sign-in forces a token refresh after setting displayName so the backend receives the chosen name.
- Frontend signs in with Firebase SDK and sends the Firebase ID token to the API; backend verifies with Firebase Admin SDK and maps the user to a local `models` profile (login email stays private; public contact is phone/WhatsApp only).
- Authorization (ownership/admin roles) is enforced in the backend.

## Testing

```bash
cd backend && pytest
cd frontend && npm test -- --watch=false
```

- Backend suite currently 75 tests passing; frontend Karma tests run headless via `frontend/karma.conf.js` (`ChromeHeadlessNoSandbox`). It auto-detects `/usr/bin/chromium` or uses `CHROME_BIN=/path/to/chromium`; no local Chrome required if Chromium is installed.

Minimum backend coverage: ranking contract/order, premium grant authorization, premium expiration/demotion, and comment/media validation.

## Deployment (Private VPS, Docker)

Production target: **Amazon Lightsail VPS with host Nginx + certbot** and Docker Compose running the app stack only (no Caddy). Full step-by-step guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

- Host Nginx terminates TLS for `luzroja.vip` / `www.luzroja.vip` (certbot webroot `/var/www/certbot`, configs in `infra/nginx/`).
- Nginx routes `/api/*` → `127.0.0.1:8000` (backend container) and `/*` → `127.0.0.1:4000` (frontend SSR container); containers bind loopback only.
- Docker Compose `infra/docker-compose.prod.yml` runs frontend, backend, scheduler, PostgreSQL, Redis (Flask-Limiter); Firebase service-account JSON is mounted as a Docker secret.
- Build/env: `infra/.env` (Firebase web build args, Postgres creds, `ALLOWED_HOSTS`); backend runtime env in `backend/.env`; require `alembic upgrade head` before start.
- Backups: `infra/scripts/backup-postgres.sh` (nightly cron + off-VPS copy / Lightsail snapshots).
- Small VPS: build images on the development machine and upload/load them (`docker save` → `scp` → `docker load` → `up -d --no-build`); see `docs/DEPLOYMENT.md` Option A. Images are named `luzroja-frontend:latest` and `luzroja-backend:latest`.
- Enable firewall (22/80/443 only), SSH keys, fail2ban, unattended upgrades, log rotation.
- Promote the first admin after their first sign-in: `$COMPOSE exec backend flask --app app promote-admin user@example.com` (see `docs/DEPLOYMENT.md` §3b).


## Categories & Locations

- **Category** is a model self-identification field: `female` (Woman), `male` (Man), `trans` (Trans). It defaults to `female` in listings and is set on the model profile (admin can change it with an audit record).
- Public listing routes: `/{locale}/women`, `/{locale}/men`, `/{locale}/trans`. The SSR wrapper remembers the last category in the `preferred_category` cookie and redirects `/` and `/{locale}/` accordingly (default: `/women/`).
- **Location** (`country_code` + `city_id`) belongs to each ad so traveling models can change it quickly. Country and city are required to publish an ad.
- Initial seeds cover Mexico and Central America (ISO 3166-1 alpha-2 codes `MX`, `GT`, `BZ`, `SV`, `HN`, `NI`, `CR`, `PA`) with up to 10 cities per country. Additional cities/countries can be inserted into `cities`/`countries` (or via a future seed migration); the API reads them dynamically.
- `GET /api/locations/` returns active countries and cities; `GET /api/ads/` accepts `category`, `country`, `city` filters alongside the ranking contract `{ items, total, page, pageSize }`.

## Verification (MVP: manual admin review)

- Models request verification via `POST /api/verification/requests` (attestation 18+/record-keeping required) and receive a one-time `reference_code`.
- Verification flow requires a photo holding a handwritten reference code (face optional), uploaded to a **private** storage zone (never the public Bunny pull zone). The legal ID is optional for now; when supplied it is stored in the same private zone.
  - Private storage needs its own Bunny Storage Zone with S3 compatibility enabled: set `BUNNY_PRIVATE_STORAGE_ZONE`, `BUNNY_PRIVATE_STORAGE_PASSWORD`, `BUNNY_PRIVATE_STORAGE_REGION` (`de`/`ny`/`sg`).
  - `POST /api/verification/upload-sign` returns a presigned PUT URL for `verification/<model_id>/<uuid>-<filename>`; the browser uploads directly and calls `PATCH /api/verification/requests/{id}` with `id_document_ref` / `selfie_ref`.
  - Dashboard shows a required upload for the photo with code and an optional-for-now legal ID upload after a request is created (with blocking upload overlay), plus plain-language guidance on why the code is needed, face optionality, and privacy.
- Admins review requests: `GET /api/admin/verification-requests?status=pending`, can load short-lived presigned document links via `GET /api/admin/verification-requests/{id}/documents/{id_document|selfie}`, and decide via `PATCH /api/admin/verification-requests/{id}` with `{ "action": "approve" | "reject", "decision_note": "..." }`.
- Approval sets `verification_status = verified`, `verified_at`, `age_verified_at` and records an `admin_audit_log` entry. Public ad responses include a `verified` badge flag (no private document data is exposed).
- Publish policy: unverified models' ads are stored as `pending_review` until an admin publishes them (`PATCH /api/admin/ads/{id}`); verified models publish directly. All admin actions are audited.
- Re-verification is planned: `verification_requests.kind` supports `reverification` and `expires_at` is available for scheduled expiry checks.
- **Retention/audit:** rejected request documents are purged (Bunny private objects deleted + refs cleared) after `VERIFICATION_REJECTED_RETENTION_DAYS` (default 30) by the scheduler; approved docs are kept unless `VERIFICATION_APPROVED_RETENTION_DAYS` is set > 0. Admin document previews are logged (`verification.document_viewed`), and `POST /api/admin/verification-requests/{id}/purge-documents` can purge documents manually (`verification.documents_purged`). Verification request audit metadata remains even after image purge.

## Internationalization (English / Spanish)

- Angular built-in i18n (`@angular/localize`): `frontend/src/locale/messages.xlf` (English source) and `frontend/src/locale/messages.es.xlf` (Spanish).
- Builds produce per-locale apps under `/en/` and `/es/`; `frontend/server-wrapper.mjs` mounts them and handles locale detection via the `locale` cookie and `Accept-Language`.
- Language switcher updates the `locale` cookie and navigates to the equivalent URL in the other locale.
- API accepts `Accept-Language` and localizes country/city display names when available.

## SSR runtime environment (frontend container)

- `INTERNAL_API_URL` — backend URL used by SSR (default `http://backend:8000`).
- `ALLOWED_HOSTS` — comma-separated hostnames allowed by Angular's SSR CommonEngine (default `localhost,127.0.0.1`; set your production domain in the VPS `.env`).
- Frontend build output is multi-locale; run `node server-wrapper.mjs` (Dockerfile already does) instead of the old single-locale server entry.


## Help content (FAQ + model guide)

- Public bilingual SSR pages:
  - `/en|es/faq` — client and model FAQ grouped in expandable sections, with localized `FAQPage` JSON-LD structured data, contact CTA, and links to the model guide.
  - `/en|es/how-it-works` — step-by-step model guide covering profile setup, gallery limits, verification, free ad expiry, premium, referrals, safety rules, plus quick facts and CTAs.
  - `/en|es/why-premium` — public **Why Premium?** page explaining ranking/visibility benefits, Silver/Gold/Platinum tiers, 7/15/30-day durations, pending-review note, manual proof verification, audited admin grants, and CTA to `/contact?category=premium`. Linked from footer, dashboard premium card, FAQ/guide flow, included in `sitemap.xml`.
- Help pages and Why Premium are linked from the footer, dashboard help/premium areas, and empty listing states, and included in `sitemap.xml` with canonical/hreflang handling.
- Empty listing states now offer a model-guide link and FAQ link.

## Contact the platform

- Public contact page at `/en|es/contact` (`contact_messages` table, rate-limited `POST /api/contact/`); direct email link `soporte@luzroja.vip` is shown there and in the My Profile premium note.
- Admin panel **Contact messages** queue lists messages with mark-read / resolve actions (audited as `contact_message.read` / `contact_message.resolved`).
- My Profile premium note links to `/contact?category=premium` and `mailto:soporte@luzroja.vip`.

## Public contact info

- Models must set a public **phone / WhatsApp number** (E.164, e.g. `+525512345678`) on their profile (not per ad); it is required to save the profile and to publish an ad, and `PATCH /api/auth/me` rejects empty values when supplied.
- Public contact email was removed (`models.contact_email` dropped): the phone number is the only public contact method, revealed via **Contact model** / `GET /api/ads/:id/contact` (published ads only, rate-limited) and never embedded in listing payloads/SSR HTML. The Firebase login email (`models.email`) stays private and is never shown publicly.
- Phone ownership verification (OTP) is planned (`phone_verified_at` column is ready).


## Analytics & attribution (Umami Cloud)

- **Umami Cloud** privacy-friendly analytics is injected only in production builds when `UMAMI_WEBSITE_ID` is set; `UMAMI_SCRIPT_URL` defaults to `https://cloud.umami.is/script.js` and `UMAMI_DOMAINS` defaults to `luzroja.vip,www.luzroja.vip` (so local/preview hosts are not tracked).
- Add `UMAMI_WEBSITE_ID=<website-id>` to `infra/.env` (and `frontend/.env.local` if you want production-style local testing), then rebuild the frontend image. The Angular tracker loads Umami's script once and lets Umami auto-track SPA page views.
- Custom events: `signin_started`, `signin_completed`, `profile_saved`, `verification_requested`, `media_uploaded`, `ad_published` / `ad_submitted_review` / `ad_saved`, `contact_reveal`, `share_click`, `ad_share`, `whatsapp_contact_click`, `gallery_media_open`, `listing_reveal`, `locale_switch`.
- **First-touch attribution:** the frontend captures UTM params (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`), `ref`, external referrer and landing path in `localStorage`, sends them via the `X-Acquisition` header on authenticated API calls, and the backend stores them in `models.acquisition` JSONB. Admin Models table shows the **Source** column and `GET /api/admin/models` exposes `acquisition`.
- Share links already include `utm_source` + `utm_medium=share`; dashboard share/copy links use `utm_source=provider_share` / `provider_copy` and `utm_campaign=provider_share`.
- Additional events: `search_performed`, `listing_page_change`, `listing_filter_change`, `contact_submitted`, `premium_cta_click`, `referral_copied`, `referral_shared`, `email_verified`, `signup_started`/`signup_completed`.
- See [`docs/ANALYTICS.md`](docs/ANALYTICS.md) for the full event reference, suggested funnels and the weekly review template (copy/paste checklist).

## Referral program

- Each model gets a unique 8-character `referral_code` (shown in My Profile → **Invite other models**) and can copy/share a referral link like `/en/women/?ref=CODE&utm_source=model_referral&utm_medium=referral&utm_campaign=model_referral`.
- First-touch `ref` is captured by the attribution service and sent via `X-Acquisition`; when a new model signs up with a valid code (case-insensitive, not self), the backend stores `models.referred_by_model_id`.
- `/api/auth/me` returns `referral_code` and `referral_signups` count; admin Models table shows each model's code, referrer name and signup count.
- Referral rewards remain **manual admin premium grants** (audited in `premium_grants`) to preserve the server-side-only premium rule.

## Telegram admin notifications (free)

- Optional **Telegram Bot API** alerts let admins receive notifications without keeping the admin panel open. No cost, no Telegram Premium; messages go through `https://api.telegram.org/bot<TOKEN>/sendMessage`.
- Backend env vars (`backend/.env` — keep it chmod 600 and never commit):
  - `TELEGRAM_BOT_TOKEN` — bot token from `@BotFather`
  - `TELEGRAM_ADMIN_CHAT_IDS` — one or more comma-separated chat ids (personal chat, group, or channel)
  - `FRONTEND_URL` — used to build clickable admin links
  - Optional `TELEGRAM_TIMEOUT_SECONDS` (default 4)
- Empty token or chat ids = notifications silently disabled (dev/tests).
- Alerts are sent best-effort from a background thread so Telegram outages never slow user requests. Message text uses Telegram HTML mode with all user-supplied fields escaped/truncated; **no verification documents/media are ever sent**.
- Events notified:
  - 📩 New contact message (💎 marked Premium inquiry for `category=premium`)
  - 🚩 New content report
  - 🪪 Verification ready for review (triggered when the required photo with code is uploaded, not on empty request creation)
  - 📝 Ad submitted for review (transition into `pending_review`)
- CLI helpers (inside backend container in prod: prefix `docker compose ... exec backend`):
  - `flask --app app telegram-chat-ids` — send a message to the bot/admin group, then run this to discover recent chat ids
  - `flask --app app telegram-test` — send a test alert to configured chat ids
- Daily digest: scheduler sends a single summary at `TELEGRAM_DIGEST_HOUR_UTC` (default `14` = 08:00 Central America/Mexico time) with pending ads/media/comments/verifications, open reports, new contact messages and referral signups (24h). No per-photo/comment spam.
- Setup: create bot via `@BotFather` → put token/chat id(s) in `backend/.env` → restart backend (`docker compose ... up -d backend` or `restart backend`). No migration/frontend rebuild needed.

## Monitoring & alerts

- `infra/scripts/monitor.sh` checks frontend/backend HTTP (frontend check follows the expected `/en/` → category landing redirect and requires a final HTTP 200), required Docker Compose services, Postgres/Redis readiness, root disk usage, backup freshness in `/var/backups/luzroja`, and TLS certificate expiry **through a live TLS handshake** to `CERT_HOST:CERT_PORT` (default `luzroja.vip:443`), with optional local cert file fallback — so it works as non-root without reading `/etc/letsencrypt/private` permissions.
- Sends Telegram alerts directly via Bot API (works even if backend container is down), reading `TELEGRAM_BOT_TOKEN`/`TELEGRAM_ADMIN_CHAT_IDS` from `TELEGRAM_ENV_FILE` if set, then `backend/.env` (or process env). It logs HTTP/error details without printing the bot token on failure.
- State files in `/var/tmp/luzroja-monitor` prevent spam: alerts only on OK→FAIL, recovery on FAIL→OK, reminder every 6h while failing (`ALERT_REMINDER_SECONDS`). **When every check is healthy no Telegram message is sent by design** — use `--test` to send a test message, or `MONITOR_VERBOSE=1`/`--dry-run` to see check output.
- Test:
  ```bash
  infra/scripts/monitor.sh --test
  infra/scripts/monitor.sh --dry-run
  MONITOR_VERBOSE=1 infra/scripts/monitor.sh --dry-run
  ```
- Suggested cron (every 5 minutes):
  ```cron
  */5 * * * * /opt/luzroja/infra/scripts/monitor.sh >> /var/log/luzroja-monitor.log 2>&1
  ```

## Frontend config & Docker build args

Firebase web config is public client config (not a server secret), but it is still kept out of git:

- Local dev: values live in `frontend/.env.local` (gitignored); `prestart`/`prebuild` run `frontend/scripts/generate-env.mjs` to generate `src/environments/environment.ts` and `environment.prod.ts` (both gitignored).
- Production build: Angular `production` configuration replaces `environment.ts` with `environment.prod.ts` (`apiUrl: '/api'`).
- Docker: `frontend/Dockerfile` accepts build args `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` (plus optional `DEV_API_URL`/`PROD_API_URL` and `UMAMI_WEBSITE_ID`/`UMAMI_SCRIPT_URL`/`UMAMI_DOMAINS`) and runs the generator with `REQUIRE_FIREBASE_CONFIG=1`, failing if any Firebase value is missing. `infra/docker-compose*.yml` forwards these from `infra/.env` (or shell environment).

## Account Suspension

- Admins can suspend a model account with a reason (`POST /api/admin/models/{id}/suspend`) and reactivate it (`POST /api/admin/models/{id}/reactivate`); both actions are audited (`model.suspended`, `model.reactivated`).
- Suspended accounts cannot use authenticated APIs (403), and their public ads, gallery media, comments, contact endpoint, and profile are hidden from public endpoints.
- The admin Models table has Suspend/Reactivate controls and a **View profile** link to the model's latest published ad (falling back to any latest ad; disabled when the model has no ads yet); `GET /api/admin/models` includes `profile_ad_id`. The Reports queue shows the reported content owner with a **Suspend owner** shortcut.
- Suspended accounts see a dashboard appeal card linking to `/contact?category=support` and `soporte@luzroja.vip`.
- **Account deletion / data-rights:** contact form category `account_deletion` (dashboard link + Telegram alert), admin CLI `flask --app app delete-account <email> --confirm-email <email> --admin-email <admin>` or `POST /api/admin/models/{id}/delete-account`; deletes Firebase auth user + public media + ads + comments/grants, purges private verification docs, anonymizes the model tombstone (`account_status=deleted`), writes `model.deleted` audit entry. Full SOP in `docs/COMPLIANCE.md`.
- The admin **Grant premium** table shows each ad's **current plan** (tier + expiry when premium), and the grant modal repeats the current plan to avoid accidental duplicate grants.
- Admin KPI strip (`GET /api/admin/stats`) shows models/verified, published/pending/premium ads, total ad views, pending comments/media/verifications, open reports, and new contact messages. Models table also shows the first-touch acquisition **Source**.

## SEO

- **Dynamic `sitemap.xml` and `robots.txt`** served by the frontend SSR wrapper (`server-wrapper.mjs`), using `PUBLIC_SITE_URL` (default `https://luzroja.vip`). The sitemap includes only category/country/city landing URLs that currently have at least one published ad (plus legal/help/premium pages and all published ad detail pages) with `hreflang` alternates. Listing pages with zero ads set `noindex,follow` to avoid thin/empty pages being indexed.
- **Clean landing URLs:** `/en|es/{women|men|trans}/{country}/{city}/` (e.g. `/en/women/mx/mexico-city/`); filter selects navigate to these paths.
- **Listing search + pagination:** listings default to **25** ads/page with page-size selector **25 / 50 / 100**, Previous/Next pager and `?page=&pageSize=` URL sync. Debounced text search (`?q=`) matches ad title, description, service tags (`services.tags`) and model display name; search result pages are `noindex,follow`. Active-locations links appear above the country/city filter panel.
- **Dynamic SFW listing metadata/H1:** listing pages build localized title/description/H1 from category + country + city names (e.g. `Feminine Models in Mexico City, Honduras — Luz Roja` / `Modelos Femeninas en Tegucigalpa, Honduras — Luz Roja`) using safe vocabulary (`Feminine Models` / `Masculine Models` / `Trans Models`; ES `Modelos Femeninas` / `Modelos Masculinos` / `Modelos Trans`). Empty pages remain noindex; filter values/URLs/cookies remain unchanged (`female|male|trans`, `/women|men|trans`).
- **Ad detail SEO:** localized title combines ad title + model name + city/country + brand; meta description uses ad text (≤160 chars) with a keyword-rich fallback including model/category/location; published ads `index,follow`, non-published `noindex,nofollow`.
- **Crawlable active-location links:** `GET /api/locations/active` returns category/country/city combos with published ads; listing pages render internal links (`Browse active locations` block) to those landing pages for stronger discovery/internal linking.
- **SSR head tags:** localized titles/descriptions, Open Graph/Twitter metas, canonical + en/es/x-default hreflang links; dashboard/admin/login are `noindex`.
- Submit `https://luzroja.vip/sitemap.xml` in Google Search Console and Bing Webmaster Tools after launch; verify `robots.txt` points to the sitemap.

## Reporting, Media Moderation & Legal Pages

- **Reports:** guests can report ads/comments (`POST /api/reports/`, rate-limited); admins review in the admin **Reports** queue (`GET/PATCH /api/admin/reports`).
- **Media moderation:** new gallery uploads start `pending`; only `approved` media appears in public galleries/listings. Admins approve/reject in **Media moderation** (`GET /api/admin/media`, `PATCH /api/admin/media/{id}`), audited as `media.approved`/`media.rejected`.
- **Services & physical attributes:** models can set height (100–250 cm), hair color, and eye color, stored in `models.physical` JSONB; ads can carry comma-separated service tags, and public listings filter by `service`, `height_min`, `height_max`.
- **Legal pages:** `/en|es/legal/terms`, `/legal/privacy`, `/legal/dmca` with footer links (templates to review with counsel). See `docs/COMPLIANCE.md` for the retention/moderation/2257 template.
- **Admin audit UI:** latest audit entries shown in the admin panel; verification queue filter + manual document purge available.
- **Admin CLI:** `cd backend && flask --app app promote-admin user@example.com` (and `demote-admin`).
- **Rate limiting & anti-flood:** powered by Flask-Limiter (`RATELIMIT_STORAGE_URI`, default `memory://`; production uses Redis `redis://redis:6379/0` with AOF). `ProxyFix` trusts one host Nginx hop and Nginx overwrites `X-Forwarded-For` with `$remote_addr`, so limits bucket by real client IP (public endpoints) or authenticated model id (`rate_limit_key`) for write endpoints.
  - Public: guest comments 10/min, reports 10/min, contact form 5/10 min, contact reveal 30/min, ad view 60/min (per client IP).
  - Authenticated per model: ad create 10/hour, ad update 120/hour, media sign 20/min, media metadata create 40/min, model reply 30/min, verification request 10/hour, verification upload sign 20/min. Public listing/search endpoints stay unlimited to avoid throttling SSR traffic aggregated through the frontend container.

## Legal & Compliance

This platform hosts user-generated content that may be adult-oriented. Before launch:

- Verify **age of all models** and maintain records (e.g., US 18 U.S.C. § 2257)
- Implement **content moderation** and a **reporting** mechanism
- Add **Terms of Service**, **Privacy Policy**, and **DMCA** process
- Consult a lawyer in your jurisdiction

## License

Proprietary — all rights reserved.
