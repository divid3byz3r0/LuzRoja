import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { SeoService } from '../../core/services/seo.service';

@Component({
  selector: 'app-legal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container page legal">
      @switch (page()) {
        @case ('terms') {
          <p class="eyebrow" i18n="@@legal.eyebrow">Legal</p>
          <h1 i18n="@@legal.terms.title">Terms of Service</h1>
          <p class="muted" i18n="@@legal.updated">Last updated: December 2026</p>

          <h2 i18n="@@legal.terms.eligibilityTitle">Eligibility</h2>
          <p i18n="@@legal.terms.eligibilityBody">
            You must be at least 18 years old and legally able to enter into these terms to create an account, publish an ad,
            or use any contact features on this platform. By using the service you confirm that all information you provide is accurate.
          </p>

          <h2 i18n="@@legal.terms.accountTitle">Accounts and content</h2>
          <p i18n="@@legal.terms.accountBody">
            You are responsible for activity under your account and for the content you upload or publish. You must own the
            rights to your photos, videos, and text, and you must not upload content depicting minors, non-consensual activity,
            illegal services, or material that infringes the rights of others.
          </p>

          <h2 i18n="@@legal.terms.moderationTitle">Moderation and reporting</h2>
          <p i18n="@@legal.terms.moderationBody">
            We may review, restrict, reject, or remove ads, media, comments, and accounts that violate these terms or applicable law.
            Visitors may report content, and reports are reviewed by moderators. Verification badges reflect the checks we perform
            at a point in time and are not a guarantee of any person's identity or conduct.
          </p>

          <h2 i18n="@@legal.terms.premiumTitle">Premium listings</h2>
          <p i18n="@@legal.terms.premiumBody">
            Premium placement is currently arranged manually with the platform administration. Premium listings are subject to
            moderation rules and expire automatically at the end of the granted period.
          </p>

          <h2 i18n="@@legal.terms.liabilityTitle">Disclaimer and termination</h2>
          <p i18n="@@legal.terms.liabilityBody">
            The service is provided as available without warranties. We may suspend or terminate accounts that breach these terms.
            We are not responsible for arrangements, payments, or interactions made between users off the platform.
          </p>
        }

        @case ('privacy') {
          <p class="eyebrow" i18n="@@legal.eyebrow">Legal</p>
          <h1 i18n="@@legal.privacy.title">Privacy Policy</h1>
          <p class="muted" i18n="@@legal.updated">Last updated: December 2026</p>

          <h2 i18n="@@legal.privacy.collectTitle">Information we collect</h2>
          <p i18n="@@legal.privacy.collectBody">
            We collect the email address and display name from your sign-in method (Google or email/password via Firebase Authentication),
            profile details you choose to add (display name, gender, phone number, physical attributes), your ads,
            gallery media, comments, and any reports you submit.
          </p>

          <h2 i18n="@@legal.privacy.publicTitle">Information shown publicly</h2>
          <p i18n="@@legal.privacy.publicBody">
            Published ads, your chosen display name, gallery media approved by moderators, and your public phone number can be
            seen by visitors after they tap the ad's contact action. Your sign-in email is never published.
          </p>

          <h2 i18n="@@legal.privacy.verificationTitle">Verification documents</h2>
          <p i18n="@@legal.privacy.verificationBody">
            Identity documents and selfies submitted for verification are stored in a private storage zone, accessible only to
            authorized administrators for review. They are never published. Rejected requests are purged according to our retention
            schedule, while a non-image audit record of the decision is kept.
          </p>

          <h2 i18n="@@legal.privacy.cookiesTitle">Cookies and storage</h2>
          <p i18n="@@legal.privacy.cookiesBody">
            We use cookies to remember your language preference and last browsed category, and local browser storage for
            authentication sessions. We do not use advertising trackers.
          </p>

          <h2 i18n="@@legal.privacy.thirdPartyTitle">Service providers</h2>
          <p i18n="@@legal.privacy.thirdPartyBody">
            We rely on Firebase Authentication for sign-in, Bunny.net for media storage and delivery, and hosting on our own
            infrastructure. These providers process data on our behalf to deliver the service.
          </p>

          <h2 i18n="@@legal.privacy.rightsTitle">Your rights and contact</h2>
          <p i18n="@@legal.privacy.rightsBody">
            You may request access to, correction of, or deletion of your personal data using the contact form (category Account deletion)
            or by emailing soporte&#64;luzroja.vip. We verify ownership before processing. Account deletion removes or anonymizes your profile
            data, ads, gallery media and private verification documents; limited audit, security and record-keeping metadata may be retained
            as required by applicable law. See our compliance notes for the current operational procedure.
          </p>
        }

        @default {
          <p class="eyebrow" i18n="@@legal.eyebrow">Legal</p>
          <h1 i18n="@@legal.dmca.title">DMCA &amp; Copyright Policy</h1>
          <p class="muted" i18n="@@legal.updated">Last updated: December 2026</p>

          <h2 i18n="@@legal.dmca.noticeTitle">Filing a takedown notice</h2>
          <p i18n="@@legal.dmca.noticeBody">
            If you believe content on this platform infringes your copyright, send a notice to the designated agent including:
            identification of the copyrighted work, the URL or location of the infringing material, your contact information,
            a statement of good-faith belief that use is unauthorized, a statement under penalty of perjury that the information
            is accurate and you are authorized to act, and your physical or electronic signature.
          </p>

          <h2 i18n="@@legal.dmca.counterTitle">Counter-notices</h2>
          <p i18n="@@legal.dmca.counterBody">
            If your content was removed by mistake or misidentification, you may submit a counter-notice with your contact details,
            identification of the removed material and its previous location, consent to the jurisdiction of the appropriate court,
            and a statement under penalty of perjury.
          </p>

          <h2 i18n="@@legal.dmca.repeatTitle">Repeat infringement</h2>
          <p i18n="@@legal.dmca.repeatBody">
            Accounts that repeatedly receive valid copyright complaints may be suspended or terminated.
          </p>

          <h2 i18n="@@legal.dmca.agentTitle">Designated agent</h2>
          <p i18n="@@legal.dmca.agentBody">
            Send copyright notices through the platform's private support channel; the designated agent's postal address and
            email are provided to rights holders on request. This page is a template and should be reviewed by legal counsel
            before launch.
          </p>
        }
      }
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    .legal { max-width: 820px; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3rem); text-transform: uppercase; }
    h2 { margin: 1.5rem 0 0.5rem; font-size: 1.15rem; }
    p { margin: 0 0 0.75rem; color: var(--text-muted); line-height: 1.65; }
  `,
})
export class LegalPageComponent {
  readonly page = input<string>('terms');
  private readonly seo = inject(SeoService);

  constructor() {
    effect(() => {
      const descriptions: Record<string, string> = {
        terms: $localize`:@@seo.legalTermsDescription:Terms of Service for the Luz Roja platform.`,
        privacy: $localize`:@@seo.legalPrivacyDescription:Privacy Policy for the Luz Roja platform.`,
        dmca: $localize`:@@seo.legalDmcaDescription:Copyright and DMCA policy for the Luz Roja platform.`,
      };
      this.seo.setPage({
        description: descriptions[this.page()] || '',
        robots: 'index,follow',
      });
    });
  }
}
