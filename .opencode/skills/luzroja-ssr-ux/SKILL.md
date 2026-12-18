---
name: LuzRoja SSR UX
description: Use when designing or implementing Angular SSR pages/components for LuzRoja. Applies the black/red/white brand system, accessible contrast, conversion-focused UX, and SSR/performance-safe UI patterns.
---

# LuzRoja SSR UX

Use this skill when building or reviewing LuzRoja frontend UX (public listings, profile pages, dashboard, admin).

## Brand direction

- Mood: noir/editorial, confident, minimal, premium-but-clear.
- Palette:
  - Background: `#0A0A0A` (base), `#141414` / `#1B1B1B` (surfaces)
  - Text: `#FFFFFF` (primary), `#CFCFCF` (secondary), `#9A9A9A` (muted)
  - Accent: `#D7262D` (primary CTA, active states, key decals)
  - Borders/dividers: `#2A2A2A`
- Use red sparingly for emphasis/CTAs/status. Do not use red for long body text.
- Visual motif: old railroad lamppost with red light (subtle hero/empty-state accent, not decorative clutter).
- Prefer existing local asset when available: `assets/railroad-lamppost-red.svg` / `.png`.

## UX principles

- Mobile-first, fast, and obvious.
- One primary CTA per screen.
- Keep flows simple: browse -> view profile -> contact/sign in -> publish/manage ad.
- Trust/safety visible: moderation/reporting cues, clear status labels, no misleading payment UI.
- MVP premium messaging must be explicit: "Premium is granted manually by admin after private verification" (no self-serve checkout).

## Core UI patterns

- **Public listings:** strong card hierarchy (photo, name/title, tier badge, location/services summary, "View profile" CTA), clear filters, pagination.
- **Profile/ad detail:** media gallery first, key facts/services scannable, comments section with moderation notice.
- **Dashboard:** ad status/tier/expiry read-only, simple ad form, media limits visible before upload.
- **Admin:** moderation queues and premium-grant form/audit table; destructive actions require confirmation.

## Accessibility (required)

- WCAG-aware contrast (white on dark surfaces; verify red usage on black).
- Visible keyboard focus states on all interactive controls.
- Semantic HTML landmarks/headings; labels for every form input.
- Inline validation/errors with text (not color only).
- Minimum 44px touch targets.

## Angular SSR/performance rules

- Keep primary content SSR-rendered (no client-only shell for key pages).
- Guard browser-only APIs with `isPlatformBrowser()`; avoid direct `window/document/localStorage` during SSR.
- Prevent layout shift: fixed aspect ratios for images/video thumbnails, reserved space for galleries/cards.
- Lazy-load below-the-fold media; use `@defer` for noncritical widgets.
- Minimize JS/animation on first paint; prefer CSS.
- Use Angular v20/v21 patterns: standalone components, signals, `inject()`, typed reactive forms, native control flow.

## Graphics/assets workflow (fal.ai available)

When a new visual asset is needed (hero image, empty state, icon/illustration, banner):

1. **Check local assets first** (`assets/`), reuse if suitable.
2. **Define the art direction briefly** before generating:
   - subject, composition, mood, palette (black/red/white), "no text" unless requested, output size/aspect ratio.
3. **Use fal.ai to generate** (if connected via MCP/tooling in the environment):
   - pick an image model available in fal.ai
   - provide a concrete prompt and negative constraints (no watermark/text/logos unless needed)
   - export web-ready formats (SVG when vector/illustrative, PNG/WebP for raster)
4. **If fal.ai is not connected in OpenCode, generate manually in fal.ai** using the same prompt spec, then add files to `frontend/src/assets/brand/` (or repo `assets/`) and reference them locally.
5. **Optimize for SSR/web:** compress images, set explicit dimensions, provide alt text, and avoid huge hero images.

### Prompt starter (railroad red-lamp noir)

"Moody cinematic illustration of an old railroad lamppost at night, weathered cast-iron post, vintage lantern housing glowing with deep red light (#D7262D), dark black background (#0A0A0A), subtle fog, white rim light on metal edges, minimal composition, high contrast, noir atmosphere, no text, web hero image"

## Review checklist

- Does it look coherent in black/red/white and feel premium?
- Is the primary CTA obvious on mobile?
- Is content readable/usable without JS-only effects (SSR-safe)?
- Are forms accessible and errors clear?
- Are premium/admin actions clearly server-controlled (no fake self-serve payment flow)?
