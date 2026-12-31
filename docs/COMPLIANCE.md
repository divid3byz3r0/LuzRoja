# Compliance & Trust Operations (Template)

> This document is an operational template, not legal advice. Have counsel in your
> target jurisdictions review these policies before launch.

## Age verification & record-keeping

- **18+ only:** registration is through Firebase Auth (Google/social). Models must
  complete manual verification before ads publish directly; unverified models' ads
  go to `pending_review`.
- **Verification evidence:** legal ID photo + selfie holding the one-time reference
  code, uploaded to a dedicated **private** Bunny Storage zone (S3 presigned PUT).
  Files are never placed in a public pull zone.
- **Admin review:** moderators compare ID/selfie to public gallery and approve/reject.
  Decisions are recorded on `verification_requests` and `admin_audit_log`; every
  admin document preview adds `verification.document_viewed`.
- **Record-keeping hooks:** `models.verified_at` and `models.age_verified_at` record
  approval dates; `verification_requests.expires_at`/`kind` support re-verification.
  Maintain any 2257-style records required in your jurisdiction per counsel advice.
- **Retention:**
  - Rejected requests: documents deleted from private storage after
    `VERIFICATION_REJECTED_RETENTION_DAYS` (default 30); refs cleared; decision
    metadata kept.
  - Approved requests: kept while account is active by default
    (`VERIFICATION_APPROVED_RETENTION_DAYS=0`). Set a positive retention period if
    counsel/CMP advises; the scheduler purges documents after that period.
  - Manual purge: `POST /api/admin/verification-requests/{id}/purge-documents`
    (audited as `verification.documents_purged`).
  - Deleting a document removes the Bunny object and clears `id_document_ref`/`selfie_ref`.

## Content moderation & reporting

- Ads: unverified accounts' published ads enter `pending_review`; admins publish/draft.
- Media: new gallery uploads start `pending`; public listings/gallery only show
  `approved` media. Admins approve/reject from the admin panel (`media.*` audit).
- Comments: guests are rate-limited and stored `pending`; admins approve/reject.
  Sanitization strips all HTML (`bleach`, no tags allowed).
- Reports: guests/models can report ads and comments (`POST /api/reports/`, rate-limited).
  Admins review under Reports (`report.resolved`/`report.dismissed` audit).
- Perceptual hash column exists on media for future duplicate detection.

## Privacy & data handling

- Sign-in email is private; the only public contact field is the phone/WhatsApp number,
  revealed only via the ad's contact endpoint (published ads, rate-limited).
- Verification documents are private, short-lived presigned admin GET links (5 min),
  access logged.
- Cookies: `locale`, `preferred_category`. Local storage: Firebase session.
- Rate limiting: Flask-Limiter; configure `RATELIMIT_STORAGE_URI=redis://...` in
  multi-worker/production deployments.
- Legal pages: `/en/legal/terms`, `/en/legal/privacy`, `/en/legal/dmca` (and `/es/`).

## Launch checklist (deployment stage)

- [ ] Legal counsel review of Terms, Privacy, DMCA and 2257/record-keeping obligations
- [ ] Confirm approved-document retention days and privacy policy wording
- [ ] Production domain/TLS, secrets, backups, monitoring, Redis rate-limit storage
- [ ] Designated DMCA agent contact info filled in on legal page
- [ ] Optional: phone OTP verification, SMS/email notifications, advanced media pipeline
