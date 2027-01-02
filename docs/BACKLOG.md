# Luz Roja — Backlog

Last updated: 2026-01-02

Working backlog for Luz Roja (Angular SSR + Flask + PostgreSQL + Firebase Auth + Bunny.net).

---

## ✅ Shipped

### Core platform & ops
- Live production stack: Docker Compose on private VPS, host Nginx + certbot TLS, PostgreSQL, Redis, scheduler, worker, backups + restore/offsite, log rotation, firewall
- Firebase Auth: **Google**, **email/password**, optional **email-link passwordless** sign-in (`/login` + `AuthPanel`), password reset, email verification banner with auto-refresh, verified-email enforcement for media uploads, verification requests/uploads and ad publishing (`require_verified_email`, admins bypass)
- Profile: display name, mandatory phone/WhatsApp (public contact email removed), category, physical attributes (`height_cm`, `hair_color`, `eye_color` JSONB) with backend validation
- Ads: create/edit/delete, services tags, locations, 3-day free expiry + scheduler, premium tiers (silver/gold/platinum, 7/15/30 days), manual audited admin grants, `Why Premium?` page (`/en|es/why-premium`)
- Verification: manual admin review, private Bunny storage, required photo with handwritten reference code (face optional), legal ID optional for now, explainer UX, ready-for-review Telegram alert, retention purge scheduler
- Gallery: model-scoped media, presigned Bunny direct upload, client resize/WebP, **server-side photo worker** (Pillow: auto-orient, EXIF strip, max 2048px, WebP, server perceptual hash, prominent diagonal + corner watermark, raw-original deletion), processing status polling/progress UI, admin moderation only after processed, duplicate hash flags
- Comments/reports/contact: sanitized pending guest comments, owner replies, rate-limited guest reports, public contact form + admin inbox, support email `soporte@luzroja.vip`
- Public UX: blurred listing/gallery previews with 18+ click-to-view, share buttons (WhatsApp/Telegram/copy with UTM), WhatsApp contact CTA, gallery lightbox
- Search/pagination: debounced text search across ad title/description/service tags/model name (`?q=`), paginator default 25 (25/50/100, URL sync), active-location links above country/city filters
- SEO: dynamic localized SFW listing titles/descriptions/H1 from category + country + city (`Feminine Models` / `Masculine Models` / `Trans Models`; ES `Modelos Femeninas` / `Modelos Masculinos` / `Modelos Trans`) while keeping URL slugs/filter values/internal categories unchanged (`female|male|trans`, `/women|men|trans`), ad-detail title/meta enrichment, crawlable `/api/locations/active` links, sitemap only for locations with published ads, zero-ad listing pages `noindex`, canonical/hreflang, Google Search Console + Bing Webmaster Tools configured, FAQ/how-it-works/why-premium pages in sitemap
- Help content: `/en|es/faq` (localized `FAQPage` JSON-LD), `/en|es/how-it-works` (model guide), `/en|es/why-premium`, footer/dashboard/empty-state links
- Referrals: unique 8-char code per model, referral link, first-touch ref attribution (`referred_by_model_id`, no self-referral), dashboard panel + signup count, admin code/referrer/signups
- Attribution & analytics: `X-Acquisition` first-touch UTM/referrer → `models.acquisition`, Umami Cloud production analytics, custom events (`signin_*`, `signup_*`, `email_verified`, `profile_saved`, `media_uploaded`, `verification_requested`, `ad_*`, `contact_reveal`, `whatsapp_contact_click`, `share_click`, `ad_share`, `referral_copied/shared`, `search_performed`, `listing_page_change`, `listing_filter_change`, `contact_submitted`, `premium_cta_click`, `gallery_media_open`, `listing_reveal`, `locale_switch`), weekly review template in [`docs/ANALYTICS.md`](ANALYTICS.md)
- Telegram admin notifications: free Bot API alerts for contact messages (premium marked), reports, verification ready (photo uploaded), ads entering `pending_review`; daily digest at `14:00 UTC` (08:00 Central America/Mexico) with pending queues + 24h referral signups; CLI `telegram-chat-ids` / `telegram-test`
- Monitoring: `infra/scripts/monitor.sh` checks frontend HTTP (follows `/en/` redirect), backend `/api/health`, Compose services (`frontend`, `backend`, `scheduler`, `worker`, `postgres`, `redis`), Postgres/Redis readiness, disk, backup freshness, live TLS cert expiry; deduplicated Telegram state alerts + `--test` / `--dry-run` / `MONITOR_VERBOSE=1`; cron installed
- Rate limiting: Redis-backed Flask-Limiter, `ProxyFix` real-IP behind Nginx (`X-Forwarded-For $remote_addr`), per-IP public limits and per-model authenticated write limits
- Admin QOL: KPI strip (`/api/admin/stats`), current plan in grant table/modal, View profile link (`profile_ad_id`), full description/services on pending ads, Acquisition Source / Referral columns, reports/contact/verification/media queues, audit log
- **Account deletion / data-rights process:** public contact category `account_deletion` (+ Telegram alert), dashboard request link, admin-only CLI `flask --app app delete-account <email> --confirm-email ... --reference ... --admin-email ...` and `POST /api/admin/models/{id}/delete-account`, anonymizing tombstone + media/ads/verification-doc purge + Firebase user deletion + audit entry; procedure documented in `docs/COMPLIANCE.md`; FAQ + privacy policy updated
- **Suspended-account appeals:** suspended dashboard card links to `/contact?category=support` and `soporte@luzroja.vip`; admin suspend/reactivate remains audited
- Tests: backend pytest **75 passing**; frontend Karma headless Chromium **10 specs passing** (`karma.conf.js`, `npm test -- --watch=false`)

---

## 🔴 P1 — Compliance / trust (active)

- [ ] **CSAM / extreme-content reporting & escalation workflow** — define policy, responsible person, reporting destinations/authorities per jurisdiction, evidence handling, and takedown workflow

---

## ⏸️ Deferred from P1 — Legal/policy decisions (needs counsel / budget)

- [ ] Lawyer review of Terms of Service, Privacy Policy, DMCA policy and `docs/COMPLIANCE.md`
- [ ] Fill in real DMCA designated-agent name/address/email (currently placeholder/on-request)
- [ ] Decide and set `VERIFICATION_APPROVED_RETENTION_DAYS` (currently `0` = keep approved docs indefinitely)
- [ ] Written 2257 / record-keeping process (age verification evidence, consent, retention)
- [ ] Phone OTP verification — intentionally deferred for budget reasons (`phone_verified_at` column ready)
- [ ] Payment gateway / self-serve premium activation — intentionally deferred; premium remains manual audited admin grants (adult-payment friendly, consider European LLC only if critical mass reached)

---

## 🟠 P2 — Technical / product (remaining)

- [ ] **Optional email notifications** — deferred until budget allows **Amazon SES** (after revenue); Telegram covers admin alerts for now
- [ ] **Video pipeline** — deferred until revenue/critical mass (Bunny Stream paid / FFmpeg worker CPU out of current budget); videos currently upload directly without transcoding, thumbnails or metadata stripping
- [ ] **Frontend tests in CI** — local Karma runs headlessly with Chromium; add CI workflow when repo host/CI is chosen (e.g. GitHub Actions)
- [ ] **Referral reward workflow refinement** — deferred until critical mass; rewards remain manual audited premium grants (consider admin marker/filter and payment/LLC strategy later)
- [ ] **SEO growth / content** — GSC + Bing configured; submit/refresh sitemap and monitor queries; add more city content / directory enrichment as inventory grows
- [ ] **Optional ops extras** — external uptime monitor / Sentry error tracking free tiers if desired (local monitoring + Telegram alerts are live)

---

## 🟢 P3 — Growth / monetization (zero-budget first)

- [ ] Pick **one beachhead city**; personally onboard 10–20 quality providers
- [ ] Use referral codes + limited "1 week premium after verification" promo (manual/admin-audited, tracked)
- [ ] Create free official X + Telegram accounts; start posting once 5–10 profiles exist; follow group rules, no spam/cold DMs
- [ ] Weekly KPI review using [`docs/ANALYTICS.md`](ANALYTICS.md):
  - provider signups → email verified → verification → first published ad
  - client sessions → ad views → contact reveals → WhatsApp clicks
  - channel attribution via UTM/referral source
- [x] Public "Why Premium" funnel page (`/en|es/why-premium`) + manual audited grants tracking
- [ ] Paid adult-friendly traffic tests only after supply density + tracking are validated (not before)
- [ ] Later: direct featured placements / non-intrusive ad slots

---

## 📌 Notes

- Golden rules: ranking response contract `{ items, total, page, pageSize }` stays stable; media never proxied through API; premium only via server-side audited admin action; guest comments moderated/sanitized; no secrets in code.
- Local dev: run Flask backend, `python -m app.media.worker` (or Compose `worker` service), and frontend; migrations `alembic upgrade head` (latest media processing migration `f3a9c7d2b8e4`).
- Tests: backend pytest 75 passing at last check; frontend Karma headless Chromium 10 specs passing.
