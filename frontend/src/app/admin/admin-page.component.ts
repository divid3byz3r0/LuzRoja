import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { AdminService, PremiumGrantPayload } from '../core/services/admin.service';
import { UserService } from '../core/services/user.service';
import { LabelsService } from '../core/services/labels.service';
import { Ad, AdCategory, AdminModel, AdminVerificationRequest, Comment, CurrentUser, PremiumGrant } from '../core/services/api.types';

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
            <form [formGroup]="grantForm" (ngSubmit)="submitGrant()" novalidate>
              <label for="grant-ad" i18n="@@admin.ad">Ad</label>
              <select id="grant-ad" formControlName="adId">
                <option value="" disabled i18n="@@admin.selectAd">Select an ad...</option>
                @for (ad of ads(); track ad.id) {
                  <option [value]="ad.id">{{ ad.title }} ({{ labels.tier(ad.tier) }}, {{ labels.adStatus(ad.status) }})</option>
                }
              </select>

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
              <button type="submit" class="btn" [disabled]="grantSaving()">
                @if (grantSaving()) {<span i18n="@@admin.granting">Granting...</span>} @else {<span i18n="@@admin.grantPremium">Grant premium</span>}
              </button>
            </form>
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
  private readonly fb = inject(NonNullableFormBuilder);
  readonly labels = inject(LabelsService);

  readonly profile = signal<CurrentUser | null>(null);
  readonly profileLoading = signal(false);
  readonly ads = signal<Ad[]>([]);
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

  readonly grantForm = this.fb.group({
    adId: ['', Validators.required],
    tier: this.fb.control<'silver' | 'gold' | 'platinum'>('gold'),
    duration_days: this.fb.control<7 | 15 | 30>(7),
    proof_reference: [''],
    notes: [''],
  });

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (user) {
        this.loadProfile();
      } else {
        this.profile.set(null);
        this.ads.set([]);
        this.grants.set([]);
        this.pending.set([]);
        this.models.set([]);
        this.verificationRequests.set([]);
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

  private loadAdminData(): void {
    forkJoin({
      ads: this.admin.listAds(),
      grants: this.admin.listGrants(),
      pending: this.admin.listComments('pending'),
      models: this.admin.listModels(),
      verification: this.admin.listVerificationRequests('pending'),
    }).subscribe({
      next: ({ ads, grants, pending, models, verification }) => {
        this.ads.set(ads);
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

  adTitle(adId: string): string {
    return this.ads().find((a) => a.id === adId)?.title ?? adId;
  }

  submitGrant(): void {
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
    this.admin.createGrant(value.adId, payload).subscribe({
      next: () => {
        this.grantSaving.set(false);
        this.actionMsg.set($localize`:@@admin.grantSuccess:Premium granted and audited.`);
        this.grantForm.reset({ adId: '', tier: 'gold', duration_days: 7, proof_reference: '', notes: '' });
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
