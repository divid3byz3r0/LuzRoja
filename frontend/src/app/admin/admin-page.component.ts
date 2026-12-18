import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container page">
      <p class="eyebrow">Admin</p>
      <h1>Moderation & premium grants</h1>
      <p class="muted lead">Admin actions are server-side and audited. Premium is granted only after private off-platform proof verification.</p>

      <div class="grid">
        <div class="card panel">
          <h2>Premium grants</h2>
          <p class="muted">Grant 7/15/30 days (silver/gold/platinum). Each grant records proof reference and notes.</p>
          <div class="placeholder">Admin auth + grant form will connect to <code>/api/admin/ads/:id/premium-grants</code>.</div>
        </div>
        <div class="card panel">
          <h2>Moderation queue</h2>
          <p class="muted">Review pending comments, media, and ads. Guest comments default to pending.</p>
          <div class="placeholder">Moderation controls coming next.</div>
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
    .placeholder { padding: 0.9rem; border: 1px dashed #3a1a1c; background: rgba(215,38,45,0.06); color: var(--text-muted); border-radius: 6px; }
    code { color: #fff; }
  `,
})
export class AdminPageComponent {}
