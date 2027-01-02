import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, combineLatest, debounceTime, distinctUntilChanged } from 'rxjs';
import { AdsService } from '../../core/services/ads.service';
import { LocationsService } from '../../core/services/locations.service';
import { LabelsService } from '../../core/services/labels.service';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ActiveLocation, Ad, AdCategory, LocationCity, LocationCountry } from '../../core/services/api.types';
import { locationHeading, slugToTitle } from '../../core/seo-phrases';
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
          <h1>{{ pageHeading() }}</h1>
          <p class="muted hero-lead">{{ pageIntro() }}</p>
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

      @if (activeLinks().length) {
        <div class="browse-locations card">
          <h2 i18n="@@listings.browseLocations">Browse active locations</h2>
          <div class="browse-location-links">
            @for (link of activeLinks(); track link.key) {
              <a [routerLink]="link.path">{{ link.label }}</a>
            }
          </div>
        </div>
      }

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
          Feminine Models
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
          Masculine Models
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
          Trans Models
        </button>
      </div>

      <div class="filters card">
        <div class="search-field">
          <label for="filter-search" i18n="@@filters.search">Search</label>
          <div class="search-wrap">
            <input id="filter-search" type="search" [value]="searchInput()" (input)="onSearchInput($event)" maxlength="100" placeholder="Search ads or services…" i18n-placeholder="@@filters.searchPlaceholder" />
            @if (searchInput()) {
              <button type="button" class="search-clear" (click)="clearSearch()" aria-label="Clear search" i18n-aria-label="@@filters.clearSearch">✕</button>
            }
          </div>
        </div>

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

      </div>

      @if (loading()) {
        <div class="state card" i18n="@@listings.loading">Loading listings...</div>
      } @else if (error()) {
        <div class="state card error">
          <strong i18n="@@listings.errorTitle">Could not load listings.</strong>
          <p class="muted">{{ error() }}</p>
        </div>
      } @else if (ads().length === 0) {
        @if (query()) {
          <div class="state card">
            <strong i18n="@@listings.noSearchResults">No ads match your search.</strong>
            <p class="muted">{{ query() }}</p>
            <button type="button" class="btn btn-secondary" (click)="clearSearch()" i18n="@@listings.clearSearchButton">Clear search</button>
          </div>
        } @else {
          <div class="state card">
            <strong i18n="@@listings.emptyTitle">No listings yet.</strong>
            <p class="muted" i18n="@@listings.emptyBody">Published ads will appear here, ranked by tier, freshness, and engagement.</p>
            <p class="empty-links">
              <a routerLink="/how-it-works" i18n="@@listings.emptyModelGuide">Are you a model? Learn how to publish your profile</a>
              <span aria-hidden="true"> · </span>
              <a routerLink="/faq" i18n="@@listings.emptyFaq">Read the FAQ</a>
            </p>
          </div>
        }
      } @else {
        <div class="grid">
          @for (ad of ads(); track ad.id) {
            <article class="card listing-card">
              @if (ad.cover_image_url) {
                <div class="listing-media" [class.is-blurred]="!isAdRevealed(ad.id)">
                  <img [src]="ad.cover_image_url" [alt]="ad.title" loading="lazy" />
                  @if (!isAdRevealed(ad.id)) {
                    <button
                      type="button"
                      class="reveal-overlay"
                      (click)="revealAd(ad.id)"
                      aria-label="18+ content. Click to view image"
                      i18n-aria-label="@@public.revealImageAria"
                    >
                      <span class="reveal-badge" aria-hidden="true">18+</span>
                      <span i18n="@@public.revealImage">Click to view image</span>
                    </button>
                  }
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

      @if (!loading() && !error() && total() > 0) {
        <div class="pager card">
          <span class="muted small"><span i18n="@@listings.showing">Showing</span> {{ rangeStart() }}–{{ rangeEnd() }} <span i18n="@@listings.of">of</span> {{ total() }}</span>
          <div class="pager-controls">
            <label for="filter-page-size" class="sr-only-label" i18n="@@listings.pageSizeLabel">Page size</label>
            <select id="filter-page-size" [value]="pageSize()" (change)="onPageSizeChange($any($event.target).value)">
              @for (size of pageSizeOptions; track size) {
                <option [value]="size">{{ size }}</option>
              }
            </select>
            <button type="button" class="btn btn-secondary small-btn" [disabled]="page() <= 1" (click)="goToPage(page() - 1)" i18n="@@listings.prevPage">Previous</button>
            <span class="muted small"><span i18n="@@listings.page">Page</span> {{ page() }} <span i18n="@@listings.of">of</span> {{ totalPages() }}</span>
            <button type="button" class="btn btn-secondary small-btn" [disabled]="page() >= totalPages()" (click)="goToPage(page() + 1)" i18n="@@listings.nextPage">Next</button>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .hero { padding: 3.5rem 0 2rem; border-bottom: 1px solid var(--border); background: radial-gradient(ellipse at 70% 20%, rgba(215,38,45,0.18), transparent 45%); }
    .hero-grid { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 2rem; align-items: stretch; }
    h1 { font-size: clamp(1.8rem, 5vw, 3.8rem); line-height: 0.95; margin: 0.5rem 0 1rem; max-width: 22ch; text-transform: uppercase; }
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
    .category-bar { display: inline-flex; flex-wrap: wrap; max-width: 100%; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; margin-bottom: 1rem; }
    .category-tab { background: #111; color: var(--text-muted); border: none; padding: 0.7rem 1rem; min-height: 44px; cursor: pointer; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; font-size: 0.78rem; line-height: 1.2; text-align: center; }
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
    .empty-links { margin-top: 0.5rem; font-size: 0.9rem; }
    .empty-links a { color: #fff; text-decoration: underline; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 1rem; }
    .listing-card { overflow: hidden; display: flex; flex-direction: row; align-items: stretch; }
    .listing-media { width: 210px; flex: 0 0 210px; min-height: 210px; position: relative; overflow: hidden; background: #0d0d0d; border-right: 1px solid var(--border); display: flex; align-items: center; justify-content: center; }
    .listing-media img { width: 100%; height: 100%; object-fit: contain; transition: filter 0.25s ease, transform 0.25s ease; }
    .listing-media.is-blurred img { filter: blur(18px); transform: scale(1.08); }
    .reveal-overlay { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.35rem; width: 100%; height: 100%; padding: 0.75rem; border: 0; background: rgba(5,5,5,0.35); color: #fff; cursor: pointer; font: inherit; font-size: 0.78rem; font-weight: 700; line-height: 1.25; text-align: center; }
    .reveal-overlay:hover { background: rgba(5,5,5,0.52); }
    .reveal-badge { display: inline-flex; align-items: center; justify-content: center; padding: 0.18rem 0.45rem; border: 1px solid rgba(255,255,255,0.45); border-radius: 999px; background: rgba(215,38,45,0.8); color: #fff; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.05em; }
    .tier { position: absolute; z-index: 2; pointer-events: none; top: 0.75rem; left: 0.75rem; padding: 0.3rem 0.55rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: rgba(10,10,10,0.82); border: 1px solid var(--border); color: var(--text-muted); }
    .tier.premium { color: #fff; border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.55); }
    .tier-inline { padding: 0.25rem 0.5rem; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: #111; border: 1px solid var(--border); color: var(--text-muted); border-radius: 3px; }
    .tier-inline.premium { color: #fff; border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); }
    .verified-badge { position: absolute; z-index: 2; pointer-events: none; top: 0.75rem; right: 0.75rem; padding: 0.3rem 0.55rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #0a0a0a; background: #fff; border-radius: 3px; }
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
      .category-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; }
      .category-tab { padding: 0.55rem 0.3rem; font-size: 0.66rem; letter-spacing: 0.03em; }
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
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);

  /** Bound from route data via withComponentInputBinding(). */
  readonly category = input<AdCategory>('female');

  readonly ads = signal<Ad[]>([]);
  readonly revealedAds = signal<Set<string>>(new Set());
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly countries = signal<LocationCountry[]>([]);
  readonly activeLocations = signal<ActiveLocation[]>([]);
  readonly country = signal<string>('');
  readonly city = signal<string>('');
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly total = signal(0);
  readonly query = signal('');
  readonly searchInput = signal('');
  readonly pageSizeOptions = [25, 50, 100] as const;
  private readonly search$ = new Subject<string>();

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly rangeStart = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  readonly rangeEnd = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  readonly cities = computed<LocationCity[]>(() => {
    const selected = this.countries().find((c) => c.code === this.country());
    return selected ? selected.cities : [];
  });

  readonly cityLabel = computed(() => {
    const slug = this.city();
    if (!slug) return '';
    const found = this.cities().find((c) => c.slug === slug);
    return found ? this.localized(found) : slugToTitle(slug);
  });

  readonly countryLabel = computed(() => {
    const code = this.country();
    if (!code) return '';
    const found = this.countries().find((c) => c.code === code);
    return found ? this.localized(found) : code;
  });

  readonly pageHeading = computed(() =>
    locationHeading(this.category(), this.cityLabel(), this.countryLabel())
  );

  readonly pageIntro = computed(() =>
    `${this.pageHeading()}. ${$localize`:@@seo.listingsDescriptionTail:Compare profiles, photos, services and contact details on Luz Roja. 18+ only.`}`
  );

  readonly activeLinks = computed(() =>
    this.activeLocations().map((loc) => ({
      key: `${loc.category}-${loc.country_code}-${loc.city_slug}`,
      label: locationHeading(
        loc.category,
        this.locale.startsWith('es') ? loc.city_name_es : loc.city_name_en,
        this.locale.startsWith('es') ? loc.country_name_es : loc.country_name_en
      ),
      path: [`/${CATEGORY_PATHS[loc.category]}`, loc.country_code.toLowerCase(), loc.city_slug],
    }))
  );

  constructor() {
    this.syncFromRoute();

    this.locationsService.getLocations().subscribe({
      next: (countries) => this.countries.set(countries),
      error: () => this.countries.set([]),
    });
    this.locationsService.getActiveLocations().subscribe({
      next: (locations) => this.activeLocations.set(locations),
      error: () => this.activeLocations.set([]),
    });

    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => this.applySearch(term));

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.syncFromRoute());

    effect(() => {
      const cat = this.category();
      const country = this.country();
      const city = this.city();
      const page = this.page();
      const pageSize = this.pageSize();
      const q = this.query();
      this.loadAds(cat, country, city, page, pageSize, q);
    });

    effect(() => {
      const heading = this.pageHeading();
      const description = this.pageIntro();
      const q = this.query();
      const hasAds = !this.loading() && this.total() > 0;
      this.seo.setPage({
        title: q ? `${heading} — ${q} — Luz Roja` : `${heading} — Luz Roja`,
        description,
        robots: hasAds && !q ? 'index,follow' : 'noindex,follow',
      });
    });
  }

  private syncFromRoute(): void {
    const params = this.route.snapshot.paramMap;
    const query = this.route.snapshot.queryParamMap;
    const country = params.get('country') || query.get('country') || '';
    const city = params.get('city') || query.get('city') || '';
    const pageRaw = Number(query.get('page') || '1');
    const sizeRaw = Number(query.get('pageSize') || '25');
    const q = (query.get('q') || '').trim().slice(0, 100);
    this.country.set(country.toUpperCase());
    this.city.set(city.toLowerCase());
    this.page.set(Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1);
    this.pageSize.set((this.pageSizeOptions as readonly number[]).includes(sizeRaw) ? sizeRaw : 25);
    this.query.set(q);
    this.searchInput.set(q);
  }

  localized(item: LocationCountry | LocationCity): string {
    return this.locale.startsWith('es') ? item.name_es : item.name_en;
  }

  selectCategory(category: AdCategory): void {
    setCookie('preferred_category', category);
    this.analytics.track('listing_filter_change', { filter: 'category', value: category });
    this.navigateWithFilters({ category, page: 1 });
  }

  onCountryChange(code: string): void {
    this.analytics.track('listing_filter_change', { filter: 'country', value: code || 'all' });
    this.navigateWithFilters({ country: code, city: '', page: 1 });
  }

  onCityChange(slug: string): void {
    this.analytics.track('listing_filter_change', { filter: 'city', value: slug || 'all' });
    this.navigateWithFilters({ city: slug, page: 1 });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchInput.set(value);
    this.search$.next(value);
  }

  clearSearch(): void {
    this.searchInput.set('');
    this.search$.next('');
    this.navigateWithFilters({ q: '', page: 1 });
  }

  private applySearch(term: string): void {
    const normalized = term.trim().slice(0, 100);
    if (normalized === this.query()) return;
    if (normalized) {
      this.analytics.track('search_performed', {
        query: normalized,
        category: this.category(),
        country: this.country() || 'all',
        city: this.city() || 'all',
      });
    }
    this.navigateWithFilters({ q: normalized, page: 1 });
  }

  goToPage(page: number): void {
    const target = Math.min(Math.max(1, page), this.totalPages());
    if (target === this.page()) return;
    this.analytics.track('listing_page_change', { kind: 'page', page: target, page_size: this.pageSize() });
    this.navigateWithFilters({ page: target });
  }

  onPageSizeChange(value: string): void {
    const size = Number(value);
    if (!(this.pageSizeOptions as readonly number[]).includes(size)) return;
    this.analytics.track('listing_page_change', { kind: 'page_size', page: 1, page_size: size });
    this.navigateWithFilters({ pageSize: size, page: 1 });
  }

  private navigateWithFilters(overrides: {
    category?: AdCategory;
    country?: string;
    city?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }): void {
    const category = overrides.category ?? this.category();
    const country = (overrides.country !== undefined ? overrides.country : this.country()).trim().toLowerCase();
    const city = (overrides.city !== undefined ? overrides.city : this.city()).trim().toLowerCase();
    const q = (overrides.q !== undefined ? overrides.q : this.query()).trim().slice(0, 100);
    const page = overrides.page ?? 1;
    const pageSize = overrides.pageSize ?? this.pageSize();
    const queryParams: Record<string, string | number> = {};
    if (q) queryParams['q'] = q;
    if (page > 1) queryParams['page'] = page;
    if (pageSize !== 25) queryParams['pageSize'] = pageSize;
    const commands: string[] = [`/${CATEGORY_PATHS[category]}`];
    if (country) {
      commands.push(country);
      if (city) commands.push(city);
    }
    this.router.navigate(commands, { queryParams });
  }

  isAdRevealed(adId: string): boolean {
    return this.revealedAds().has(adId);
  }

  revealAd(adId: string): void {
    this.revealedAds.update((revealed) => {
      const next = new Set(revealed);
      next.add(adId);
      return next;
    });
    this.analytics.track('listing_reveal', { ad_id: adId });
  }

  private loadAds(
    category: AdCategory,
    country: string,
    city: string,
    page: number,
    pageSize: number,
    q: string
  ): void {
    this.loading.set(true);
    this.error.set(null);
    this.revealedAds.set(new Set());
    this.adsService
      .getRankedAds({
        page,
        pageSize,
        status: 'published',
        category,
        country: country || undefined,
        city: city || undefined,
        q: q || undefined,
      })
      .subscribe({
        next: (res) => {
          const total = res.total ?? 0;
          const maxPage = Math.max(1, Math.ceil(total / pageSize));
          if (page > maxPage) {
            this.total.set(total);
            this.loading.set(false);
            this.navigateWithFilters({ page: maxPage });
            return;
          }
          this.ads.set(res.items ?? []);
          this.total.set(total);
          this.loading.set(false);
        },
        error: () => {
          this.ads.set([]);
          this.total.set(0);
          this.loading.set(false);
          this.error.set($localize`:@@listings.loadError:The API may be offline. Please try again shortly.`);
        },
      });
  }
}
