# Luz Roja — Analytics & Weekly Review

Umami Cloud is configured in production via `UMAMI_WEBSITE_ID` (injected by the frontend production build only).
Umami auto-tracks SPA pageviews; custom events are sent from `AnalyticsService` (`frontend/src/app/core/services/analytics.service.ts`).

## Custom event reference

| Event | Source | Useful properties | Purpose |
|---|---|---|---|
| `signin_started` | AuthService | `provider` (`google`, `email`, `email_link`) | Login intent |
| `signin_completed` | AuthService | `provider` | Successful login |
| `signup_started` / `signup_completed` | AuthService | `provider` | Provider registration funnel |
| `signup_completed` | AuthService | `provider: email` | Email/password signup |
| `email_link_sent` / `email_link_completed` | AuthService | `provider: email_link` | Passwordless flow |
| `verification_email_sent` | AuthService | `provider: email` | Verification email requested |
| `email_verified` | AuthService | — | Email verification completed |
| `profile_saved` | Dashboard | — | Profile completion/update |
| `media_uploaded` | Dashboard | `type`, `count` | Gallery uploads |
| `verification_requested` | Dashboard | — | Verification funnel |
| `ad_published` / `ad_submitted_review` / `ad_saved` | Dashboard | `status`, `mode` (`create`/`edit`) | Ad publication funnel |
| `contact_reveal` | Ad detail | `ad_id` | Client reveals model contact |
| `whatsapp_contact_click` | Ad detail | `ad_id` | Client clicks WhatsApp contact |
| `share_click` | Ad detail | `channel` (`whatsapp`, `telegram`, `copy_link`), `ad_id` | Profile sharing |
| `ad_share` | Dashboard | `channel`, `ad_id` | Provider shares own ad |
| `referral_copied` / `referral_shared` | Dashboard | `channel` | Provider shares referral link |
| `gallery_media_open` | Ad detail | `ad_id`, `media_type` | Gallery engagement |
| `listing_reveal` | Listings | `ad_id` | Thumbnail reveal (18+) |
| `search_performed` | Listings | `query`, `category`, `country`, `city` | Search demand / terms |
| `listing_page_change` | Listings | `kind` (`page`/`page_size`), `page`, `page_size` | Browsing depth |
| `listing_filter_change` | Listings | `filter` (`category`/`country`/`city`), `value` | Demand by category/location |
| `contact_submitted` | Contact page | `category` | Contact form conversions |
| `premium_cta_click` | Why Premium / Dashboard | `source`, `target` | Premium funnel intent |
| `locale_switch` | App shell | `locale` | Language preference |

Server-side counters also available (admin-only `GET /api/admin/stats`): models total/verified, ads total/published/premium/pending review, total ad views, pending comments/media/verifications, open reports, new contact messages.
`Ad.view_count` increments on public published ad views (`POST /api/ads/{id}/view`); `Model.acquisition` stores first-touch UTM/referrer (`X-Acquisition`) and `Model.referred_by_model_id` tracks referral signups.

## Suggested Umami funnels / segments

1. **Provider activation**
   `signin_started` → `signup_completed` (email) / `signin_completed` (Google) → `profile_saved` → `email_verified` → `verification_requested` → `ad_published` or `ad_submitted_review`
2. **Client contact**
   Pageview on `/ads/*` → `contact_reveal` → `whatsapp_contact_click` / `share_click`
3. **Discovery / demand**
   `search_performed`, `listing_filter_change`, `listing_page_change`, landing pageviews by city/category
4. **Premium intent**
   `/why-premium` pageview → `premium_cta_click` → `contact_submitted` (`category=premium`)

Use UTM parameters on external links (`whatsapp`, `telegram`, `x`, `model_referral`, `provider_share`, `provider_copy`); the backend also records first-touch acquisition on new models.

## Weekly review checklist (10–15 min)

Copy this template to a note each week:

```md
## Luz Roja weekly review — YYYY-Www

### Supply / providers
- New model signups: __ (by channel/source: __)
- Models with verified email: __
- Models verified (manual): __
- Published ads total: __ | New published ads this week: __
- Pending review ads: __ | Pending media: __ | Pending verifications: __
- Referral signups this week: __ | Top referrer code: __

### Demand / clients
- Sessions / visitors: __ (by source)
- Top landing pages/cities: __
- Searches (`search_performed`, top terms): __
- Contact reveals: __ | WhatsApp clicks: __
- Share clicks (WhatsApp/Telegram/copy): __

### Funnel conversion
- Visitor → ad detail → contact reveal: __%
- Contact reveal → WhatsApp click: __%
- Signup → profile saved: __%
- Signup → first published ad: __%
- Signup → email verified: __%

### Google Search Console / Bing
- Impressions / clicks / avg position: __
- Top queries: __
- Pages with impressions but no clicks: __
- Indexing errors/issues: __

### Decisions / actions for next week
- [ ] __
- [ ] __
```

### KPI targets to watch (adjust once traffic grows)
- Supply density: published ads per city (focus one beachhead city)
- Activation: signup → first published ad
- Demand: session → contact reveal → WhatsApp click
- Quality: open reports/contact messages resolved within 48h
- SEO: indexed active city/category pages; non-brand impressions growth
