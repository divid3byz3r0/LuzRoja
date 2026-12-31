import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SeoService } from '../../core/services/seo.service';
import { AuthPanelComponent } from '../../shared/auth-panel/auth-panel.component';

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthPanelComponent],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@login.eyebrow">Account</p>
      <h1 i18n="@@login.title">Sign in or create an account</h1>
      <p class="muted lead" i18n="@@login.lead">
        Use your email and password, continue with Google, or request a one-time email sign-in link. Your sign-in email stays private and is never shown publicly.
      </p>
      <div class="card panel auth-card">
        <app-auth-panel />
      </div>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 65ch; }
    .auth-card { max-width: 460px; margin-top: 1.5rem; padding: 1.25rem; }
  `,
})
export class LoginPageComponent {
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPage({
      title: $localize`:@@route.login:Luz Roja — Sign in`,
      description: $localize`:@@seo.loginDescription:Sign in or create a Luz Roja account with email and password, Google, or a one-time email link.`,
      robots: 'noindex,follow',
    });
  }
}
