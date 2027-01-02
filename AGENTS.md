# AGENTS.md

Guidance for AI coding agents (and humans) working on this repository.
Read this before making changes.

## Project Summary

Model ads platform: Angular (SSR) frontend, Python Flask backend (Flask-Smorest),
PostgreSQL, Firebase Auth, Bunny.net media. The app is self-hosted on a private
VPS using Docker. Models self-register (Google or email/password via Firebase), publish
free/premium ads with media, and respond to guest comments. Premium ads rank higher
and expire after 7, 15, or 30 days.

MVP payment model: **no payment gateway**. Premium is granted manually by an admin
after off-platform proof verification through private communication.

## Golden Rules

1. **Do not break the ranking contract.** Ranking logic lives in
   `backend/app/ads/service.py` → `get_ranked_ads()`. Any change must keep
   the response shape `{ items, total, page, pageSize }`.
2. **Never serve media through the API.** Uploads go client → Bunny.net via
   signed URLs. The API only signs URLs and stores metadata.
3. **Premium activation is server-side and trusted only.** Never activate premium
   from the frontend. In MVP, only an admin-authenticated backend action may set
   `tier` / `premium_expires_at` (and it must create an audit record in
   `premium_grants`). If a payment provider is added later, only a verified
   server-side webhook/IPN may activate premium.
4. **Respect media limits.** Max 12 photos, max 2 videos, video ≤ 30s,
   image ≤ 10 MB. Enforce on both client and server.
5. **Guest comments are untrusted input.** Rate-limit, sanitize, and store
   moderation status (`pending` | `approved` | `rejected`).
6. **No secrets in code.** Use `.env` / Docker secrets / environment config.
   Never commit keys, Firebase service account files, or Bunny credentials.
7. **No external web hosting for UX/API.** The UX and API are hosted on a private
   VPS with Docker containers. Do not introduce Vercel/Firebase Hosting/Railway
   for app hosting.

## Architecture Conventions

### Frontend (Angular)
- Standalone components preferred; avoid NgModules for new code.
- Feature folders under `src/app/{public,dashboard,admin}`.
- All HTTP calls go through services in `src/app/core/services/`.
- Use `HttpInterceptor` for Firebase ID token injection and error handling.
- Auth UI: `/login` + shared `AuthPanel` (email/password sign-in/register, password reset, optional email-link passwordless sign-in, Google option, auto-refreshing email verification banner); enable Email/Password and Email link providers in Firebase Console.
- Unverified-email accounts can edit profile/create drafts, but media upload sign/metadata, verification requests/uploads and ad publishing require a verified email claim (admins bypass); frontend disables those actions and shows localized guidance.
- SSR-safe code: guard `window` / `document` / `localStorage` access with
  `isPlatformBrowser()`.
- Reactive forms only for registration/profile, ad creation, and media upload.
- Use Angular v20/v21-first patterns (signals, `inject()`, `input()`/`output()`,
  native control flow) per global Angular rules.

### Backend (Flask)
- Use Flask app factory pattern (`create_app()`).
- Use Flask-Smorest blueprints/resources for API structure and OpenAPI.
- One module per domain: `ads`, `auth`, `comments`, `media`, `models`, `admin`.
- Keep routes/resources thin; business logic lives in services (e.g. `ads/service.py`).
- Use Marshmallow schemas for every request/response payload (validation + serialization).
- AuthZ/AuthN:
  - verify Firebase ID tokens with Firebase Admin SDK
  - decorators/guards for authenticated users, admin-only actions, and ad ownership
- Use SQLAlchemy models and Alembic migrations; no raw SQL unless justified in a comment.
- Scheduled jobs live in `app/scheduler/` and run as a dedicated process/container
  (avoid duplicate expiry jobs across multiple web workers).

### Database
- Migrations only — never edit schema by hand in production.
- Table names snake_case, plural (`models`, `ads`, `comments`, `media`, `premium_grants`).
- UUID primary keys.
- Timestamps: `created_at`, `updated_at` (UTC).

## Key Files

| Path | Purpose |
|------|---------|
| `backend/app/ads/service.py` | Ranking + premium logic (`get_ranked_ads()`) |
| `backend/app/admin/routes.py` | Admin premium grants (manual MVP activation) |
| `backend/app/media/service.py` | Bunny signed URL generation |
| `backend/app/comments/service.py` | Comment CRUD + moderation |
| `backend/app/auth/firebase.py` | Firebase token verification / identity mapping |
| `frontend/src/app/core/services/ads.service.ts` | Frontend ads API client |
| `frontend/src/app/dashboard/ad-form/` | Ad creation/edit form |
| `infra/docker-compose.prod.yml` | VPS production stack (host Nginx + certbot; loopback-bound containers, Redis, Docker secrets) |
| `docs/DEPLOYMENT.md` | Lightsail/Nginx/certbot/backup deployment runbook |

## Data Model (core)

- **models** — id, firebase_uid, email, display_name, role/is_admin, physical (jsonb), acquisition (jsonb first-touch UTM/referrer), referral_code (unique 8-char), referred_by_model_id (self FK),
  category (`female|male|trans`), verification_status, verified_at, age_verified_at,
  phone_number, phone_verified_at, account_status (`active|suspended|banned`),
  suspended_at, suspended_by_admin_id, suspension_reason, created_at, updated_at
- **ads** — id, model_id, title, description, services (jsonb), tier
  (`free|silver|gold|platinum`), premium_expires_at, status
  (`draft|pending_review|published|paused|expired|archived`), country_code, city_id,
  expires_at (free ads: 3-day TTL), created_at, updated_at
- **media** — id, model_id, type (`photo|video`), url, thumbnail_url, position, perceptual_hash, created_at, updated_at
- **comments** — id, ad_id, author_name (guest) or model_id, body, status, created_at, updated_at
- **premium_grants** — id, ad_id, granted_by_admin_id, tier, duration_days, proof_reference,
  notes, starts_at, expires_at, created_at
- **countries** / **cities** — ISO 3166-1 alpha-2 country codes + seeded cities (MX + Central America); ads require country + city to publish
- **verification_requests** — model_id, kind (`initial|reverification`), status, reference_code, private document refs, attestation, reviewer, decision_note, expires_at
- **admin_audit_log** — admin_id, action, entity_type, entity_id, details (jsonb)
- **reports** — target_type (`ad|comment`), target_id, reason, details, reporter info, status (`open|resolved|dismissed`), resolution_note, reviewer, timestamps
- **contact_messages** — category, name, email, message, status (`new|read|resolved`), reviewer, timestamps
- Contact: public page `/contact` posts to rate-limited `POST /api/contact/`; admin queue `GET/PATCH /api/admin/contact-messages`; support email `soporte@luzroja.vip`
- **media** also has `status` (`pending|approved|rejected`); only approved media is public

## Testing Expectations

- Backend: pytest unit tests for ranking, premium grant authorization, premium expiration/demotion,
  and media/comment validation.
- Frontend: component tests for ad form validation and media limits.
- Run `pytest` in backend and `npm test` in frontend before opening a PR.

## Common Tasks

**Add a new ranking factor**
1. Update `get_ranked_ads()` in `backend/app/ads/service.py`.
2. Add/update pytest coverage in `backend/tests/`.
3. If the factor needs new data, add an Alembic migration + SQLAlchemy model field.

**Change premium durations**
1. Update constants in `backend/app/admin/constants.py` (or shared premium constants module).
2. Update the pricing/duration UI in `frontend/src/app/dashboard/`.
3. Keep manual admin-grant validation and tests in sync.

**Add a new media type**
1. Extend the media type enum via Alembic migration.
2. Update limits/constants in `backend/app/media/constants.py`.
3. Update Angular upload component validators.

## Do Not

- Do not commit `.env`, Firebase service account files, or Bunny API keys.
- Do not bypass ad-owner checks on ad mutations.
- Do not activate premium from the frontend.
- Do not create a self-serve payment activation path in MVP.
- Do not store media binaries in PostgreSQL or on the API server.
- Do not remove rate limiting on guest comments.
- Do not add external app-hosting providers for the UX/API (Vercel/Firebase Hosting/Railway/Render/Fly).

## Useful Commands

```bash
# Backend (local)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
flask --app app run --debug --port 8000
alembic upgrade head
pytest

# Frontend (local)
cd frontend
npm install
npm start
npm run build
npm test

# Docker (VPS/prod-style)
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml build
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml run --rm backend alembic upgrade head
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml up -d
docker compose --env-file infra/.env -f infra/docker-compose.prod.yml logs -f
```

## Ad lifecycle / expiry

- Published free ads get a 3-day `expires_at`; scheduler marks them `expired` (soft expire, never hard delete) when due.
- Republishing an expired/paused ad resets the 3-day window; premium grants clear `expires_at`; premium demotion sets a fresh 3-day free window.
- Admin ads listing (`GET /api/admin/ads`) is paginated (`{ items, total, page, pageSize }`) and supports filters; the Grant premium UI shows each ad's current tier/expiry.
- Admin models list (`GET /api/admin/models`) includes `profile_ad_id` (latest published ad, else latest ad) for the Models table **View profile** link, and `acquisition` for the **Source** column.
- Admin KPI stats: `GET /api/admin/stats` (admin-only) returns model/ad/views/pending queue counts for the admin KPI strip.
- Public listing pages with zero ads set `noindex,follow`; the SSR sitemap only lists category/country/city pages that have at least one published ad.
- Listing page supports debounced `q` search across ad title/description/service tags/model display name (search pages `noindex,follow`), pagination default 25 (options 25/50/100, URL `page`/`pageSize`), and active-locations links above the filters.
- Listing SEO uses dynamic SFW category+location titles/descriptions/H1 (`Feminine Models in …`, `Modelos Femeninas en …`) and crawlable active-location links from `GET /api/locations/active`; ad detail title/meta include ad title + model + city/country + brand.
- Monitoring: `infra/scripts/monitor.sh` (cron every 5m) checks HTTP/compose/Postgres/Redis/disk/backup/TLS, sends deduplicated Telegram alerts directly from host; `--test`/`--dry-run`.
- Telegram daily digest via scheduler at `TELEGRAM_DIGEST_HOUR_UTC` (default 14 UTC = 08:00 Central America/Mexico).
- Admin notifications: optional free Telegram Bot API alerts (`app/notifications/telegram.py`; env `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_IDS`, `FRONTEND_URL`); events contact message, report, verification ready (selfie upload), ad pending review. Best-effort background delivery, HTML-escaped/truncated, never sends private docs. CLI `telegram-chat-ids` / `telegram-test`.
- Public help pages: `/en|es/faq` (localized FAQPage JSON-LD), `/en|es/how-it-works` (model onboarding guide), and `/en|es/why-premium` (premium benefits/tiers/request flow); linked from footer, dashboard, and empty listing states; in sitemap.
- Backend tests: 75 passing at last check. Frontend Karma tests run headless via `karma.conf.js` (`ChromeHeadlessNoSandbox`, auto-detect `/usr/bin/chromium` or `CHROME_BIN`); `npm test -- --watch=false`.
- Frontend production builds inject Umami Cloud when `UMAMI_WEBSITE_ID` is configured (`UMAMI_SCRIPT_URL`, `UMAMI_DOMAINS`); custom events include sign-in, profile save, ad publish, verification, contact reveal, share, WhatsApp click, gallery open. First-touch UTM/referrer is stored client-side and sent via `X-Acquisition` into `models.acquisition`.
- Referral codes: each model has `referral_code`; first-touch `ref` on signup resolves to `referred_by_model_id` (never self). Profile exposes `referral_signups`; admin Models shows code/referrer/signups. Referral rewards are still manual audited admin premium grants (no automatic premium activation).

## Moderation, Reporting & Legal

- Gallery media is created `pending`; public listings/galleries only expose `approved` **and** `processing_status=processed` media; admin pending queue shows processed pending only and blocks approving unprocessed rows.
- Canonical photo processing runs in separate `worker` container (`python -m app.media.worker`, DB queue `FOR UPDATE SKIP LOCKED`): Pillow auto-orient/metadata strip/max 2048px/WebP/server pHash/prominent diagonal + corner watermark; worker uploads new processed key, updates URL/hash, deletes raw original, sets `processing_status=processed|failed`. Dashboard polls `/api/media/mine` while queued/processing and shows progress/failure UI. Client still resizes/WebP for upload; client watermark removed. Videos remain unprocessed (deferred).
- Guests can create reports for ads/comments via rate-limited public endpoint; admin queue resolves/dismisses with audit.
- Comment sanitization uses `bleach` (no HTML tags); rate limits via Flask-Limiter (`RATELIMIT_STORAGE_URI`, Redis in production). `ProxyFix` trusts one Nginx hop; Nginx sets `X-Forwarded-For $remote_addr`; authenticated write limits key by model id, public limits by real client IP.
- Legal pages live at `/legal/{terms,privacy,dmca}`; compliance template + account deletion SOP in `docs/COMPLIANCE.md` (not legal advice).
- Account deletion: contact category `account_deletion`, admin API `POST /api/admin/models/{id}/delete-account` / CLI `delete-account` (service `app/accounts/deletion.py`) deletes Firebase user, public media/ads/comments/grants, purges verification docs, anonymizes model tombstone (`account_status=deleted`), keeps minimal audit/verification metadata, logs `model.deleted`. Suspended dashboard card links to contact support for appeals.
- Admin CLI: `flask --app app promote-admin <email>` / `demote-admin <email>`.

## Media (model-scoped)

- Media belongs to the **model** (one gallery per model shared by all ads), not per ad.
- Upload flow: `POST /api/media/sign` (presigned Bunny S3 PUT) → browser PUT directly to Bunny → `POST /api/media/` metadata; never proxy media bytes through the API.
- Limits per model: 12 photos, 2 videos, 10 MB/image, 30s/video; enforce server + client.
- Photos are client-processed (canvas) before direct upload: EXIF strip + "Luz Roja" watermark + 64-bit average-hash `perceptual_hash`; admin duplicate flags via `GET /api/admin/media/duplicates`. Videos remain unprocessed (Bunny Stream/worker deferred).

## Categories, Location, Verification & i18n

- Category is a **model** attribute (self-identified: Female/Male/Trans); admin changes are audit-logged.
- Location is an **ad** attribute (`country_code` + `city_id`), required when `status = published`.
- Unverified models' published ads become `pending_review`; verified models publish directly.
- Verification documents/selfies are private (Bunny private storage zone with S3 presigned PUT/GET, never public pull zone); admin decisions and document previews are audited.
- Verification requires a photo holding the handwritten reference code (face optional); legal ID is optional for now in the dashboard flow.
- Profile phone/WhatsApp number is required to save the profile and publish ads (public contact is phone-only; login email stays private); `physical` JSONB (height_cm 100–250, hair_color, eye_color) is validated server-side.
- Retention: rejected request documents are purged after `VERIFICATION_REJECTED_RETENTION_DAYS` (default 30); approved docs kept unless configured; purging clears DB refs and deletes Bunny objects, keeping request audit metadata.
- Frontend i18n uses Angular built-in i18n (`src/locale/messages.xlf`, `messages.es.xlf`) with `/en/` and `/es/` builds served by `frontend/server-wrapper.mjs`.
- Frontend renders SSG/dynamic pages via SSR; do not re-enable blanket prerender for pages that depend on live API data.
- `preferred_category` and `locale` cookies drive root redirects in the SSR wrapper.
- API country/city names support `Accept-Language` (`en`/`es`).

## UX Direction (MVP)

- Visual style: black backgrounds, red accents/decals, white text.
- Prioritize readability and contrast (WCAG-aware): white primary text, muted gray secondary text, red only for emphasis/CTA/status.
- Keep SSR-friendly layouts: fast first paint, no layout shift, minimal client-only effects.
- Use bold editorial typography, clear spacing, and obvious CTA hierarchy for "View profile" / "Contact admin for premium".

## Legal Reminder

This project handles adult-oriented UGC. Any change touching registration,
media upload, or public listings must preserve:
- age verification / record-keeping hooks
- moderation queue for media and comments
- reporting mechanism for guests

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
