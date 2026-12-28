import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { AdminService, PremiumGrantPayload } from '../core/services/admin.service';
import { UserService } from '../core/services/user.service';
import { LabelsService } from '../core/services/labels.service';
import { LocationsService } from '../core/services/locations.service';
import { AdCategory, AdminAd, AdminModel, AdminVerificationRequest, Comment, CurrentUser, LocationCity, LocationCountry, PremiumGrant } from '../core/services/api.types';

@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@admin.eyebrow">Admin</p>
      <h1 i18n="@@admin.title">Moderation & premium grants</h1>
      <p class="muted lead" i18n="@@admin.lead">
        Admin actions are server-side and audited. Premium is granted only after private off-platform proof verification.
      </p>

      @if (!auth.ready() || auth.signingIn()) {
        <div class="card state auth-loading-card" role="status" aria-live="polite" aria-busy="true">
          <span class="auth-spinner" aria-hidden="true"></span>
          <p>@if (auth.signingIn()) {<span i18n="@@auth.signingIn">Signing in...</span>} @else {<span i18n="@@admin.checkingSession">Checking session...</span>}</p>
        </div>
      } @else if (!auth.user()) {
        <div class="card state">
          <h2 i18n="@@admin.signIn">Admin sign in</h2>
          <p class="muted" i18n="@@admin.signInHint">Sign in with an admin account to continue.</p>
          @if (auth.authError()) {
            <p class="error-text">{{ auth.authError() }}</p>
          }
          <button type="button" class="btn" (click)="auth.signInWithGoogle()" i18n="@@auth.continueGoogle">Continue with Google</button>
        </div>
      } @else if (profileLoading()) {
        <div class="card state auth-loading-card" role="status" aria-live="polite" aria-busy="true">
          <span class="auth-spinner" aria-hidden="true"></span>
          <p i18n="@@admin.verifying">Verifying admin access...</p>
        </div>
      } @else if (!profile()?.is_admin) {
        <div class="card state">
          <h2 i18n="@@admin.accessDenied">Access denied</h2>
          <p class="muted" i18n="@@admin.accessDeniedHint">This account does not have admin access.</p>
        </div>
      } @else {
        <div class="account-bar card">
          <div>
            <strong>{{ profile()?.display_name }}</strong>
            <p class="muted">{{ profile()?.email }} · admin</p>
          </div>
          <button type="button" class="btn btn-secondary" (click)="auth.signOut()" i18n="@@auth.signOut">Sign out</button>
        </div>

        @if (error()) {
          <p class="error-text">{{ error() }}</p>
        }
        @if (actionMsg()) {
          <p class="ok-text">{{ actionMsg() }}</p>
        }

        <div class="stack">
          <div class="card panel">
            <h2 i18n="@@admin.grantPremium">Grant premium</h2>
            <div class="filters-grid">
              <div>
                <label for="grant-filter-country" i18n="@@filters.country">Country</label>
                <select id="grant-filter-country" [value]="filterCountry()" (change)="onGrantFilterCountry($any($event.target).value)">
                  <option value="" i18n="@@filters.allCountries">All countries</option>
                  @for (c of countries(); track c.code) {
                    <option [value]="c.code">{{ localized(c) }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="grant-filter-city" i18n="@@filters.city">City</label>
                <select id="grant-filter-city" [value]="filterCity()" (change)="onGrantFilterCity($any($event.target).value)">
                  <option value="" i18n="@@filters.allCities">All cities</option>
                  @for (ct of filterCities(); track ct.slug) {
                    <option [value]="ct.slug">{{ localized(ct) }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="grant-filter-name" i18n="@@admin.filterModelName">Model name</label>
                <input id="grant-filter-name" type="text" [value]="filterModelName()" (input)="onGrantFilterInput('name', $event)" />
              </div>
              <div>
                <label for="grant-filter-email" i18n="@@admin.filterModelEmail">Model email</label>
                <input id="grant-filter-email" type="email" [value]="filterModelEmail()" (input)="onGrantFilterInput('email', $event)" />
              </div>
              <div>
                <label for="grant-filter-phone" i18n="@@admin.filterPhone">Phone number</label>
                <input id="grant-filter-phone" type="tel" [value]="filterModelPhone()" (input)="onGrantFilterInput('phone', $event)" />
              </div>
            </div>

            @if (grantAds().length === 0) {
              <p class="muted" i18n="@@admin.noPublishedAds">No published ads match these filters.</p>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th i18n="@@admin.ad">Ad</th>
                      <th i18n="@@admin.model">Model</th>
                      <th i18n="@@admin.email">Email</th>
                      <th i18n="@@admin.filterPhone">Phone number</th>
                      <th i18n="@@admin.location">Location</th>
                      <th i18n="@@admin.created">Created</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (ad of grantAds(); track ad.id) {
                      <tr>
                        <td>{{ ad.title }}</td>
                        <td>{{ ad.model_display_name || '—' }}</td>
                        <td>{{ ad.model_email || '—' }}</td>
                        <td>{{ ad.model_phone_number || '—' }}</td>
                        <td>{{ ad.city_name || '—' }}@if (ad.country_name) {, {{ ad.country_name }}}</td>
                        <td>{{ ad.created_at | date: 'mediumDate' }}</td>
                        <td class="cell-action">
                          <button type="button" class="btn small-btn" (click)="openGrantModal(ad)" i18n="@@admin.grantPremium">Grant premium</button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (grantTotal() > 0) {
              <div class="pager">
                <span class="muted small"><span i18n="@@admin.pagerShowing">Showing</span> {{ grantRangeStart() }}–{{ grantRangeEnd() }} <span i18n="@@admin.pagerOf">of</span> {{ grantTotal() }}</span>
                <div class="pager-controls">
                  <select [value]="grantPageSize()" (change)="onGrantPageSizeChange($any($event.target).value)" aria-label="Page size" i18n-aria-label="@@admin.pageSizeLabel">
                    @for (size of grantPageSizeOptions; track size) {
                      <option [value]="size">{{ size }}</option>
                    }
                  </select>
                  <button type="button" class="btn btn-secondary small-btn" [disabled]="grantPage() <= 1" (click)="goToGrantPage(grantPage() - 1)" i18n="@@admin.prevPage">Previous</button>
                  <span class="muted small"><span i18n="@@admin.pageLabel">Page</span> {{ grantPage() }} <span i18n="@@admin.ofLabel">of</span> {{ grantTotalPages() }}</span>
                  <button type="button" class="btn btn-secondary small-btn" [disabled]="grantPage() >= grantTotalPages()" (click)="goToGrantPage(grantPage() + 1)" i18n="@@admin.nextPage">Next</button>
                </div>
              </div>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.pendingComments">Moderation queue ({{ pending().length }})</h2>
            @if (pending().length === 0) {
              <p class="muted" i18n="@@admin.noPendingComments">No pending comments.</p>
            } @else {
              <ul class="list">
                @for (comment of pending(); track comment.id) {
                  <li class="row">
                    <div>
                      <strong>@if (comment.author_name) {{{ comment.author_name }}} @else {<span i18n="@@admin.guest">Guest</span>}</strong>
                      <p class="muted">{{ comment.body }}</p>
                    </div>
                    <div class="actions">
                      <button type="button" class="btn small-btn" (click)="moderate(comment.id, 'approved')" i18n="@@admin.approve">Approve</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="moderate(comment.id, 'rejected')" i18n="@@admin.reject">Reject</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.pendingAds">Pending ads ({{ pendingAds().length }})</h2>
            @if (pendingAds().length === 0) {
              <p class="muted" i18n="@@admin.noPendingAds">No ads awaiting review.</p>
            } @else {
              <ul class="list">
                @for (ad of pendingAds(); track ad.id) {
                  <li class="row">
                    <div>
                      <strong>{{ ad.title }}</strong>
                      <p class="muted">{{ ad.city_name }}, {{ ad.country_name }} · {{ ad.category ? labels.category(ad.category) : '' }}</p>
                    </div>
                    <div class="actions">
                      <button type="button" class="btn small-btn" (click)="moderateAd(ad.id, 'published')" i18n="@@admin.publish">Publish</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="moderateAd(ad.id, 'draft')" i18n="@@admin.sendToDraft">Draft</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.verificationQueue">Verification requests ({{ verificationRequests().length }})</h2>
            @if (verificationRequests().length === 0) {
              <p class="muted" i18n="@@admin.noVerifications">No pending verification requests.</p>
            } @else {
              <ul class="list">
                @for (req of verificationRequests(); track req.id) {
                  <li class="row">
                    <div>
                      <strong>{{ req.model_display_name }} ({{ req.model_email }})</strong>
                      <p class="muted"><span i18n="@@admin.codeLabel">Code:</span> {{ req.reference_code }}</p>
                      <p class="doc-links">
                        @if (req.id_document_ref) {
                          <span class="doc-link">
                            <span i18n="@@admin.idLabel">ID:</span>
                            @if (documentUrls()[req.id + ':id_document']; as url) {
                              <a [href]="url" target="_blank" rel="noopener" i18n="@@admin.openId">Open ID document</a>
                            } @else {
                              <button type="button" class="link-btn" (click)="loadDocumentUrl(req.id, 'id_document')" i18n="@@admin.loadId">Load ID link</button>
                            }
                          </span>
                        }
                        @if (req.selfie_ref) {
                          <span class="doc-link">
                            <span i18n="@@admin.selfieLabel">Selfie:</span>
                            @if (documentUrls()[req.id + ':selfie']; as url) {
                              <a [href]="url" target="_blank" rel="noopener" i18n="@@admin.openSelfie">Open selfie</a>
                            } @else {
                              <button type="button" class="link-btn" (click)="loadDocumentUrl(req.id, 'selfie')" i18n="@@admin.loadSelfie">Load selfie link</button>
                            }
                          </span>
                        }
                      </p>
                      <label class="sr-only-label" [attr.for]="'decision-note-' + req.id" i18n="@@admin.decisionNote">Decision note</label>
                      <input
                        [id]="'decision-note-' + req.id"
                        type="text"
                        class="decision-note"
                        placeholder="Optional note for the model"
                        i18n-placeholder="@@admin.decisionNotePlaceholder"
                        [value]="decisionNotes()[req.id] || ''"
                        (input)="setDecisionNote(req.id, $any($event.target).value)"
                      />
                    </div>
                    <div class="actions">
                      <button type="button" class="btn small-btn" (click)="decideVerification(req.id, 'approve')" i18n="@@admin.approve">Approve</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="decideVerification(req.id, 'reject')" i18n="@@admin.reject">Reject</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.models">Models</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th i18n="@@admin.modelName">Name</th>
                    <th i18n="@@admin.email">Email</th>
                    <th i18n="@@admin.category">Gender</th>
                    <th i18n="@@admin.verification">Verification</th>
                  </tr>
                </thead>
                <tbody>
                  @for (model of models(); track model.id) {
                    <tr>
                      <td>{{ model.display_name }}</td>
                      <td>{{ model.email }}</td>
                      <td>
                        <select [value]="model.category" (change)="changeCategory(model.id, $any($event.target).value)" aria-label="Gender" i18n-aria-label="@@admin.category">
                          <option value="female" i18n="@@category.female">Women</option>
                          <option value="male" i18n="@@category.male">Men</option>
                          <option value="trans" i18n="@@category.trans">Trans</option>
                        </select>
                      </td>
                      <td>{{ labels.verificationStatus(model.verification_status) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.grantAudit">Premium grant audit</h2>
            @if (grants().length === 0) {
              <p class="muted" i18n="@@admin.noGrants">No premium grants yet.</p>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th i18n="@@admin.ad">Ad</th>
                      <th i18n="@@admin.tier">Tier</th>
                      <th i18n="@@admin.duration">Duration</th>
                      <th i18n="@@admin.proofRef">Proof reference</th>
                      <th i18n="@@admin.expires">Expires</th>
                      <th i18n="@@admin.granted">Granted</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (grant of grants(); track grant.id) {
                      <tr>
                        <td>{{ adTitle(grant.ad_id) }}</td>
                        <td>{{ labels.tier(grant.tier) }}</td>
                        <td>{{ grant.duration_days }}</td>
                        <td>{{ grant.proof_reference || '—' }}</td>
                        <td>{{ grant.expires_at | date: 'medium' }}</td>
                        <td>{{ grant.created_at | date: 'medium' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>

        @if (grantModalAd(); as ad) {
          <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="grant-modal-title" (click)="onGrantBackdropClick($event)">
            <div class="modal card">
              <h2 id="grant-modal-title" i18n="@@admin.grantPremium">Grant premium</h2>
              <p class="modal-ad-title"><strong>{{ ad.title }}</strong></p>
              <p class="muted small">{{ ad.model_display_name || '—' }} · {{ ad.model_email || '—' }} · {{ ad.model_phone_number || '—' }}</p>
              <form [formGroup]="grantForm" (ngSubmit)="submitGrant()" novalidate>
                <label for="grant-tier" i18n="@@admin.tier">Tier</label>
                <select id="grant-tier" formControlName="tier">
                  <option value="silver" i18n="@@tier.silver">Silver</option>
                  <option value="gold" i18n="@@tier.gold">Gold</option>
                  <option value="platinum" i18n="@@tier.platinum">Platinum</option>
                </select>

                <label for="grant-days" i18n="@@admin.duration">Duration</label>
                <select id="grant-days" formControlName="duration_days">
                  <option [ngValue]="7" i18n="@@admin.days7">7 days</option>
                  <option [ngValue]="15" i18n="@@admin.days15">15 days</option>
                  <option [ngValue]="30" i18n="@@admin.days30">30 days</option>
                </select>

                <label for="grant-proof" i18n="@@admin.proofRef">Proof reference</label>
                <input id="grant-proof" type="text" formControlName="proof_reference" />

                <label for="grant-notes" i18n="@@admin.notes">Notes</label>
                <textarea id="grant-notes" rows="2" formControlName="notes"></textarea>

                @if (grantError()) {
                  <p class="error-text">{{ grantError() }}</p>
                }
                <div class="actions modal-actions">
                  <button type="button" class="btn btn-secondary" (click)="closeGrantModal()" i18n="@@admin.cancel">Cancel</button>
                  <button type="submit" class="btn" [disabled]="grantSaving()">
                    @if (grantSaving()) {<span i18n="@@admin.granting">Granting...</span>} @else {<span i18n="@@admin.grantPremium">Grant premium</span>}
                  </button>
                </div>
              </form>
            </div>
          </div>
        }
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
    .stack { display: flex; flex-direction: column; gap: 1rem; margin-top: 1rem; }
    .panel { padding: 1.25rem; width: 100%; }
    .panel h2 { margin: 0 0 0.75rem; font-size: 1.2rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin: 0.75rem 0 0.3rem; }
    input, textarea, select { width: 100%; padding: 0.65rem 0.75rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    button[type='submit'] { margin-top: 1rem; width: 100%; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.75rem; }
    .row { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .row p { margin: 0.25rem 0 0; }
    .actions { display: flex; gap: 0.5rem; }
    .doc-links { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.35rem 0 0; font-size: 0.82rem; }
    .doc-link { display: inline-flex; gap: 0.35rem; align-items: center; }
    .doc-link a { color: #fff; text-decoration: underline; }
    .link-btn { background: none; border: 1px solid var(--border); color: var(--text); border-radius: 4px; padding: 0.25rem 0.5rem; cursor: pointer; font-size: 0.78rem; }
    .link-btn:hover { border-color: var(--accent); }
    .decision-note { margin-top: 0.4rem; }
    .filters-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
    .filters-grid label { margin-top: 0; }
    .cell-action { white-space: nowrap; width: 1%; }
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 0.9rem; }
    .pager-controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .pager-controls select { width: auto; min-height: 36px; padding: 0.35rem 0.5rem; }
    .pager-controls .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(10,10,10,0.82); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 1rem; overflow-y: auto; }
    .modal { width: min(100%, 520px); max-height: 90vh; overflow-y: auto; padding: 1.5rem; }
    .modal h2 { margin: 0 0 0.5rem; font-size: 1.3rem; }
    .modal-ad-title { margin: 0 0 0.25rem; }
    .modal .small { margin: 0 0 0.5rem; }
    .modal-actions { justify-content: flex-end; margin-top: 1.1rem; }
    .modal-actions .btn { margin-top: 0; }
    .sr-only-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
    .small-btn { padding: 0.5rem 0.75rem; min-height: 36px; font-size: 0.85rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border); }
    th { color: var(--text-muted); font-weight: 600; }
    td select { min-width: 120px; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
  `,
})
export class AdminPageComponent {
  readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly users = inject(UserService);
  private readonly locationsService = inject(LocationsService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly locale = inject(LOCALE_ID);
  readonly labels = inject(LabelsService);

  readonly profile = signal<CurrentUser | null>(null);
  readonly profileLoading = signal(false);
  readonly ads = signal<AdminAd[]>([]);
  readonly grantAds = signal<AdminAd[]>([]);
  readonly grantTotal = signal(0);
  readonly grantPage = signal(1);
  readonly grantPageSize = signal(10);
  readonly grantPageSizeOptions = [10, 20, 50];
  readonly grantModalAd = signal<AdminAd | null>(null);
  readonly countries = signal<LocationCountry[]>([]);
  readonly filterCountry = signal('');
  readonly filterCity = signal('');
  readonly filterModelName = signal('');
  readonly filterModelEmail = signal('');
  readonly filterModelPhone = signal('');
  readonly grants = signal<PremiumGrant[]>([]);
  readonly pending = signal<Comment[]>([]);
  readonly models = signal<AdminModel[]>([]);
  readonly verificationRequests = signal<AdminVerificationRequest[]>([]);
  readonly documentUrls = signal<Record<string, string>>({});
  readonly decisionNotes = signal<Record<string, string>>({});
  readonly error = signal<string | null>(null);
  readonly actionMsg = signal<string | null>(null);
  readonly grantSaving = signal(false);
  readonly grantError = signal<string | null>(null);

  readonly pendingAds = computed(() => this.ads().filter((a) => a.status === 'pending_review'));
  readonly grantTotalPages = computed(() => Math.max(1, Math.ceil(this.grantTotal() / this.grantPageSize())));
  readonly grantRangeStart = computed(() => (this.grantTotal() === 0 ? 0 : (this.grantPage() - 1) * this.grantPageSize() + 1));
  readonly grantRangeEnd = computed(() => Math.min(this.grantPage() * this.grantPageSize(), this.grantTotal()));
  readonly filterCities = computed<LocationCity[]>(() => {
    const country = this.countries().find((c) => c.code === this.filterCountry());
    return country ? country.cities : [];
  });

  readonly grantForm = this.fb.group({
    tier: this.fb.control<'silver' | 'gold' | 'platinum'>('gold'),
    duration_days: this.fb.control<7 | 15 | 30>(7),
    proof_reference: [''],
    notes: [''],
  });

  constructor() {
    this.locationsService.getLocations().subscribe({
      next: (countries) => this.countries.set(countries),
      error: () => this.countries.set([]),
    });

    effect(() => {
      const user = this.auth.user();
      if (user) {
        this.loadProfile();
      } else {
        this.profile.set(null);
        this.ads.set([]);
        this.grantAds.set([]);
        this.grants.set([]);
        this.pending.set([]);
        this.models.set([]);
        this.verificationRequests.set([]);
        this.grantModalAd.set(null);
      }
    });
  }

  private loadProfile(): void {
    this.profileLoading.set(true);
    this.error.set(null);
    this.users.getMe().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileLoading.set(false);
        if (profile.is_admin) this.loadAdminData();
      },
      error: () => {
        this.profileLoading.set(false);
        this.error.set($localize`:@@admin.loadProfileError:Could not load your profile.`);
      },
    });
  }

  private buildGrantFilters() {
    return {
      status: 'published' as const,
      country: this.filterCountry() || undefined,
      city: this.filterCity() || undefined,
      model_name: this.filterModelName().trim() || undefined,
      model_email: this.filterModelEmail().trim() || undefined,
      model_phone: this.filterModelPhone().trim() || undefined,
    };
  }

  private loadGrantAds(): void {
    const filters = {
      ...this.buildGrantFilters(),
      page: this.grantPage(),
      pageSize: this.grantPageSize(),
    };
    this.admin.listAds(filters).subscribe({
      next: (page) => {
        this.grantAds.set(page.items);
        this.grantTotal.set(page.total);
        const maxPage = Math.max(1, Math.ceil(page.total / this.grantPageSize()));
        if (this.grantPage() > maxPage) {
          this.grantPage.set(maxPage);
          this.loadGrantAds();
        }
      },
      error: () => this.error.set($localize`:@@admin.loadDataError:Could not load admin data.`),
    });
  }

  private loadAdminData(): void {
    forkJoin({
      ads: this.admin.listAds({ pageSize: 100 }),
      grantAds: this.admin.listAds({
        ...this.buildGrantFilters(),
        page: this.grantPage(),
        pageSize: this.grantPageSize(),
      }),
      grants: this.admin.listGrants(),
      pending: this.admin.listComments('pending'),
      models: this.admin.listModels(),
      verification: this.admin.listVerificationRequests('pending'),
    }).subscribe({
      next: ({ ads, grantAds, grants, pending, models, verification }) => {
        this.ads.set(ads.items);
        this.grantAds.set(grantAds.items);
        this.grantTotal.set(grantAds.total);
        this.grants.set(grants);
        this.pending.set(pending);
        this.models.set(models);
        this.verificationRequests.set(verification);
        this.documentUrls.set({});
        this.decisionNotes.set({});
      },
      error: () => this.error.set($localize`:@@admin.loadDataError:Could not load admin data.`),
    });
  }

  localized(item: LocationCountry | LocationCity): string {
    return this.locale.startsWith('es') ? item.name_es : item.name_en;
  }

  onGrantFilterCountry(code: string): void {
    this.filterCountry.set(code);
    this.filterCity.set('');
    this.grantPage.set(1);
    this.loadGrantAds();
  }

  onGrantFilterCity(slug: string): void {
    this.filterCity.set(slug);
    this.grantPage.set(1);
    this.loadGrantAds();
  }

  onGrantFilterInput(kind: 'name' | 'email' | 'phone', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (kind === 'name') this.filterModelName.set(value);
    else if (kind === 'email') this.filterModelEmail.set(value);
    else this.filterModelPhone.set(value);
    this.grantPage.set(1);
    this.loadGrantAds();
  }

  goToGrantPage(page: number): void {
    const clamped = Math.min(Math.max(1, page), this.grantTotalPages());
    if (clamped === this.grantPage()) return;
    this.grantPage.set(clamped);
    this.loadGrantAds();
  }

  onGrantPageSizeChange(value: string): void {
    const size = Number(value);
    if (![10, 20, 50].includes(size)) return;
    this.grantPageSize.set(size);
    this.grantPage.set(1);
    this.loadGrantAds();
  }

  openGrantModal(ad: AdminAd): void {
    this.grantError.set(null);
    this.actionMsg.set(null);
    this.grantModalAd.set(ad);
    this.grantForm.reset({ tier: 'gold', duration_days: 7, proof_reference: '', notes: '' });
  }

  closeGrantModal(): void {
    this.grantModalAd.set(null);
    this.grantError.set(null);
  }

  onGrantBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeGrantModal();
  }

  adTitle(adId: string): string {
    return this.ads().find((a) => a.id === adId)?.title ?? this.grantAds().find((a) => a.id === adId)?.title ?? adId;
  }

  submitGrant(): void {
    const ad = this.grantModalAd();
    if (!ad) return;
    if (this.grantForm.invalid) {
      this.grantForm.markAllAsTouched();
      return;
    }
    const value = this.grantForm.getRawValue();
    this.grantSaving.set(true);
    this.grantError.set(null);
    this.actionMsg.set(null);
    const payload: PremiumGrantPayload = {
      tier: value.tier,
      duration_days: value.duration_days,
      proof_reference: value.proof_reference || null,
      notes: value.notes || null,
    };
    this.admin.createGrant(ad.id, payload).subscribe({
      next: () => {
        this.grantSaving.set(false);
        this.actionMsg.set($localize`:@@admin.grantSuccess:Premium granted and audited.`);
        this.closeGrantModal();
        this.loadAdminData();
      },
      error: () => {
        this.grantSaving.set(false);
        this.grantError.set($localize`:@@admin.grantError:Could not grant premium.`);
      },
    });
  }

  moderate(commentId: string, status: 'approved' | 'rejected'): void {
    this.actionMsg.set(null);
    this.admin.moderateComment(commentId, status).subscribe({
      next: () => {
        this.actionMsg.set(status === 'approved' ? $localize`:@@admin.commentApproved:Comment approved.` : $localize`:@@admin.commentRejected:Comment rejected.`);
        this.pending.update((list) => list.filter((c) => c.id !== commentId));
      },
      error: () => this.error.set($localize`:@@admin.commentModerateError:Could not moderate comment.`),
    });
  }

  moderateAd(adId: string, status: 'published' | 'draft'): void {
    this.actionMsg.set(null);
    this.admin.moderateAd(adId, status).subscribe({
      next: () => {
        this.actionMsg.set($localize`:@@admin.adStatusUpdated:Ad status updated.`);
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.adModerateError:Could not moderate ad.`),
    });
  }

  setDecisionNote(requestId: string, value: string): void {
    this.decisionNotes.update((notes) => ({ ...notes, [requestId]: value }));
  }

  loadDocumentUrl(requestId: string, kind: 'id_document' | 'selfie'): void {
    this.error.set(null);
    this.admin.getVerificationDocumentUrl(requestId, kind).subscribe({
      next: ({ url }) => this.documentUrls.update((urls) => ({ ...urls, [`${requestId}:${kind}`]: url })),
      error: () => this.error.set($localize`:@@admin.documentLinkError:Could not load document link.`),
    });
  }

  decideVerification(requestId: string, action: 'approve' | 'reject'): void {
    this.actionMsg.set(null);
    const decisionNote = this.decisionNotes()[requestId] || undefined;
    this.admin.decideVerification(requestId, action, decisionNote).subscribe({
      next: () => {
        this.actionMsg.set(action === 'approve' ? $localize`:@@admin.verificationApproved:Verification approved.` : $localize`:@@admin.verificationRejected:Verification rejected.`);
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.verificationUpdateError:Could not update verification request.`),
    });
  }

  changeCategory(modelId: string, category: AdCategory): void {
    this.actionMsg.set(null);
    this.admin.updateModelCategory(modelId, category).subscribe({
      next: () => {
        this.actionMsg.set($localize`:@@admin.categoryUpdated:Category updated.`);
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.categoryUpdateError:Could not update category.`),
    });
  }
}
