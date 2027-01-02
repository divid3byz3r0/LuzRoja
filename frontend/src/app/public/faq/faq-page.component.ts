import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

@Component({
  selector: 'app-faq-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@faq.eyebrow">Help</p>
      <h1 i18n="@@faq.title">Frequently asked questions</h1>
      <p class="muted lead" i18n="@@faq.lead">
        Answers for clients and models about Luz Roja, verification, publishing, media, premium and referrals. 18+ only.
      </p>

      <section class="faq-section" aria-labelledby="faq-clients">
        <h2 id="faq-clients" i18n="@@faq.clientsTitle">For clients</h2>
        <div class="faq-list">
          @for (item of clientFaqs; track item.id) {
            <details class="card faq-item">
              <summary>{{ item.question }}</summary>
              <p class="muted">{{ item.answer }}</p>
            </details>
          }
        </div>
      </section>

      <section class="faq-section" aria-labelledby="faq-models">
        <h2 id="faq-models" i18n="@@faq.modelsTitle">For models</h2>
        <div class="faq-list">
          @for (item of modelFaqs; track item.id) {
            <details class="card faq-item">
              <summary>{{ item.question }}</summary>
              <p class="muted">{{ item.answer }}</p>
            </details>
          }
        </div>
      </section>

      <div class="card panel help-cta">
        <h2 i18n="@@faq.helpTitle">Still need help?</h2>
        <p class="muted" i18n="@@faq.helpBody">Send us a message or email soporte&#64;luzroja.vip.</p>
        <div class="cta-actions">
          <a class="btn" routerLink="/contact" [queryParams]="{ category: 'support' }" i18n="@@faq.contactCta">Contact support</a>
          <a class="btn btn-secondary" routerLink="/how-it-works" i18n="@@faq.modelGuideCta">Model guide</a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 68ch; }
    .faq-section { margin-top: 2rem; }
    .faq-section h2 { margin: 0 0 0.75rem; font-size: 1.25rem; }
    .faq-list { display: flex; flex-direction: column; gap: 0.6rem; }
    .faq-item { padding: 0.85rem 1rem; }
    .faq-item summary { cursor: pointer; font-weight: 700; line-height: 1.4; }
    .faq-item p { margin: 0.65rem 0 0; line-height: 1.55; max-width: 80ch; }
    .help-cta { margin-top: 2rem; padding: 1.25rem; }
    .help-cta h2 { margin: 0 0 0.4rem; font-size: 1.2rem; }
    .help-cta p { margin: 0 0 0.85rem; }
    .cta-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
  `,
})
export class FaqPageComponent {
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly clientFaqs: readonly FaqItem[] = [
    {
      id: 'what-is-luz-roja',
      question: $localize`:@@faq.q.whatIs:Q: What is Luz Roja?`,
      answer: $localize`:@@faq.a.whatIs:A: Luz Roja is a moderated classifieds platform for adult profiles (18+). Visitors can browse published profiles by category and city. Models can publish free ads and optionally request premium placement.`,
    },
    {
      id: 'is-it-free',
      question: $localize`:@@faq.q.free:Q: Is it free to use?`,
      answer: $localize`:@@faq.a.free:A: Browsing listings and revealing contact details is free. Models can publish free ads that stay live for 3 days; premium placements are optional and arranged with the administration.`,
    },
    {
      id: 'how-contact',
      question: $localize`:@@faq.q.contact:Q: How do I contact a model?`,
      answer: $localize`:@@faq.a.contact:A: Open a published profile and tap "Contact model". The phone number is revealed on demand and rate-limited, and is never embedded in listing HTML. A WhatsApp shortcut is also shown.`,
    },
    {
      id: 'report-content',
      question: $localize`:@@faq.q.report:Q: How do I report content?`,
      answer: $localize`:@@faq.a.report:A: Use the Report button on an ad or comment. Reports are reviewed by moderators. If someone is in immediate danger, contact local emergency services first.`,
    },
    {
      id: 'verification-for-clients',
      question: $localize`:@@faq.q.verified:Q: What does the Verified badge mean?`,
      answer: $localize`:@@faq.a.verified:A: Verified models completed our manual identity/age review with a photo holding their reference code. Legal ID is optional for now, and verification is a point-in-time check, not a guarantee of future conduct.`,
    },
    {
      id: 'blurred-images',
      question: $localize`:@@faq.q.blur:Q: Why are gallery previews blurred?`,
      answer: $localize`:@@faq.a.blur:A: Public previews are blurred by default as a discretion measure for adult content. Click a thumbnail to reveal it or open the full gallery viewer. All content is strictly 18+.`,
    },
  ];

  readonly modelFaqs: readonly FaqItem[] = [
    {
      id: 'publish-first-ad',
      question: $localize`:@@faq.q.publish:Q: How do I create my profile and publish an ad?`,
      answer: $localize`:@@faq.a.publish:A: Sign in with Google or create an account with email and password. Verify your email address from the dashboard banner before uploading media, requesting verification or publishing. Complete your profile (display name and phone number are required), upload gallery media, then create an ad with title, description, services, country and city and set it to Published. Unverified accounts go to review first; verified accounts publish directly.`,
    },
    {
      id: 'media-limits',
      question: $localize`:@@faq.q.media:Q: What are the media limits?`,
      answer: $localize`:@@faq.a.media:A: One gallery is shared across all your ads: up to 12 photos (max 10 MB each) and 2 videos (max 30 seconds each). New media starts pending review and only approved media appears publicly.`,
    },
    {
      id: 'free-expiry',
      question: $localize`:@@faq.q.expiry:Q: How long do free ads stay published?`,
      answer: $localize`:@@faq.a.expiry:A: Published free ads expire after 3 days. Editing and republishing an expired or paused ad starts a fresh 3-day window. Premium ads ignore the free expiry; when premium ends, the ad receives a fresh 3-day free window.`,
    },
    {
      id: 'premium',
      question: $localize`:@@faq.q.premium:Q: How does premium work?`,
      answer: $localize`:@@faq.a.premium:A: Premium tiers are silver, gold and platinum for 7, 15 or 30 days. There is no automatic payment gateway: request premium through the contact form or soporte@luzroja.vip, and an admin grants it manually after verification. Premium ads rank higher and each grant is audited.`,
    },
    {
      id: 'verification-for-models',
      question: $localize`:@@faq.q.verification:Q: How do I get verified?`,
      answer: $localize`:@@faq.a.verification:A: Verify your email address first. Then, in My Profile, request verification to receive a reference code. Write the code on paper, take a photo holding it and upload it. The photo with the code is required but your face is optional; legal ID is optional for now. Documents stay private and admins never publish them.`,
    },
    {
      id: 'referrals',
      question: $localize`:@@faq.q.referrals:Q: How do referral codes work?`,
      answer: $localize`:@@faq.a.referrals:A: Every model gets a referral code and link in My Profile. When another model signs up using your link and completes verification, their account is linked to yours. Contact the admin to claim your referral reward, subject to verification and approval.`,
    },
    {
      id: 'delete-account',
      question: $localize`:@@faq.q.deleteAccount:Q: How do I request deletion of my account and data?`,
      answer: $localize`:@@faq.a.deleteAccount:A: Send a request through the contact form with category "Account deletion" or email soporte@luzroja.vip. After verifying ownership, we delete or anonymize your profile, ads, gallery media and private verification documents, and remove the sign-in identity. Limited audit, security and record-keeping metadata may be retained as required by law.`,
    },
  ];

  constructor() {
    this.seo.setPage({
      title: $localize`:@@route.faq:Luz Roja — FAQ`,
      description: $localize`:@@seo.faqDescription:Answers about Luz Roja for clients and models: verification, publishing ads, media limits, premium and referral codes.`,
      robots: 'index,follow',
    });
    this.injectFaqJsonLd();
  }

  private injectFaqJsonLd(): void {
    const existing = this.document.getElementById('faq-jsonld');
    if (existing) existing.remove();
    const items = [...this.clientFaqs, ...this.modelFaqs];
    const script = this.document.createElement('script');
    script.id = 'faq-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: items.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    });
    this.document.head.appendChild(script);
    this.destroyRef.onDestroy(() => script.remove());
  }
}
