import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="app-shell">
      <header class="site-header">
        <div class="container header-inner">
          <a class="brand" routerLink="/" aria-label="Luz Roja home">
            <span class="brand-mark" aria-hidden="true"></span>
            <span class="brand-name">Luz Roja</span>
          </a>
          <nav class="main-nav" aria-label="Primary">
            <a routerLink="/" class="nav-link">Listings</a>
            <a routerLink="/dashboard" class="nav-link">Dashboard</a>
            <a routerLink="/admin" class="nav-link">Admin</a>
          </nav>
        </div>
      </header>

      <main>
        <router-outlet />
      </main>

      <footer class="site-footer">
        <div class="container footer-inner">
          <p class="muted">Adult-oriented UGC platform. Moderation and reporting required.</p>
          <p class="muted">© Luz Roja</p>
        </div>
      </footer>
    </div>
  `,
  styles: `
    .app-shell { min-height: 100vh; display: flex; flex-direction: column; }
    .site-header {
      position: sticky; top: 0; z-index: 10;
      background: rgba(10,10,10,0.92);
      border-bottom: 1px solid var(--border);
      backdrop-filter: blur(8px);
    }
    .header-inner {
      min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    }
    .brand { display: inline-flex; align-items: center; gap: 0.75rem; font-weight: 800; letter-spacing: 0.02em; }
    .brand-mark {
      width: 14px; height: 14px; border-radius: 999px; background: var(--accent);
      box-shadow: 0 0 0 4px rgba(215,38,45,0.14), 0 0 24px rgba(215,38,45,0.65);
    }
    .brand-name { font-size: 1.1rem; text-transform: uppercase; }
    .main-nav { display: flex; gap: 1rem; flex-wrap: wrap; }
    .nav-link { color: var(--text-muted); padding: 0.5rem 0; min-height: 44px; display: inline-flex; align-items: center; }
    .nav-link:hover { color: var(--text); }
    main { flex: 1; }
    .site-footer { border-top: 1px solid var(--border); padding: 1.5rem 0 2rem; }
    .footer-inner { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .footer-inner p { margin: 0; font-size: 0.92rem; }
    @media (max-width: 700px) { .header-inner { padding: 0.75rem 0; align-items: flex-start; flex-direction: column; } }
  `,
})
export class AppComponent {}
