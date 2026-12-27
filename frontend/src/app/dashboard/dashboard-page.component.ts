import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../core/services/auth.service';
import { AdsService } from '../core/services/ads.service';
import { LocationsService } from '../core/services/locations.service';
import { UserService } from '../core/services/user.service';
import { VerificationService } from '../core/services/verification.service';
import { LabelsService } from '../core/services/labels.service';
import { Ad, AdCategory, AdStatus, CurrentUser, LocationCity, LocationCountry, VerificationRequest } from '../core/services/api.types';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@dashboard.eyebrow">Model dashboard</p>
      <h1 i18n="@@dashboard.title">Manage your ads</h1>
      <p class="muted lead" i18n="@@dashboard.lead">
        Sign in to publish ads. Premium upgrades are granted manually by admin after private verification.
      </p>

      @if (!auth.ready()) {
        <div class="card state" i18n="@@dashboard.checkingSession">Checking session...</div>
      } @else if (!auth.user()) {
        <div class="card state">
          <h2 i18n="@@dashboard.signInRequired">Sign in required</h2>
          <p class="muted" i18n="@@dashboard.signInHint">Use your Google account to access the model dashboard.</p>
          @if (auth.authError()) {
            <p class="error-text">{{ auth.authError() }}</p>
          }
          <button type="button" class="btn" (click)="auth.signInWithGoogle()" i18n="@@auth.continueGoogle">Continue with Google</button>
        </div>
      } @else {
        <div class="account-bar card">
          <div>
            <strong>@if (profile()?.display_name) {{{ profile()!.display_name }}} @else if (auth.user()?.displayName) {{{ auth.user()!.displayName }}} @else {<span i18n="@@dashboard.signedIn">Signed in</span>}</strong>
            <p class="muted">{{ auth.user()?.email }}</p>
            @if (profile()) {
              <p class="profile-meta">
                <span class="badge" [class.verified]="profile()!.verified">{{ labels.verificationStatus(profile()!.verification_status) }}</span>
                <span class="badge">{{ labels.category(profile()!.category) }}</span>
              </p>
            }
          </div>
          <button type="button" class="btn btn-secondary" (click)="auth.signOut()" i18n="@@auth.signOut">Sign out</button>
        </div>

        <div class="stack">
          <div class="card panel">
            <h2 i18n="@@dashboard.profile">Profile</h2>
            <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" novalidate>
              <label for="profile-display-name" i18n="@@form.displayName">Display name</label>
              <input id="profile-display-name" type="text" formControlName="display_name" autocomplete="nickname" />
              @if (profileForm.controls.display_name.invalid && profileForm.controls.display_name.touched) {
                <p class="error-text" i18n="@@form.displayNameError">Display name must be 2–120 characters.</p>
              }

              <label for="profile-contact-email" i18n="@@form.contactEmail">Contact email</label>
              <input id="profile-contact-email" type="email" formControlName="contact_email" placeholder="name@example.com" i18n-placeholder="@@form.contactEmailPlaceholder" autocomplete="email" />
              @if (profileForm.controls.contact_email.invalid && profileForm.controls.contact_email.touched) {
                <p class="error-text" i18n="@@form.contactEmailError">Enter a valid email address.</p>
              }

              <label for="profile-phone" i18n="@@form.phoneNumber">Phone number</label>
              <input id="profile-phone" type="tel" formControlName="phone_number" placeholder="+52 55 1234 5678" i18n-placeholder="@@form.phonePlaceholder" autocomplete="tel" />
              @if (profileForm.controls.phone_number.invalid && profileForm.controls.phone_number.touched) {
                <p class="error-text" i18n="@@form.phoneError">Enter a valid phone in international format, e.g. +52 55 1234 5678.</p>
              }
              <p class="muted small" i18n="@@form.contactHint">This contact info is shown publicly on your published ads.</p>

              <label for="profile-category" i18n="@@form.category">Category</label>
              <select id="profile-category" formControlName="category">
                <option value="female" i18n="@@category.female">Women</option>
                <option value="male" i18n="@@category.male">Men</option>
                <option value="trans" i18n="@@category.trans">Trans</option>
              </select>
              @if (profileOk()) {
                <p class="ok-text">{{ profileOk() }}</p>
              }
              <button type="submit" class="btn btn-secondary" i18n="@@form.saveProfile">Save profile</button>
            </form>

            <h2 class="section-title" i18n="@@verification.title">Verification</h2>
            @if (verificationRequests().length === 0) {
              <p class="muted" i18n="@@verification.noRequest">
                Verification requires a photo with your legal ID and a selfie holding the reference code. Your documents stay private.
              </p>
            } @else {
              <div class="verification-box">
                <p class="badge">{{ labels.requestStatus(verificationRequests()[0].status) }}</p>
                @if (verificationRequests()[0].reference_code) {
                  <p i18n="@@verification.reference">Reference code: {{ verificationRequests()[0].reference_code }}</p>
                }
                @if (verificationRequests()[0].decision_note) {
                  <p class="muted">{{ verificationRequests()[0].decision_note }}</p>
                }
              </div>
            }
            @if (profile()?.verified) {
              <p class="ok-text" i18n="@@verification.verified">Your profile is verified.</p>
            } @else {
              <label class="checkbox-row">
                <input type="checkbox" [checked]="attestation()" (change)="attestation.set($any($event.target).checked)" />
                <span i18n="@@verification.attestation">I confirm I am 18+ and consent to identity/age verification and record keeping.</span>
              </label>
              @if (verificationError()) {
                <p class="error-text">{{ verificationError() }}</p>
              }
              <button type="button" class="btn" [disabled]="!attestation() || verificationPending()" (click)="requestVerification()">
                @if (verificationPending()) {<span i18n="@@verification.submitting">Submitting...</span>} @else {<span i18n="@@verification.requestButton">Request verification</span>}
              </button>
            }
          </div>

          <div class="card panel" id="ad-form-panel">
            <h2>@if (editingAdId()) {<span i18n="@@dashboard.editAd">Edit ad</span>} @else {<span i18n="@@dashboard.createAd">Create ad</span>}</h2>
            <form [formGroup]="adForm" (ngSubmit)="submitAd()" novalidate>
              <label for="ad-title" i18n="@@form.title">Title</label>
              <input id="ad-title" type="text" formControlName="title" placeholder="e.g. Elegant companion" i18n-placeholder="@@form.titlePlaceholder" />
              @if (adForm.controls.title.invalid && adForm.controls.title.touched) {
                <p class="error-text" i18n="@@form.titleError">Title must be at least 3 characters.</p>
              }

              <label for="ad-description" i18n="@@form.description">Description</label>
              <textarea id="ad-description" rows="3" formControlName="description"></textarea>

              <div class="row">
                <div>
                  <label for="ad-country" i18n="@@form.country">Country</label>
                  <select id="ad-country" formControlName="country_code" (change)="onFormCountryChange($any($event.target).value)">
                    <option value="" i18n="@@form.selectCountry">Select country</option>
                    @for (c of countries(); track c.code) {
                      <option [value]="c.code">{{ localized(c) }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="ad-city" i18n="@@form.city">City</label>
                  <select id="ad-city" formControlName="city_id">
                    <option value="" i18n="@@form.selectCity">Select city</option>
                    @for (ct of formCities(); track ct.id) {
                      <option [value]="ct.id">{{ localized(ct) }}</option>
                    }
                  </select>
                </div>
              </div>

              <label for="ad-status" i18n="@@form.status">Status</label>
              <select id="ad-status" formControlName="status">
                <option value="draft" i18n="@@form.statusDraft">Draft</option>
                <option value="published" i18n="@@form.statusPublished">Published</option>
              </select>
              <p class="muted small" i18n="@@form.reviewNote">Unverified accounts: published ads go to review before appearing publicly.</p>

              @if (submitError()) {
                <p class="error-text">{{ submitError() }}</p>
              }
              @if (submitOk()) {
                <p class="ok-text">{{ submitOk() }}</p>
              }
              <div class="form-actions">
                <button type="submit" class="btn" [disabled]="saving()">@if (saving()) {<span i18n="@@form.saving">Saving...</span>} @else if (editingAdId()) {<span i18n="@@form.saveChanges">Save changes</span>} @else {<span i18n="@@form.createAdButton">Create ad</span>}</button>
                @if (editingAdId()) {
                  <button type="button" class="btn btn-secondary" (click)="cancelEdit()" i18n="@@form.cancel">Cancel</button>
                }
              </div>
            </form>
          </div>

          <div class="card panel">
            <h2 i18n="@@dashboard.yourAds">Your ads</h2>
            @if (loading()) {
              <p class="muted" i18n="@@dashboard.loadingAds">Loading your ads...</p>
            } @else if (error()) {
              <p class="error-text">{{ error() }}</p>
            } @else if (ads().length === 0) {
              <p class="muted" i18n="@@dashboard.noAds">No ads yet. Create your first listing below.</p>
            } @else {
              <ul class="ad-list">
                @for (ad of ads(); track ad.id) {
                  <li class="ad-row">
                    <div>
                      <strong>{{ ad.title }}</strong>
                      <p class="muted">{{ ad.description || '—' }}</p>
                      @if (ad.city_name) {
                        <p class="muted small">{{ ad.city_name }}, {{ ad.country_name }}</p>
                      }
                    </div>
                    <div class="badges">
                      <span class="badge" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                      <span class="badge">{{ labels.adStatus(ad.status) }}</span>
                      @if (ad.premium_expires_at) {
                        <span class="muted small" i18n="@@dashboard.expires">expires {{ ad.premium_expires_at | date: 'mediumDate' }}</span>
                      }
                      <button type="button" class="btn btn-secondary small-btn" (click)="editAd(ad)" i18n="@@dashboard.edit">Edit</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@dashboard.premiumStatus">Premium status</h2>
            <p class="muted" i18n="@@dashboard.premiumInfo">
              Premium tiers: silver, gold, platinum (7/15/30 days). Activation is server-side only by admin audit action.
            </p>
            <p class="note" i18n="@@dashboard.premiumContact">
              To request premium, contact admin through the private channel configured by the platform.
            </p>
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
    .profile-meta { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
    .stack { display: flex; flex-direction: column; gap: 1rem; margin-top: 1.5rem; }
    .panel { padding: 1.25rem; width: 100%; }
    .panel h2 { margin: 0 0 0.75rem; font-size: 1.2rem; }
    .section-title { margin-top: 1.5rem !important; }
    .panel p { margin: 0 0 1rem; }
    .note { color: #f2d7d8; border-left: 2px solid var(--accent); padding-left: 0.75rem; }
    .ad-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.75rem; }
    .ad-row { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .ad-row p { margin: 0.2rem 0 0; font-size: 0.9rem; }
    .badges { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .badge { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; padding: 0.2rem 0.45rem; border: 1px solid var(--border); border-radius: 3px; color: var(--text-muted); }
    .badge.premium { border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); color: #fff; }
    .badge.verified { background: #fff; color: #0a0a0a; border-color: #fff; }
    .small { font-size: 0.78rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin: 0.75rem 0 0.3rem; }
    input, textarea, select { width: 100%; padding: 0.65rem 0.75rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input[type='checkbox'] { width: auto; }
    input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    button[type='submit'], .panel > .btn { margin-top: 1rem; width: 100%; }
    .form-actions { display: flex; gap: 0.75rem; margin-top: 1rem; }
    .form-actions .btn { flex: 1; margin-top: 0; }
    .small-btn { padding: 0.45rem 0.75rem; min-height: 36px; font-size: 0.82rem; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .checkbox-row { display: flex; gap: 0.5rem; align-items: start; font-size: 0.85rem; }
    .verification-box { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; margin-bottom: 0.75rem; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
    @media (max-width: 520px) { .row { grid-template-columns: 1fr; } }
  `,
})
export class DashboardPageComponent {
  readonly auth = inject(AuthService);
  private readonly adsService = inject(AdsService);
  private readonly locationsService = inject(LocationsService);
  private readonly users = inject(UserService);
  private readonly verification = inject(VerificationService);
  private readonly fb = inject(NonNullableFormBuilder);
  readonly labels = inject(LabelsService);

  readonly ads = signal<Ad[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submitOk = signal<string | null>(null);
  readonly profile = signal<CurrentUser | null>(null);
  readonly profileOk = signal<string | null>(null);
  readonly verificationRequests = signal<VerificationRequest[]>([]);
  readonly verificationPending = signal(false);
  readonly verificationError = signal<string | null>(null);
  readonly attestation = signal(false);
  readonly editingAdId = signal<string | null>(null);
  readonly countries = signal<LocationCountry[]>([]);
  readonly selectedCountryCode = signal<string>('');

  readonly adForm = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: [''],
    country_code: [''],
    city_id: [''],
    status: this.fb.control<AdStatus>('draft'),
  });

  readonly profileForm = this.fb.group({
    display_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    contact_email: ['', [Validators.email]],
    phone_number: ['', [Validators.pattern(/^\+[0-9\s\-()]{7,24}$/)]],
    category: this.fb.control<AdCategory>('female'),
  });

  readonly formCities = computed<LocationCity[]>(() => {
    const code = this.selectedCountryCode();
    const country = this.countries().find((c) => c.code === code);
    return country ? country.cities : [];
  });

  constructor() {
    this.adForm.controls.country_code.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((code) => this.selectedCountryCode.set(code));

    this.locationsService.getLocations().subscribe({
      next: (countries) => this.countries.set(countries),
      error: () => this.countries.set([]),
    });

    effect(() => {
      const user = this.auth.user();
      if (user) {
        this.loadAds();
        this.loadProfile();
      } else {
        this.ads.set([]);
        this.profile.set(null);
        this.verificationRequests.set([]);
      }
    });
  }

  localized(item: LocationCountry | LocationCity): string {
    // names already localized from backend? location endpoint returns both; choose by document lang
    return (typeof document !== 'undefined' && document.documentElement.lang === 'es') ? item.name_es : item.name_en;
  }

  onFormCountryChange(code: string): void {
    this.selectedCountryCode.set(code);
    this.adForm.controls.country_code.setValue(code);
    this.adForm.controls.city_id.setValue('');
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
        this.error.set($localize`:@@dashboard.loadAdsError:Could not load your ads.`);
      },
    });
  }

  private loadProfile(): void {
    this.users.getMe().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileForm.patchValue({
          display_name: profile.display_name,
          contact_email: profile.contact_email ?? '',
          phone_number: profile.phone_number ?? '',
          category: profile.category,
        });
      },
      error: () => undefined,
    });
    this.verification.listRequests().subscribe({
      next: (requests) => this.verificationRequests.set(requests),
      error: () => this.verificationRequests.set([]),
    });
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.profileOk.set(null);
    const value = this.profileForm.getRawValue();
    this.users.updateMe({
      display_name: value.display_name,
      category: value.category,
      contact_email: value.contact_email.trim() || null,
      phone_number: value.phone_number.trim() || null,
    }).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileOk.set($localize`:@@dashboard.profileSaved:Profile saved.`);
      },
      error: () => this.profileOk.set($localize`:@@dashboard.profileSaveError:Could not save profile.`),
    });
  }

  requestVerification(): void {
    this.verificationPending.set(true);
    this.verificationError.set(null);
    this.verification.createRequest(this.attestation()).subscribe({
      next: (request) => {
        this.verificationPending.set(false);
        this.verificationRequests.update((list) => [request, ...list]);
        this.profile.update((p) => (p ? { ...p, verification_status: 'pending' } : p));
      },
      error: () => {
        this.verificationPending.set(false);
        this.verificationError.set($localize`:@@verification.createError:Could not create verification request.`);
      },
    });
  }

  editAd(ad: Ad): void {
    this.editingAdId.set(ad.id);
    this.submitError.set(null);
    this.submitOk.set(null);
    const status: AdStatus = ad.status === 'published' ? 'published' : 'draft';
    this.selectedCountryCode.set(ad.country_code ?? '');
    this.adForm.setValue({
      title: ad.title,
      description: ad.description ?? '',
      country_code: ad.country_code ?? '',
      city_id: ad.city_id ?? '',
      status,
    });
    if (typeof document !== 'undefined') {
      document.getElementById('ad-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  cancelEdit(): void {
    this.editingAdId.set(null);
    this.submitError.set(null);
    this.submitOk.set(null);
    this.adForm.reset({ title: '', description: '', country_code: '', city_id: '', status: 'draft' });
    this.selectedCountryCode.set('');
  }

  private resetForm(): void {
    this.editingAdId.set(null);
    this.adForm.reset({ title: '', description: '', country_code: '', city_id: '', status: 'draft' });
    this.selectedCountryCode.set('');
  }

  submitAd(): void {
    if (this.adForm.invalid) {
      this.adForm.markAllAsTouched();
      return;
    }
    const value = this.adForm.getRawValue();
    if (value.status === 'published' && (!value.country_code || !value.city_id)) {
      this.submitError.set($localize`:@@form.locationRequired:Country and city are required to publish an ad.`);
      return;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.submitOk.set(null);

    const commonPayload = {
      title: value.title,
      description: value.description,
      status: value.status,
      country_code: value.country_code || null,
      city_id: value.city_id || null,
    };
    const editingId = this.editingAdId();
    const request$ = editingId
      ? this.adsService.updateAd(editingId, commonPayload)
      : this.adsService.createAd({ ...commonPayload, services: {} });

    request$.subscribe({
      next: (ad) => {
        this.saving.set(false);
        const wasPublished = ad.status === 'pending_review' && value.status === 'published';
        this.submitOk.set(
          wasPublished
            ? $localize`:@@dashboard.adReviewSubmitted:Ad submitted for review.`
            : editingId
              ? $localize`:@@dashboard.adUpdated:Ad updated.`
              : $localize`:@@dashboard.adCreated:Ad created.`
        );
        this.resetForm();
        this.loadAds();
      },
      error: () => {
        this.saving.set(false);
        this.submitError.set(
          editingId
            ? $localize`:@@dashboard.updateAdError:Could not update ad. Check your session and try again.`
            : $localize`:@@dashboard.createAdError:Could not create ad. Check your session and try again.`
        );
      },
    });
  }
}
