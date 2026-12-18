import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { AdsService } from '../../core/services/ads.service';
import { Ad } from '../../core/services/api.types';

@Component({
  selector: 'app-listings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">Premium visibility. Private control.</p>
          <h1>Find profiles with presence.</h1>
          <p class="muted hero-lead">
            Luz Roja is a classifieds platform where models publish free or premium ads.
            Premium listings rank higher and are activated manually by admin after private verification.
          </p>
          <div class="hero-actions">
            <a class="btn" href="#listings">Browse listings</a>
            <a class="btn btn-secondary" href="/dashboard">Publish an ad</a>
          </div>
          <p class="muted trust-note">Moderated UGC • Reporting available • Server-side premium control</p>
        </div>
        <div class="hero-media card" aria-hidden="true">
          <div class="lamp-glow"></div>
          <div class="lamp-copy">
            <span class="lamp-label">Luz Roja</span>
            <p>Black night. Red signal.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="container section" id="listings">
      <div class="section-head">
        <div>
          <p class="eyebrow">Listings</p>
          <h2>Ranked profiles</h2>
        </div>
        <p class="muted">Premium tiers appear first. Expired premium is demoted automatically.</p>
      </div>

      @if (loading()) {
        <div class="state card">Loading listings...</div>
      } @else if (error()) {
        <div class="state card error">
          <strong>Could not load listings.</strong>
          <p class="muted">{{ error() }}</p>
        </div>
      } @else if (ads().length === 0) {
        <div class="state card">
          <strong>No listings yet.</strong>
          <p class="muted">Published ads will appear here, ranked by tier, freshness, and engagement.</p>
        </div>
      } @else {
        <div class="grid">
          @for (ad of ads(); track ad.id) {
            <article class="card listing-card">
              <div class="media-placeholder">
                <span class="tier" [class.premium]="ad.tier !== 'free'">{{ ad.tier }}</span>
              </div>
              <div class="listing-body">
                <h3>{{ ad.title }}</h3>
                <p class="muted desc">{{ ad.description || 'No description provided.' }}</p>
                <div class="meta">
                  <span>{{ ad.status }}</span>
                  <span>{{ ad.view_count }} views</span>
                </div>
                <button type="button" class="btn btn-secondary view-btn" [attr.aria-label]="'View profile for ' + ad.title">
                  View profile
                </button>
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .hero { padding: 3.5rem 0 2rem; border-bottom: 1px solid var(--border); background: radial-gradient(ellipse at 70% 20%, rgba(215,38,45,0.18), transparent 45%); }
    .hero-grid { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 2rem; align-items: stretch; }
    h1 { font-size: clamp(2rem, 6vw, 4.2rem); line-height: 0.95; margin: 0.5rem 0 1rem; max-width: 10ch; text-transform: uppercase; }
    h2 { margin: 0.4rem 0 0; font-size: clamp(1.5rem, 3vw, 2.2rem); }
    .hero-lead { max-width: 60ch; font-size: 1.05rem; }
    .hero-actions { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 1.5rem 0 1rem; }
    .trust-note { font-size: 0.9rem; }
    .hero-media {
      min-height: 320px; position: relative; overflow: hidden;
      background: linear-gradient(180deg, #101010, #0a0a0a);
      display: flex; align-items: end; padding: 1.5rem;
    }
    .lamp-glow {
      position: absolute; width: 220px; height: 220px; right: 18%; top: 12%;
      background: radial-gradient(circle, rgba(255,90,90,0.7) 0%, rgba(215,38,45,0.35) 25%, rgba(215,38,45,0.0) 70%);
      filter: blur(6px);
    }
    .lamp-copy { position: relative; border-left: 2px solid var(--accent); padding-left: 1rem; }
    .lamp-label { color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.8rem; }
    .lamp-copy p { margin: 0.25rem 0 0; font-size: 1.4rem; font-weight: 700; max-width: 10ch; }
    .section { padding: 2rem 0 3rem; }
    .section-head { display: flex; justify-content: space-between; gap: 1rem; align-items: end; margin-bottom: 1.25rem; flex-wrap: wrap; }
    .section-head p { margin: 0; }
    .state { padding: 1.25rem; }
    .state p { margin: 0.5rem 0 0; }
    .error { border-color: rgba(215,38,45,0.5); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
    .listing-card { overflow: hidden; display: flex; flex-direction: column; }
    .media-placeholder {
      aspect-ratio: 4 / 5; background: linear-gradient(180deg, #1f1f1f, #121212);
      border-bottom: 1px solid var(--border); position: relative;
    }
    .tier {
      position: absolute; top: 0.75rem; left: 0.75rem;
      padding: 0.3rem 0.55rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.08em; background: #111; border: 1px solid var(--border); color: var(--text-muted);
    }
    .tier.premium { color: #fff; border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); }
    .listing-body { padding: 1rem; display: flex; flex-direction: column; gap: 0.65rem; }
    .listing-body h3 { margin: 0; font-size: 1.1rem; }
    .desc { margin: 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; min-height: 3.2em; }
    .meta { display: flex; gap: 0.75rem; color: var(--text-dim); font-size: 0.85rem; text-transform: capitalize; }
    .view-btn { margin-top: auto; width: 100%; }
    @media (max-width: 900px) { .hero-grid { grid-template-columns: 1fr; } .hero-media { min-height: 240px; } }
  `,
})
export class ListingsPageComponent {
  private readonly adsService = inject(AdsService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly ads = signal<Ad[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    // Load on server and client; backend URL must be reachable in the environment.
    this.adsService.getRankedAds({ page: 1, pageSize: 12, status: 'published' }).subscribe({
      next: (res) => {
        this.ads.set(res.items ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(
          isPlatformBrowser(this.platformId)
            ? 'The API may be offline. Start the backend and try again.'
            : 'Listings are unavailable during server render.'
        );
      },
    });
  }
}
