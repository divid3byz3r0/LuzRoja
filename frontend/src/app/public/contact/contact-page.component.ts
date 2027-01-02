import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ContactService } from '../../core/services/contact.service';
import { SeoService } from '../../core/services/seo.service';
import { ContactCategory } from '../../core/services/api.types';
import { AnalyticsService } from '../../core/services/analytics.service';

const CATEGORIES: ContactCategory[] = ['premium', 'verification', 'report', 'support', 'account_deletion', 'other'];

@Component({
  selector: 'app-contact-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@contact.eyebrow">Contact</p>
      <h1 i18n="@@contact.title">Contact us</h1>
      <p class="muted lead" i18n="@@contact.lead">
        Questions about premium listings, verification, reports, or the platform? Send us a message or email us directly.
      </p>

      <div class="contact-grid">
        <div class="card panel">
          <h2 i18n="@@contact.formTitle">Send a message</h2>
          @if (sent()) {
            <p class="ok-text" i18n="@@contact.sent">Message sent. We'll get back to you soon.</p>
          }
          <form [formGroup]="contactForm" (ngSubmit)="submit()" novalidate>
            <label for="contact-category" i18n="@@contact.category">Category</label>
            <select id="contact-category" formControlName="category">
              <option value="premium" i18n="@@contact.categoryPremium">Premium listings</option>
              <option value="verification" i18n="@@contact.categoryVerification">Verification</option>
              <option value="report" i18n="@@contact.categoryReport">Report content</option>
              <option value="support" i18n="@@contact.categorySupport">General support</option>
              <option value="account_deletion" i18n="@@contact.categoryAccountDeletion">Account deletion</option>
              <option value="other" i18n="@@contact.categoryOther">Other</option>
            </select>

            <label for="contact-name" i18n="@@contact.name">Your name</label>
            <input id="contact-name" type="text" formControlName="name" autocomplete="name" />
            @if (contactForm.controls.name.invalid && contactForm.controls.name.touched) {
              <p class="error-text" i18n="@@contact.nameError">Name must be 2–120 characters.</p>
            }

            <label for="contact-email" i18n="@@contact.email">Your email</label>
            <input id="contact-email" type="email" formControlName="email" autocomplete="email" />
            @if (contactForm.controls.email.invalid && contactForm.controls.email.touched) {
              <p class="error-text" i18n="@@contact.emailError">Enter a valid email address.</p>
            }

            <label for="contact-message" i18n="@@contact.message">Message</label>
            <textarea id="contact-message" rows="5" maxlength="5000" formControlName="message"></textarea>
            @if (contactForm.controls.message.invalid && contactForm.controls.message.touched) {
              <p class="error-text" i18n="@@contact.messageError">Message must be at least 5 characters.</p>
            }

            @if (error()) {
              <p class="error-text">{{ error() }}</p>
            }
            <button type="submit" class="btn" [disabled]="sending()">
              @if (sending()) {<span i18n="@@contact.sending">Sending...</span>} @else {<span i18n="@@contact.submit">Send message</span>}
            </button>
          </form>
        </div>

        <div class="card panel">
          <h2 i18n="@@contact.directTitle">Email us directly</h2>
          <p class="muted" i18n="@@contact.directBody">
            You can also write to us directly at:
          </p>
          <p class="email-link"><a href="mailto:soporte&#64;luzroja.vip">soporte&#64;luzroja.vip</a></p>
          <p class="muted small" i18n="@@contact.legalNote">
            For legal, privacy, and DMCA matters, see the legal pages in the footer.
          </p>
        </div>
      </div>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 65ch; }
    .contact-grid { display: grid; grid-template-columns: 1.4fr 0.8fr; gap: 1rem; margin-top: 1.5rem; align-items: start; }
    .panel { padding: 1.25rem; }
    .panel h2 { margin: 0 0 0.75rem; font-size: 1.2rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin: 0.75rem 0 0.3rem; }
    input, textarea, select { width: 100%; padding: 0.65rem 0.75rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    button[type='submit'] { margin-top: 1rem; width: 100%; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .email-link { font-size: 1.1rem; font-weight: 700; }
    .email-link a { color: #fff; text-decoration: underline; }
    .small { font-size: 0.82rem; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.9rem; margin: 0.35rem 0 0.75rem; }
    @media (max-width: 820px) { .contact-grid { grid-template-columns: 1fr; } }
  `,
})
export class ContactPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly contactService = inject(ContactService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);

  readonly sending = signal(false);
  readonly sent = signal(false);
  readonly error = signal<string | null>(null);

  readonly contactForm = this.fb.group({
    category: this.fb.control<ContactCategory>('support'),
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    message: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(5000)]],
  });

  constructor() {
    const requested = this.route.snapshot.queryParamMap.get('category') as ContactCategory | null;
    if (requested && CATEGORIES.includes(requested)) {
      this.contactForm.controls.category.setValue(requested);
    }
    this.seo.setPage({
      title: $localize`:@@route.contact:Luz Roja — Contact`,
      description: $localize`:@@seo.contactDescription:Contact the Luz Roja platform administration for premium listings, verification, reports, or support.`,
      robots: 'index,follow',
    });
  }

  submit(): void {
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    this.sent.set(false);
    this.error.set(null);
    const category = this.contactForm.controls.category.value;
    this.contactService.send(this.contactForm.getRawValue()).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(true);
        this.analytics.track('contact_submitted', { category });
        this.contactForm.reset({ category: 'support', name: '', email: '', message: '' });
      },
      error: (err: HttpErrorResponse) => {
        this.sending.set(false);
        this.error.set(
          err.status === 429
            ? $localize`:@@contact.rateLimited:Too many messages. Please try again in a few minutes.`
            : $localize`:@@contact.error:Could not send your message. Please try again or email us directly.`
        );
      },
    });
  }
}
