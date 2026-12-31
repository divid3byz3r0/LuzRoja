import { Component, LOCALE_ID, PLATFORM_ID, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { setCookie } from './core/services/cookie.util';
import { AuthService } from './core/services/auth.service';
import { UserService } from './core/services/user.service';
import { AnalyticsService } from './core/services/analytics.service';
import { AttributionService } from './core/services/attribution.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="app-shell">
      <header class="site-header">
        <div class="container header-inner">
          <a class="brand" href="/" aria-label="Luz Roja home" i18n-aria-label="@@nav.homeAria">
            <span class="brand-mark" aria-hidden="true"></span>
            <span class="brand-name">Luz Roja</span>
          </a>
          <nav class="main-nav" aria-label="Primary" i18n-aria-label="@@nav.primaryAria">
            <a href="/" class="nav-link" i18n="@@nav.listings">Listings</a>
            @if (!auth.user()) {
              <a routerLink="/login" class="nav-link" i18n="@@nav.signIn">Sign in</a>
            }
            <a routerLink="/dashboard" class="nav-link" i18n="@@nav.dashboard">My Profile</a>
            @if (isAdmin()) {
              <a routerLink="/admin" class="nav-link" i18n="@@nav.admin">Admin</a>
            }
            <button type="button" class="locale-btn" (click)="switchLocale()" [attr.aria-label]="locale.startsWith('es') ? switchToEnglishLabel : switchToSpanishLabel">
              {{ locale.startsWith('es') ? 'EN' : 'ES' }}
            </button>
          </nav>
        </div>
      </header>

      <main>
        <router-outlet />
      </main>

      <footer class="site-footer">
        <div class="container footer-inner">
          <p class="muted" i18n="@@footer.legal">Adult-oriented UGC platform. Moderation and reporting required.</p>
          <nav class="footer-links" aria-label="Legal">
            <a routerLink="/legal/terms" i18n="@@footer.terms">Terms</a>
            <a routerLink="/legal/privacy" i18n="@@footer.privacy">Privacy</a>
            <a routerLink="/legal/dmca" i18n="@@footer.dmca">DMCA</a>
            <a routerLink="/why-premium" i18n="@@footer.whyPremium">Why Premium</a>
            <a routerLink="/how-it-works" i18n="@@footer.howItWorks">How it works</a>
            <a routerLink="/faq" i18n="@@footer.faq">FAQ</a>
            <a routerLink="/contact" i18n="@@footer.contact">Contact</a>
          </nav>
          <p class="muted">© Luz Roja</p>
        </div>
      </footer>
    </div>
  `,
  styles: `
    .app-shell { min-height: 100vh; display: flex; flex-direction: column; }
    .site-header { position: sticky; top: 0; z-index: 10; background: rgba(10,10,10,0.92); border-bottom: 1px solid var(--border); backdrop-filter: blur(8px); }
    .header-inner { min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .brand { display: inline-flex; align-items: center; gap: 0.75rem; font-weight: 800; letter-spacing: 0.02em; }
    .brand-mark { width: 14px; height: 14px; border-radius: 999px; background: var(--accent); box-shadow: 0 0 0 4px rgba(215,38,45,0.14), 0 0 24px rgba(215,38,45,0.65); }
    .brand-name { font-size: 1.1rem; text-transform: uppercase; }
    .main-nav { display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; }
    .nav-link { color: var(--text-muted); padding: 0.5rem 0; min-height: 44px; display: inline-flex; align-items: center; }
    .nav-link:hover { color: var(--text); }
    .locale-btn { background: transparent; border: 1px solid var(--border); color: var(--text); border-radius: 4px; padding: 0.45rem 0.65rem; min-height: 36px; cursor: pointer; font-weight: 700; font-size: 0.8rem; }
    .locale-btn:hover { border-color: var(--accent); }
    main { flex: 1; }
    .site-footer { border-top: 1px solid var(--border); padding: 1.5rem 0 2rem; }
    .footer-inner { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .footer-inner p { margin: 0; font-size: 0.92rem; }
    .footer-links { display: flex; gap: 1rem; align-items: center; }
    .footer-links a { color: var(--text-muted); font-size: 0.9rem; }
    .footer-links a:hover { color: var(--text); }
    @media (max-width: 700px) { .header-inner { padding: 0.75rem 0; align-items: flex-start; flex-direction: column; } }
  `,
})
export class AppComponent {
  readonly locale = inject(LOCALE_ID);
  private readonly platformId = inject(PLATFORM_ID);
  readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  private readonly attribution = inject(AttributionService);
  readonly isAdmin = signal(false);
  readonly switchToEnglishLabel = $localize`:@@locale.switchToEnglish:Switch to English`;
  readonly switchToSpanishLabel = $localize`:@@locale.switchToSpanish:Switch to Spanish`;

  constructor() {
    this.attribution.capture();
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.attribution.capture());

    effect(() => {
      const user = this.auth.user();
      if (!user) {
        this.isAdmin.set(false);
        return;
      }
      const uid = user.uid;
      this.users.getMe().subscribe({
        next: (profile) => {
          if (this.auth.user()?.uid === uid) this.isAdmin.set(profile.is_admin);
        },
        error: () => this.isAdmin.set(false),
      });
    });
  }

  switchLocale(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const target = this.locale.startsWith('es') ? 'en' : 'es';
    setCookie('locale', target);
    this.analytics.track('locale_switch', { locale: target });
    const current = window.location.pathname;
    const stripped = current.replace(/^\/(en|es)(?=\/|$)/, '') || '/';
    const normalized = stripped.startsWith('/') ? stripped : `/${stripped}`;
    window.location.assign(`/${target}${normalized}${window.location.search}`);
  }
}
