# Compliance & Trust Operations (Template)

> This document is an operational template, not legal advice. Have counsel in your
> target jurisdictions review these policies before launch.

## Age verification & record-keeping

- **18+ only:** registration is through Firebase Auth (Google/social). Models must
  complete manual verification before ads publish directly; unverified models' ads
  go to `pending_review`.
- **Verification evidence:** a photo holding the handwritten one-time reference
  code (face optional) is required; legal ID is optional for now. Files are uploaded
  to a dedicated **private** Bunny Storage zone (S3 presigned PUT) and never placed
  in a public pull zone.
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

## Account deletion / data-rights process

This is the operational procedure for access, correction, deletion and appeal requests.

1. **Intake:** the model submits the public contact form (`/en|es/contact`, category
   **Account deletion**) or emails `soporte@luzroja.vip` from their account email.
   Requests are visible in Admin → Contact messages (and trigger the Telegram
   `🗑️ Account deletion request` alert). Suspended models can appeal via the contact
   form (`category=support`) link shown on the suspended card or the support email.
2. **Verify ownership:** confirm the request matches the account email / signed-in
   model (Firebase UID + email). Do not process from a third party or unverified address.
   Use the admin notes to record the contact request reference.
3. **Process the deletion** (admin-only; never from the frontend):
   - CLI inside the backend container:
     ```bash
     flask --app app delete-account user@example.com        --confirm-email user@example.com        --reference "contact-message-id-or-note"        --admin-email your-admin@example.com
     ```
   - or admin API: `POST /api/admin/models/{model_id}/delete-account` with
     `{ "confirm_email": "user@example.com", "request_reference": "..." }`
     (admin session required; admins must be demoted before deletion).
   The operation:
   - deletes the Firebase Auth user (sign-in identity removed);
   - deletes all media objects from Bunny public storage (processed photos, thumbnails)
     and deletes media/ads/comment replies/premium grants;
   - purges private verification documents (IDs/selfies) and clears their storage refs;
   - detaches referred models (`referred_by_model_id = NULL`) and rotates the old
     referral code;
   - anonymizes the `models` row to a tombstone: `account_status='deleted'`,
     `display_name='Deleted account'`, placeholder `deleted-<id>@deleted.invalid`
     email, phone/physical/acquisition cleared; original `firebase_uid` is kept only
     so still-valid old tokens are blocked (`403`);
   - keeps minimal non-image audit/record-keeping metadata: verification request
     rows (with document refs cleared), `verified_at`/`age_verified_at` dates,
     admin audit log (`model.deleted` with request reference and counts), and existing
     moderation/audit records.
   - The admin audit entry records `model.deleted` with request reference and counts.
4. **Respond** to the requester confirming completion (use support email; do not
   include retained internal-only metadata).
5. **Backups:** local/offsite database backups rotate per retention; deleted/anonymized
   rows disappear as backups expire. If a legal hold applies, document it and consult
   counsel before deleting the tombstone/audit metadata.
6. **Timeline:** target response and completion within 30 days (or shorter if required
   by applicable law; confirm with counsel). Access/correction requests: provide/update
   the copy of profile data visible in the account/admin panel; use the same verification
   of ownership.

## Suspended accounts / appeals

- Suspended accounts cannot use authenticated APIs (403) and their public content is hidden.
- The dashboard suspended card links to the contact form (`/contact?category=support`)
  and `soporte@luzroja.vip` for appeals.
- Admin suspend/reactivate actions are audited (`model.suspended` / `model.reactivated`).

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
