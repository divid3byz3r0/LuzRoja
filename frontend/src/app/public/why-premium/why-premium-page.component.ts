import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';

interface Benefit {
  id: string;
  title: string;
  body: string;
}

interface Tier {
  id: string;
  name: string;
  note: string;
}

interface Step {
  id: string;
  title: string;
  body: string;
}

@Component({
  selector: 'app-why-premium-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@premiumPage.eyebrow">Premium</p>
      <h1 i18n="@@premiumPage.title">Why Premium?</h1>
      <p class="muted lead" i18n="@@premiumPage.lead">
        Premium ads get higher visibility on Luz Roja. Activation is manual and audited by our admin team — no automatic payment gateway yet.
      </p>

      <div class="benefits-grid">
        @for (benefit of benefits; track benefit.id) {
          <article class="card benefit">
            <h2>{{ benefit.title }}</h2>
            <p class="muted">{{ benefit.body }}</p>
          </article>
        }
      </div>

      <section class="card panel tiers-panel">
        <h2 i18n="@@premiumPage.tiersTitle">Premium tiers</h2>
        <p class="muted" i18n="@@premiumPage.tiersLead">
          Choose a tier and duration when contacting the admin. Tier weight determines how high your ad ranks above free ads.
        </p>
        <div class="tiers">
          @for (tier of tiers; track tier.id; let i = $index) {
            <div class="tier-card" [class.top]="i === 2">
              <span class="tier-rank" aria-hidden="true">{{ i + 1 }}</span>
              <strong>{{ tier.name }}</strong>
              <span class="muted small">{{ tier.note }}</span>
            </div>
          }
        </div>
        <p class="muted small" i18n="@@premiumPage.durations">
          Durations available: 7, 15 or 30 days. If your ad already has active premium, the new grant extends from its current expiry date.
        </p>
      </section>

      <section class="card panel how-panel">
        <h2 i18n="@@premiumPage.howTitle">How to request premium</h2>
        <ol class="steps">
          @for (step of steps; track step.id) {
            <li>
              <strong>{{ step.title }}</strong>
              <p class="muted">{{ step.body }}</p>
            </li>
          }
        </ol>
        <div class="cta-actions">
          <a class="btn" routerLink="/contact" [queryParams]="{ category: 'premium' }" (click)="trackCta('contact')" i18n="@@premiumPage.contactCta">Contact admin for premium</a>
          <a class="btn btn-secondary" routerLink="/dashboard" (click)="trackCta('dashboard')" i18n="@@guide.startCta">Go to My Profile</a>
          <a class="btn btn-secondary" routerLink="/faq" (click)="trackCta('faq')" i18n="@@premiumPage.faqCta">Read FAQ</a>
        </div>
      </section>

      <p class="muted small note" i18n="@@premiumPage.note">
        Premium grants are performed only by platform administrators after off-platform proof verification and are recorded in the admin audit log. Ads must still follow moderation rules and can be rejected or removed if they violate them.
      </p>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 68ch; }
    .benefits-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 0.85rem; margin-top: 1.75rem; }
    .benefit { padding: 1rem 1.1rem; }
    .benefit h2 { margin: 0 0 0.4rem; font-size: 1.05rem; }
    .benefit p { margin: 0; line-height: 1.5; }
    .tiers-panel, .how-panel { margin-top: 1.1rem; padding: 1.25rem; }
    .tiers-panel h2, .how-panel h2 { margin: 0 0 0.5rem; font-size: 1.2rem; }
    .tiers-panel p { margin: 0 0 0.75rem; max-width: 80ch; }
    .tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 0.85rem; }
    .tier-card { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: #0d0d0d; }
    .tier-card.top { border-color: rgba(215,38,45,0.7); background: rgba(215,38,45,0.1); }
    .tier-rank { width: 1.6rem; height: 1.6rem; border-radius: 999px; background: var(--accent); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.78rem; }
    .steps { margin: 0 0 1rem; padding-left: 1.2rem; display: flex; flex-direction: column; gap: 0.55rem; }
    .steps p { margin: 0.15rem 0 0; line-height: 1.5; max-width: 80ch; }
    .cta-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
    .note { margin-top: 1rem; max-width: 85ch; line-height: 1.5; }
    @media (max-width: 640px) { .tiers { grid-template-columns: 1fr; } }
  `,
})
export class WhyPremiumPageComponent {
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);

  readonly benefits: readonly Benefit[] = [
    {
      id: 'ranking',
      title: $localize`:@@premiumPage.b1Title:Higher ranking`,
      body: $localize`:@@premiumPage.b1Body:Premium ads appear above free ads in category and city listings. Ranking weights tier first (Platinum > Gold > Silver > Free), then remaining premium time, engagement and freshness.`,
    },
    {
      id: 'visibility',
      title: $localize`:@@premiumPage.b2Title:More visibility`,
      body: $localize`:@@premiumPage.b2Body:Your ad shows its premium tier badge in listings and on the ad page, making it easier for clients to notice among free profiles.`,
    },
    {
      id: 'expiry',
      title: $localize`:@@premiumPage.b3Title:No 3-day free expiry while premium`,
      body: $localize`:@@premiumPage.b3Body:Free ads expire after 3 days. Premium clears the free expiry for the granted period; when premium ends, the ad starts a fresh 3-day free window.`,
    },
    {
      id: 'audited',
      title: $localize`:@@premiumPage.b4Title:Manual, audited activation`,
      body: $localize`:@@premiumPage.b4Body:Premium is never activated from the frontend. An admin verifies off-platform proof and grants the tier manually; every grant is recorded in the audit log.`,
    },
  ];

  readonly tiers: readonly Tier[] = [
    { id: 'silver', name: $localize`:@@tier.silver:Silver`, note: $localize`:@@premiumPage.silverNote:Entry premium visibility` },
    { id: 'gold', name: $localize`:@@tier.gold:Gold`, note: $localize`:@@premiumPage.goldNote:Strong premium visibility` },
    { id: 'platinum', name: $localize`:@@tier.platinum:Platinum`, note: $localize`:@@premiumPage.platinumNote:Maximum premium visibility` },
  ];

  readonly steps: readonly Step[] = [
    {
      id: 'ad',
      title: $localize`:@@premiumPage.s1Title:1. Publish your ad`,
      body: $localize`:@@premiumPage.s1Body:Create and publish your ad from My Profile. Unverified accounts go to review first; verified accounts publish directly.`,
    },
    {
      id: 'contact',
      title: $localize`:@@premiumPage.s2Title:2. Contact the admin`,
      body: $localize`:@@premiumPage.s2Body:Use the contact form (category Premium) or write to soporte@luzroja.vip. Tell us the ad, tier (Silver/Gold/Platinum) and duration (7/15/30 days) and include your proof reference.`,
    },
    {
      id: 'grant',
      title: $localize`:@@premiumPage.s3Title:3. Admin verifies and grants`,
      body: $localize`:@@premiumPage.s3Body:After verifying the proof off-platform, an admin activates premium manually and records the grant. If the ad already has active premium, the new period extends from its current expiry.`,
    },
  ];

  trackCta(target: 'contact' | 'dashboard' | 'faq'): void {
    this.analytics.track('premium_cta_click', { source: 'why_premium', target });
  }

  constructor() {
    this.seo.setPage({
      title: $localize`:@@route.whyPremium:Luz Roja — Why Premium?`,
      description: $localize`:@@seo.whyPremiumDescription:Why upgrade to premium on Luz Roja: higher ranking, more visibility, longer runway and manual audited activation.`,
      robots: 'index,follow',
    });
  }
}
