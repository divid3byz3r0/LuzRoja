import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container page">
      <p class="eyebrow">Model dashboard</p>
      <h1>Manage your ads</h1>
      <p class="muted lead">Sign in with Firebase (Google/social) to create and manage ads. Premium upgrades are granted manually by admin after private verification.</p>

      <div class="grid">
        <div class="card panel">
          <h2>Your ads</h2>
          <p class="muted">No ads yet. Create your first listing to appear in public rankings.</p>
          <button type="button" class="btn" disabled aria-disabled="true">Create ad (auth wiring next)</button>
        </div>
        <div class="card panel">
          <h2>Premium status</h2>
          <p class="muted">Premium tiers: silver, gold, platinum (7/15/30 days). Activation is server-side only by admin audit action.</p>
          <p class="note">To request premium, contact admin through the private channel configured by the platform.</p>
        </div>
      </div>
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 65ch; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; margin-top: 1.5rem; }
    .panel { padding: 1.25rem; }
    .panel h2 { margin: 0 0 0.5rem; font-size: 1.2rem; }
    .panel p { margin: 0 0 1rem; }
    .note { color: #f2d7d8; border-left: 2px solid var(--accent); padding-left: 0.75rem; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
  `,
})
export class DashboardPageComponent {}
