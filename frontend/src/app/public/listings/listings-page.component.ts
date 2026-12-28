import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdsService } from '../../core/services/ads.service';
import { LocationsService } from '../../core/services/locations.service';
import { LabelsService } from '../../core/services/labels.service';
import { Ad, AdCategory, LocationCity, LocationCountry } from '../../core/services/api.types';
import { setCookie } from '../../core/services/cookie.util';

const CATEGORY_PATHS: Record<AdCategory, string> = { female: 'women', male: 'men', trans: 'trans' };

@Component({
  selector: 'app-listings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow" i18n="@@home.heroEyebrow">Premium visibility. Private control.</p>
          <h1 i18n="@@home.heroTitle">Find profiles with presence.</h1>
          <p class="muted hero-lead" i18n="@@home.heroLead">
            Luz Roja is a classifieds platform where models publish free or premium ads.
            Premium listings rank higher and are activated manually by admin after private verification.
          </p>
          <div class="hero-actions">
            <a class="btn" href="#listings" i18n="@@home.browseListings">Browse listings</a>
            <a class="btn btn-secondary" href="/dashboard" i18n="@@home.publishAd">Publish an ad</a>
          </div>
          <p class="muted trust-note" i18n="@@home.trustNote">Moderated UGC • Reporting available • Server-side premium control</p>
        </div>
        <div class="hero-media card" aria-hidden="true">
          <div class="lamp-glow"></div>
          <div class="lamp-copy">
            <span class="lamp-label">Luz Roja</span>
            <p i18n="@@home.lampTagline">Black night. Red signal.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="container section" id="listings">
      <div class="section-head">
        <div>
          <p class="eyebrow" i18n="@@listings.eyebrow">Listings</p>
          <h2 i18n="@@listings.title">Ranked profiles</h2>
        </div>
        <p class="muted" i18n="@@listings.subtitle">Premium tiers appear first. Expired premium is demoted automatically.</p>
      </div>

      <div class="category-bar" role="tablist" aria-label="Category" i18n-aria-label="@@listings.categoryTabs">
        <button
          type="button"
          role="tab"
          class="category-tab"
          [class.active]="category() === 'female'"
          [attr.aria-selected]="category() === 'female'"
          (click)="selectCategory('female')"
          i18n="@@listingsCategory.female"
        >
          Women
        </button>
        <button
          type="button"
          role="tab"
          class="category-tab"
          [class.active]="category() === 'male'"
          [attr.aria-selected]="category() === 'male'"
          (click)="selectCategory('male')"
          i18n="@@listingsCategory.male"
        >
          Men
        </button>
        <button
          type="button"
          role="tab"
          class="category-tab"
          [class.active]="category() === 'trans'"
          [attr.aria-selected]="category() === 'trans'"
          (click)="selectCategory('trans')"
          i18n="@@listingsCategory.trans"
        >
          Trans
        </button>
      </div>

      <div class="filters card">
        <label for="filter-country" i18n="@@filters.country">Country</label>
        <select id="filter-country" [value]="country()" (change)="onCountryChange($any($event.target).value)">
          <option value="" i18n="@@filters.allCountries">All countries</option>
          @for (c of countries(); track c.code) {
            <option [value]="c.code">{{ localized(c) }}</option>
          }
        </select>

        <label for="filter-city" i18n="@@filters.city">City</label>
        <select id="filter-city" [value]="city()" (change)="onCityChange($any($event.target).value)">
          <option value="" i18n="@@filters.allCities">All cities</option>
          @for (ct of cities(); track ct.slug) {
            <option [value]="ct.slug">{{ localized(ct) }}</option>
          }
        </select>

        <label for="filter-service" i18n="@@filters.service">Service</label>
        <input id="filter-service" type="text" [value]="service()" (change)="onServiceChange($any($event.target).value)" />

        <label for="filter-height-min" i18n="@@filters.heightMin">Min height (cm)</label>
        <input id="filter-height-min" type="number" min="100" max="250" [value]="heightMin() ?? ''" (change)="onHeightChange('min', $any($event.target).value)" />

        <label for="filter-height-max" i18n="@@filters.heightMax">Max height (cm)</label>
        <input id="filter-height-max" type="number" min="100" max="250" [value]="heightMax() ?? ''" (change)="onHeightChange('max', $any($event.target).value)" />
      </div>

      @if (loading()) {
        <div class="state card" i18n="@@listings.loading">Loading listings...</div>
      } @else if (error()) {
        <div class="state card error">
          <strong i18n="@@listings.errorTitle">Could not load listings.</strong>
          <p class="muted">{{ error() }}</p>
        </div>
      } @else if (ads().length === 0) {
        <div class="state card">
          <strong i18n="@@listings.emptyTitle">No listings yet.</strong>
          <p class="muted" i18n="@@listings.emptyBody">Published ads will appear here, ranked by tier, freshness, and engagement.</p>
        </div>
      } @else {
        <div class="grid">
          @for (ad of ads(); track ad.id) {
            <article class="card listing-card">
              @if (ad.cover_image_url) {
                <div class="listing-media">
                  <img [src]="ad.cover_image_url" [alt]="ad.title" loading="lazy" />
                  <span class="tier" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                  @if (ad.verified) {
                    <span class="verified-badge" i18n="@@listings.verified">Verified</span>
                  }
                </div>
              }
              <div class="listing-body">
                @if (!ad.cover_image_url) {
                  <div class="card-badges">
                    <span class="tier-inline" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                    @if (ad.verified) {
                      <span class="verified-inline" i18n="@@listings.verified">Verified</span>
                    }
                  </div>
                }
                <h3>{{ ad.title }}</h3>
                @if (ad.description) {
                  <p class="muted desc">{{ ad.description }}</p>
                } @else {
                  <p class="muted desc" i18n="@@listings.noDescription">No description provided.</p>
                }
                @if (ad.city_name) {
                  <p class="location">{{ ad.city_name }}@if (ad.country_name) {, {{ ad.country_name }}}</p>
                }
                <div class="meta">
                  <span>{{ labels.adStatus(ad.status) }}</span>
                  <span i18n="@@listings.views">{{ ad.view_count }} views</span>
                </div>
                <a class="btn btn-secondary view-btn" [routerLink]="['/ads', ad.id]" aria-label="View profile" i18n-aria-label="@@listings.viewProfileAria" i18n="@@listings.viewProfile">
                  View profile
                </a>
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
    .hero-media { min-height: 320px; position: relative; overflow: hidden; background: linear-gradient(180deg, #101010, #0a0a0a); display: flex; align-items: end; padding: 1.5rem; }
    .lamp-glow { position: absolute; width: 220px; height: 220px; right: 18%; top: 12%; background: radial-gradient(circle, rgba(255,90,90,0.7) 0%, rgba(215,38,45,0.35) 25%, rgba(215,38,45,0.0) 70%); filter: blur(6px); }
    .lamp-copy { position: relative; border-left: 2px solid var(--accent); padding-left: 1rem; }
    .lamp-label { color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.8rem; }
    .lamp-copy p { margin: 0.25rem 0 0; font-size: 1.4rem; font-weight: 700; max-width: 10ch; }
    .section { padding: 2rem 0 3rem; }
    .section-head { display: flex; justify-content: space-between; gap: 1rem; align-items: end; margin-bottom: 1.25rem; flex-wrap: wrap; }
    .section-head p { margin: 0; }
    .category-bar { display: inline-flex; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; margin-bottom: 1rem; }
    .category-tab { background: #111; color: var(--text-muted); border: none; padding: 0.7rem 1.2rem; min-height: 44px; cursor: pointer; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; font-size: 0.82rem; }
    .category-tab + .category-tab { border-left: 1px solid var(--border); }
    .category-tab.active { background: var(--accent); color: #fff; }
    .category-tab:hover:not(.active) { color: var(--text); }
    .filters { display: flex; gap: 0.75rem; align-items: center; padding: 0.75rem 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
    .filters label { font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
    .filters select, .filters input { background: #0d0d0d; color: var(--text); border: 1px solid var(--border); border-radius: 4px; padding: 0.55rem 0.7rem; min-height: 40px; min-width: 130px; }
    .filters input[type='number'] { width: 110px; min-width: 0; }
    .state { padding: 1.25rem; }
    .state p { margin: 0.5rem 0 0; }
    .error { border-color: rgba(215,38,45,0.5); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 1rem; }
    .listing-card { overflow: hidden; display: flex; flex-direction: row; align-items: stretch; }
    .listing-media { width: 210px; flex: 0 0 210px; min-height: 210px; position: relative; overflow: hidden; background: #0d0d0d; border-right: 1px solid var(--border); display: flex; align-items: center; justify-content: center; }
    .listing-media img { width: 100%; height: 100%; object-fit: contain; }
    .tier { position: absolute; top: 0.75rem; left: 0.75rem; padding: 0.3rem 0.55rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: rgba(10,10,10,0.82); border: 1px solid var(--border); color: var(--text-muted); }
    .tier.premium { color: #fff; border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.55); }
    .tier-inline { padding: 0.25rem 0.5rem; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: #111; border: 1px solid var(--border); color: var(--text-muted); border-radius: 3px; }
    .tier-inline.premium { color: #fff; border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); }
    .verified-badge { position: absolute; top: 0.75rem; right: 0.75rem; padding: 0.3rem 0.55rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #0a0a0a; background: #fff; border-radius: 3px; }
    .verified-inline { padding: 0.25rem 0.5rem; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #0a0a0a; background: #fff; border-radius: 3px; }
    .card-badges { display: flex; gap: 0.4rem; align-items: center; }
    .listing-body { padding: 1rem; display: flex; flex-direction: column; gap: 0.6rem; flex: 1; min-width: 0; }
    .listing-body h3 { margin: 0; font-size: 1.1rem; }
    .desc { margin: 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; min-height: 3.2em; }
    .location { margin: 0; font-size: 0.88rem; color: var(--text); }
    .meta { display: flex; gap: 0.75rem; color: var(--text-dim); font-size: 0.85rem; text-transform: capitalize; }
    .view-btn { margin-top: auto; width: 100%; }
    @media (max-width: 900px) { .hero-grid { grid-template-columns: 1fr; } .hero-media { min-height: 240px; } }
    @media (max-width: 640px) {
      .grid { grid-template-columns: 1fr; }
      .listing-card { flex-direction: column; }
      .listing-media { width: 100%; flex-basis: auto; min-height: 0; height: 180px; border-right: none; border-bottom: 1px solid var(--border); }
    }
  `,
})
export class ListingsPageComponent {
  private readonly adsService = inject(AdsService);
  private readonly locationsService = inject(LocationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly locale = inject(LOCALE_ID);
  readonly labels = inject(LabelsService);

  /** Bound from route data via withComponentInputBinding(). */
  readonly category = input<AdCategory>('female');

  readonly ads = signal<Ad[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly countries = signal<LocationCountry[]>([]);
  readonly country = signal<string>('');
  readonly city = signal<string>('');
  readonly service = signal<string>('');
  readonly heightMin = signal<number | null>(null);
  readonly heightMax = signal<number | null>(null);

  readonly cities = computed<LocationCity[]>(() => {
    const selected = this.countries().find((c) => c.code === this.country());
    return selected ? selected.cities : [];
  });

  constructor() {
    const snapshot = this.route.snapshot.queryParamMap;
    this.country.set(snapshot.get('country') ?? '');
    this.city.set(snapshot.get('city') ?? '');
    this.service.set(snapshot.get('service') ?? '');
    this.heightMin.set(this.parseHeight(snapshot.get('height_min')));
    this.heightMax.set(this.parseHeight(snapshot.get('height_max')));

    this.locationsService.getLocations().subscribe({
      next: (countries) => this.countries.set(countries),
      error: () => this.countries.set([]),
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.country.set(params.get('country') ?? '');
      this.city.set(params.get('city') ?? '');
      this.service.set(params.get('service') ?? '');
      this.heightMin.set(this.parseHeight(params.get('height_min')));
      this.heightMax.set(this.parseHeight(params.get('height_max')));
    });

    effect(() => {
      const cat = this.category();
      const country = this.country();
      const city = this.city();
      const service = this.service();
      const heightMin = this.heightMin();
      const heightMax = this.heightMax();
      this.loadAds(cat, country, city, service, heightMin, heightMax);
    });
  }

  localized(item: LocationCountry | LocationCity): string {
    return this.locale.startsWith('es') ? item.name_es : item.name_en;
  }

  selectCategory(category: AdCategory): void {
    setCookie('preferred_category', category);
    this.router.navigateByUrl(`/${CATEGORY_PATHS[category]}`);
  }

  private parseHeight(raw: string | null): number | null {
    if (!raw) return null;
    const value = Number.parseInt(raw, 10);
    return Number.isFinite(value) ? value : null;
  }

  onCountryChange(code: string): void {
    this.country.set(code);
    this.city.set('');
    this.updateQueryParams();
  }

  onCityChange(slug: string): void {
    this.city.set(slug);
    this.updateQueryParams();
  }

  onServiceChange(value: string): void {
    this.service.set(value);
    this.updateQueryParams();
  }

  onHeightChange(kind: 'min' | 'max', value: string): void {
    const parsed = this.parseHeight(value);
    if (kind === 'min') this.heightMin.set(parsed);
    else this.heightMax.set(parsed);
    this.updateQueryParams();
  }

  private updateQueryParams(): void {
    const service = this.service().trim();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        country: this.country() || null,
        city: this.city() || null,
        service: service || null,
        height_min: this.heightMin(),
        height_max: this.heightMax(),
      },
      replaceUrl: true,
    });
  }

  private loadAds(
    category: AdCategory,
    country: string,
    city: string,
    service: string,
    heightMin: number | null,
    heightMax: number | null
  ): void {
    this.loading.set(true);
    this.error.set(null);
    const serviceTag = service.trim().toLowerCase();
    this.adsService
      .getRankedAds({
        page: 1,
        pageSize: 12,
        status: 'published',
        category,
        country: country || undefined,
        city: city || undefined,
        service: serviceTag || undefined,
        height_min: heightMin ?? undefined,
        height_max: heightMax ?? undefined,
      })
      .subscribe({
        next: (res) => {
          this.ads.set(res.items ?? []);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set($localize`:@@listings.loadError:The API may be offline. Please try again shortly.`);
        },
      });
  }
}
