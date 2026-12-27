import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { ReactiveFormsModule, NonNullableFormBuilder, Validators } from '@angular/forms';
import { AuthService } from '../core/services/auth.service';
import { AdsService } from '../core/services/ads.service';
import { Ad, AdStatus } from '../core/services/api.types';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="container page">
      <p class="eyebrow">Model dashboard</p>
      <h1>Manage your ads</h1>
      <p class="muted lead">Sign in with Firebase (Google/social) to publish ads. Premium upgrades are granted manually by admin after private verification.</p>

      @if (!auth.ready()) {
        <div class="card state">Checking session...</div>
      } @else if (!auth.user()) {
        <div class="card state">
          <h2>Sign in required</h2>
          <p class="muted">Use your Google account to access the model dashboard.</p>
          @if (auth.authError()) {
            <p class="error-text">{{ auth.authError() }}</p>
          }
          <button type="button" class="btn" (click)="auth.signInWithGoogle()">Continue with Google</button>
        </div>
      } @else {
        <div class="account-bar card">
          <div>
            <strong>{{ auth.user()?.displayName || 'Signed in' }}</strong>
            <p class="muted">{{ auth.user()?.email }}</p>
          </div>
          <button type="button" class="btn btn-secondary" (click)="auth.signOut()">Sign out</button>
        </div>

        <div class="grid">
          <div class="card panel">
            <h2>Your ads</h2>
            @if (loading()) {
              <p class="muted">Loading your ads...</p>
            } @else if (error()) {
              <p class="error-text">{{ error() }}</p>
            } @else if (ads().length === 0) {
              <p class="muted">No ads yet. Create your first listing below.</p>
            } @else {
              <ul class="ad-list">
                @for (ad of ads(); track ad.id) {
                  <li class="ad-row">
                    <div>
                      <strong>{{ ad.title }}</strong>
                      <p class="muted">{{ ad.description || 'No description' }}</p>
                    </div>
                    <div class="badges">
                      <span class="badge" [class.premium]="ad.tier !== 'free'">{{ ad.tier }}</span>
                      <span class="badge">{{ ad.status }}</span>
                      @if (ad.premium_expires_at) {
                        <span class="muted small">expires {{ ad.premium_expires_at | date: 'mediumDate' }}</span>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2>Create ad</h2>
            <form [formGroup]="adForm" (ngSubmit)="submitAd()" novalidate>
              <label for="ad-title">Title</label>
              <input id="ad-title" type="text" formControlName="title" placeholder="e.g. Elegant companion" />
              @if (adForm.controls.title.invalid && adForm.controls.title.touched) {
                <p class="error-text">Title must be at least 3 characters.</p>
              }

              <label for="ad-description">Description</label>
              <textarea id="ad-description" rows="3" formControlName="description" placeholder="Describe your services..."></textarea>

              <label for="ad-status">Status</label>
              <select id="ad-status" formControlName="status">
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>

              @if (submitError()) {
                <p class="error-text">{{ submitError() }}</p>
              }
              @if (submitOk()) {
                <p class="ok-text">{{ submitOk() }}</p>
              }
              <button type="submit" class="btn" [disabled]="saving()">{{ saving() ? 'Saving...' : 'Create ad' }}</button>
            </form>
          </div>

          <div class="card panel">
            <h2>Premium status</h2>
            <p class="muted">Premium tiers: silver, gold, platinum (7/15/30 days). Activation is server-side only by admin audit action.</p>
            <p class="note">To request premium, contact admin through the private channel configured by the platform.</p>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .page { padding: 2.5rem 0 3rem; }
    h1 { margin: 0.5rem 0 0.75rem; font-size: clamp(2rem, 5vw, 3.2rem); text-transform: uppercase; }
    .lead { max-width: 65ch; }
    .state { padding: 1.25rem; margin-top: 1.5rem; }
    .state h2 { margin-top: 0; }
    .account-bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1rem 1.25rem; margin: 1.5rem 0 1rem; flex-wrap: wrap; }
    .account-bar p { margin: 0.15rem 0 0; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem; margin-top: 1.5rem; align-items: start; }
    .panel { padding: 1.25rem; }
    .panel h2 { margin: 0 0 0.75rem; font-size: 1.2rem; }
    .panel p { margin: 0 0 1rem; }
    .note { color: #f2d7d8; border-left: 2px solid var(--accent); padding-left: 0.75rem; }
    .ad-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.75rem; }
    .ad-row { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .ad-row p { margin: 0.2rem 0 0; font-size: 0.9rem; }
    .badges { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .badge { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; padding: 0.2rem 0.45rem; border: 1px solid var(--border); border-radius: 3px; color: var(--text-muted); }
    .badge.premium { border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); color: #fff; }
    .small { font-size: 0.78rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin: 0.75rem 0 0.3rem; }
    input, textarea, select { width: 100%; padding: 0.65rem 0.75rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    button[type='submit'] { margin-top: 1rem; width: 100%; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
  `,
})
export class DashboardPageComponent {
  readonly auth = inject(AuthService);
  private readonly adsService = inject(AdsService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly ads = signal<Ad[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submitOk = signal<string | null>(null);

  readonly adForm = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: [''],
    status: this.fb.control<AdStatus>('draft'),
  });

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (user) {
        this.loadAds();
      } else {
        this.ads.set([]);
      }
    });
  }

  private loadAds(): void {
    this.loading.set(true);
    this.error.set(null);
    this.adsService.getMyAds().subscribe({
      next: (ads) => {
        this.ads.set(ads);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load your ads.');
      },
    });
  }

  submitAd(): void {
    if (this.adForm.invalid) {
      this.adForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.submitOk.set(null);
    const value = this.adForm.getRawValue();
    this.adsService.createAd({
      title: value.title,
      description: value.description,
      status: value.status,
      services: {},
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.submitOk.set('Ad created.');
        this.adForm.reset({ title: '', description: '', status: 'draft' });
        this.loadAds();
      },
      error: () => {
        this.saving.set(false);
        this.submitError.set('Could not create ad. Check your session and try again.');
      },
    });
  }
}
