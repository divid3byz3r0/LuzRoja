import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';

interface GuideStep {
  id: string;
  title: string;
  body: string;
}

interface QuickFact {
  id: string;
  label: string;
  value: string;
}

@Component({
  selector: 'app-how-it-works-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@guide.eyebrow">For models</p>
      <h1 i18n="@@guide.title">How Luz Roja works for models</h1>
      <p class="muted lead" i18n="@@guide.lead">
        Everything you need to create your profile, pass verification, publish your ad and grow with premium and referrals.
      </p>

      <div class="guide-grid">
        <ol class="steps">
          @for (step of steps; track step.id; let i = $index) {
            <li class="card step">
              <span class="step-number" aria-hidden="true">{{ i + 1 }}</span>
              <div>
                <h2>{{ step.title }}</h2>
                <p class="muted">{{ step.body }}</p>
              </div>
            </li>
          }
        </ol>

        <aside class="card facts">
          <h2 i18n="@@guide.quickFacts">Quick facts</h2>
          <dl>
            @for (fact of quickFacts; track fact.id) {
              <div class="fact">
                <dt class="muted small">{{ fact.label }}</dt>
                <dd>{{ fact.value }}</dd>
              </div>
            }
          </dl>
          <div class="guide-actions">
            <a class="btn" routerLink="/dashboard" i18n="@@guide.startCta">Go to My Profile</a>
            <a class="btn btn-secondary" routerLink="/faq" i18n="@@guide.faqCta">Read FAQ</a>
            <a class="btn btn-secondary" routerLink="/contact" [queryParams]="{ category: 'support' }" i18n="@@guide.contactCta">Contact support</a>
          </div>
        </aside>
      </div>

      <div class="card panel rule-note">
        <h2 i18n="@@guide.rulesTitle">Safety and platform rules</h2>
        <p class="muted" i18n="@@guide.rulesBody">
          You must be 18+ and upload only your own content. Minors, non-consensual content, extreme material and illegal services are strictly prohibited and will be removed and reported. Violations can suspend or ban your account.
        </p>
        <p class="muted small legal-links">
          <a routerLink="/legal/terms" i18n="@@footer.terms">Terms</a> ·
          <a routerLink="/legal/privacy" i18n="@@footer.privacy">Privacy</a> ·
          <a routerLink="/legal/dmca" i18n="@@footer.dmca">DMCA</a>
        </p>
      </div>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 68ch; }
    .guide-grid { display: grid; grid-template-columns: 1.5fr 0.9fr; gap: 1.25rem; align-items: start; margin-top: 1.75rem; }
    .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.75rem; counter-reset: none; }
    .step { padding: 1rem 1.1rem; display: flex; gap: 0.9rem; align-items: flex-start; }
    .step-number { flex: 0 0 auto; width: 2rem; height: 2rem; border-radius: 999px; background: var(--accent); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.9rem; }
    .step h2 { margin: 0.1rem 0 0.35rem; font-size: 1.05rem; }
    .step p { margin: 0; line-height: 1.55; }
    .facts { padding: 1.1rem 1.2rem; position: sticky; top: 90px; }
    .facts h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .facts dl { margin: 0 0 1rem; display: flex; flex-direction: column; gap: 0.55rem; }
    .fact dt { margin: 0; }
    .fact dd { margin: 0.1rem 0 0; font-weight: 700; font-size: 0.92rem; }
    .guide-actions { display: flex; flex-direction: column; gap: 0.5rem; }
    .guide-actions .btn { width: 100%; }
    .rule-note { margin-top: 1.25rem; padding: 1.15rem 1.25rem; }
    .rule-note h2 { margin: 0 0 0.5rem; font-size: 1.15rem; }
    .rule-note p { margin: 0 0 0.6rem; max-width: 85ch; line-height: 1.55; }
    .legal-links a { color: var(--text); text-decoration: underline; }
    @media (max-width: 900px) { .guide-grid { grid-template-columns: 1fr; } .facts { position: static; } }
  `,
})
export class HowItWorksPageComponent {
  private readonly seo = inject(SeoService);

  readonly steps: readonly GuideStep[] = [
    {
      id: 'signin',
      title: $localize`:@@guide.step1Title:1. Sign in or create an account`,
      body: $localize`:@@guide.step1Body:Use Google or your email and password to access My Profile. If you sign up with email and password, verify your email from the dashboard banner before uploading media, requesting verification or publishing ads. Your sign-in email stays private; add a public display name for clients.`,
    },
    {
      id: 'profile',
      title: $localize`:@@guide.step2Title:2. Complete your profile`,
      body: $localize`:@@guide.step2Body:Display name and phone / WhatsApp are required. You can also add your category, height (100–250 cm), hair color and eye color. Your sign-in email stays private; your phone is only revealed when a client taps Contact model.`,
    },
    {
      id: 'gallery',
      title: $localize`:@@guide.step3Title:3. Upload your gallery`,
      body: $localize`:@@guide.step3Body:Upload up to 12 photos (max 10 MB each) and 2 videos (max 30 seconds each). Photos are processed in your browser to strip metadata and add a Luz Roja watermark. New media is moderated before appearing publicly.`,
    },
    {
      id: 'verification',
      title: $localize`:@@guide.step4Title:4. Get verified`,
      body: $localize`:@@guide.step4Body:Request verification in My Profile to receive a reference code. Write it on paper, take a photo holding it and upload it. The photo with the code is required but your face is optional; legal ID is optional for now. Documents are stored privately. Verified models publish directly; unverified ads go to review.`,
    },
    {
      id: 'publish',
      title: $localize`:@@guide.step5Title:5. Create and publish your ad`,
      body: $localize`:@@guide.step5Body:Add title, description, services, country and city, then choose Published. Free ads stay live for 3 days; republishing an expired or paused ad starts a fresh 3-day window.`,
    },
    {
      id: 'grow',
      title: $localize`:@@guide.step6Title:6. Grow with premium and referrals`,
      body: $localize`:@@guide.step6Body:Premium tiers (silver, gold, platinum for 7, 15 or 30 days) are requested through the contact form or soporte@luzroja.vip and granted manually by an admin. Share your ad and your referral link: signups using your code are tracked in My Profile, and referral rewards are approved by the admin.`,
    },
    {
      id: 'rules',
      title: $localize`:@@guide.step7Title:7. Follow the rules`,
      body: $localize`:@@guide.step7Body:You must be 18+ and upload only your own content. Third-party, non-consensual, extreme or illegal material is prohibited. Use the Report button if you see abuse.`,
    },
  ];

  readonly quickFacts: readonly QuickFact[] = [
    { id: 'free', label: $localize`:@@guide.factFreeLabel:Free ads`, value: $localize`:@@guide.factFreeValue:3 days per publication` },
    { id: 'premium', label: $localize`:@@guide.factPremiumLabel:Premium`, value: $localize`:@@guide.factPremiumValue:Silver / Gold / Platinum · 7, 15 or 30 days` },
    { id: 'photos', label: $localize`:@@guide.factPhotosLabel:Photos`, value: $localize`:@@guide.factPhotosValue:Up to 12 · max 10 MB each` },
    { id: 'videos', label: $localize`:@@guide.factVideosLabel:Videos`, value: $localize`:@@guide.factVideosValue:Up to 2 · max 30 seconds each` },
    { id: 'verify', label: $localize`:@@guide.factVerifyLabel:Verification`, value: $localize`:@@guide.factVerifyValue:Photo with code required · face and ID optional` },
    { id: 'referral', label: $localize`:@@guide.factReferralLabel:Referrals`, value: $localize`:@@guide.factReferralValue:Extra premium week for verified referrals` },
  ];

  constructor() {
    this.seo.setPage({
      title: $localize`:@@route.howItWorks:Luz Roja — How it works for models`,
      description: $localize`:@@seo.howItWorksDescription:Guide for models on Luz Roja: profile setup, gallery limits, verification, free ads, premium and referral codes.`,
      robots: 'index,follow',
    });
  }
}
