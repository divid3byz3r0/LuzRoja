# Luz Roja — Backlog

Last updated: 2026-12-29

This is the working backlog for Luz Roja (Angular SSR + Flask + PostgreSQL + Firebase Auth + Bunny.net).

---

## ✅ Recently shipped

- Contact form page (`/contact`), admin **Contact messages** inbox, premium contact links (`soporte@luzroja.vip`)
- Profile physical attributes saving (`height_cm`, `hair_color`, `eye_color` JSONB) with backend validation
- Mandatory phone/WhatsApp on profile save and ad publishing; public contact email removed (phone-only contact); validation + EN/ES copy
- Email/password registration + sign-in alongside Google (password reset, auto-refreshing email verification banner, display-name sync, EN/ES error messages)
- Optional email-link (passwordless) sign-in as secondary option in AuthPanel
- Verified-email enforcement for media uploads, verification requests/uploads and ad publishing (draft/profile prep still allowed; admins bypass)
- Public bilingual `/why-premium` page (benefits, tiers, durations, manual proof/audit flow, contact CTA); linked from footer/dashboard/sitemap
- Free Telegram admin notifications with CLI helpers (`telegram-chat-ids`, `telegram-test`) for contact/report/verification/ad-review events
- Verification UX simplification: explainer callout, face optional, ID optional for now, required photo with code
- Admin **Grant premium** current-plan column + modal current plan (prevents duplicate tier grants)
- Admin **Models** table **View profile** link (`profile_ad_id`)
- Admin **Pending ads** full description + service tags
- Admin KPI strip (`GET /api/admin/stats`) and model **Source / Referral** columns
- Dashboard **Your ads**: **View ad**, view counts, **Copy link**, **Share**
- Dashboard gallery lightbox/carousel (keyboard arrows + Esc)
- Public listing search (title/description/services/model name) + paginator (25 default, 25/50/100, URL sync) + active-locations links above filters
- Public listing/gallery blurred previews (`18+ · Click to view image`) + share buttons (WhatsApp/Telegram/copy)
- WhatsApp contact shortcut on ad detail
- Bilingual help pages: `/en|es/faq` (with localized `FAQPage` JSON-LD) and `/en|es/how-it-works` (model guide), linked from footer, dashboard and empty listings
- SEO thin-content guard: zero-ad listing pages `noindex,follow`; sitemap only lists category/country/city pages with published ads
- Umami Cloud production analytics integration + custom funnel events
- First-touch attribution: UTM/referrer capture → `X-Acquisition` → `models.acquisition` JSONB
- Referral codes: unique 8-char code per model, referral link, signup attribution (`referred_by_model_id`, no self-referral), dashboard panel, admin visibility
- Rate limiting hardening: Redis-backed Flask-Limiter, `ProxyFix` real client IP behind Nginx, `X-Forwarded-For $remote_addr`, extra anti-flood limits for ad views, ad writes, media signing, replies, verification requests/uploads (61 backend tests passing)
- P0 operations: live VPS behind host Nginx + certbot, Firebase Auth, firewall, scheduler, backups + restore + offsite, log rotation, Docker deployment

---

## 🚀 Pending deploy / configuration

If not already applied on production:

- [ ] Push commits through `a1f616c` and rebuild/reload `luzroja-backend:latest` and `luzroja-frontend:latest`
- [ ] Run Alembic migrations:
  - [ ] `ef68a2d4712b` — model acquisition tracking
  - [ ] `b7f3c2a91d4e` — model referral codes
- [ ] Add `UMAMI_WEBSITE_ID` to `infra/.env` before building the frontend image
- [ ] Update host Nginx `X-Forwarded-For $remote_addr` in both `/api/` and `/` locations; `nginx -t && systemctl reload nginx`
- [ ] Smoke test: Umami Realtime, Admin KPI strip, referral code in profile/admin, FAQ + model guide pages, empty city `noindex`, per-IP rate limits

---

## 🔴 P1 — Compliance / trust (active)

- [ ] **CSAM / extreme-content reporting & escalation workflow** — define policy, responsible person, reporting destinations/authorities per jurisdiction, evidence handling, and takedown workflow
- [ ] **Account deletion / data-rights process** — define and document how deletion requests are handled (purge private docs, anonymize/delete profile and ads/media, retain legally required audit/record-keeping data)
- [ ] **Suspended-account appeal/contact link** — replace generic text on suspended card with link to `/contact?category=support` (or dedicated appeal flow)

---

## ⏸️ Deferred from P1 — Legal/policy decisions (needs counsel / budget)

- [ ] Lawyer review of Terms of Service, Privacy Policy, DMCA policy and `docs/COMPLIANCE.md`
- [ ] Fill in real DMCA designated-agent name/address/email (currently placeholder/on-request)
- [ ] Decide and set `VERIFICATION_APPROVED_RETENTION_DAYS` (currently `0` = keep approved docs indefinitely)
- [ ] Written 2257 / record-keeping process (age verification evidence, consent, retention)
- [ ] Phone OTP verification — intentionally deferred for budget reasons (`phone_verified_at` column ready)
- [ ] Payment gateway / self-serve premium activation — intentionally deferred; premium remains manual audited admin grants

---

## 🟠 P2 — Technical / product

- [ ] **Notifications** (optional email follow-up; Telegram Bot API done):
  - [x] Free Telegram bot alerts for contact messages, reports, verification ready (photo uploaded) and pending ads; metadata-only, escaped
  - [ ] Optional email notifications via SMTP/Resend/SES
  - [x] Daily Telegram digest via scheduler (pending queues + 24h referral signups); no per-photo/comment spam
- [ ] **Video pipeline**: deferred until revenue/critical mass (Bunny Stream paid / worker CPU out of current budget); videos remain unprocessed for now
- [x] **Server-side photo processing (full worker)**: Pillow worker container (DB queue), server EXIF strip/re-encode/perceptual hash, prominent diagonal + corner watermark, processing status polling UI + progress banner/failure state, admin queue only after processed (existing rows backfilled processed)
- [x] **Monitoring/alerts**: uptime, disk space, backup freshness and TLS expiry via `infra/scripts/monitor.sh` + Telegram state alerts; includes `worker` service in compose checks; optional external uptime/Sentry later
- [ ] **Frontend tests in CI** with headless Chromium/Playwright (local Karma now runs headlessly with Chromium; add CI workflow when repo host/CI is chosen)
- [ ] **Referral reward workflow refinement**: admin marker/filter for rewarded referrals (rewards remain manual audited premium grants)
- [x] **Analytics operations**: Umami Cloud configured; extra events added (`search_performed`, `listing_page_change`, `listing_filter_change`, `contact_submitted`, `premium_cta_click`); weekly review template in `docs/ANALYTICS.md`
- [ ] **SEO growth**: submit `sitemap.xml` to Google Search Console + Bing Webmaster Tools; add visible city directory / unique city content as inventory grows

---

## 🟢 P3 — Growth / monetization (zero-budget first)

- [ ] Pick **one beachhead city**; personally onboard 10–20 quality providers
- [ ] Use referral codes + limited "1 week premium after verification" promo (manual/admin-audited, tracked)
- [ ] Create free official X + Telegram accounts; start posting once 5–10 profiles exist; follow group rules, no spam/cold DMs
- [ ] Weekly KPI review:
  - provider signups → first published ad → verified
  - client sessions → ad views → contact reveals → WhatsApp clicks
  - channel attribution via UTM/referral source
- [x] Public "Why Premium" funnel page (`/en|es/why-premium`) + manual audited grants tracking
- [ ] Paid adult-friendly traffic tests only after supply density + tracking are validated (not before)
- [ ] Later: direct featured placements / non-intrusive ad slots

---

## 📌 Notes

- Golden rules: ranking response contract `{ items, total, page, pageSize }` stays stable; media never proxied through API; premium only via server-side audited admin action; guest comments moderated/sanitized; no secrets in code.
- Frontend Karma specs run headless via Chromium (`npm test -- --watch=false`); backend pytest is 75 passing at last check.
