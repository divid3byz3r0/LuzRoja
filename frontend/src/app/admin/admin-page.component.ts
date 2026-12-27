import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { AdminService, PremiumGrantPayload } from '../core/services/admin.service';
import { UserService } from '../core/services/user.service';
import { Ad, Comment, CurrentUser, PremiumGrant } from '../core/services/api.types';

@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="container page">
      <p class="eyebrow">Admin</p>
      <h1>Moderation & premium grants</h1>
      <p class="muted lead">Admin actions are server-side and audited. Premium is granted only after private off-platform proof verification.</p>

      @if (!auth.ready()) {
        <div class="card state">Checking session...</div>
      } @else if (!auth.user()) {
        <div class="card state">
          <h2>Admin sign in</h2>
          <p class="muted">Sign in with an admin account to continue.</p>
          @if (auth.authError()) {
            <p class="error-text">{{ auth.authError() }}</p>
          }
          <button type="button" class="btn" (click)="auth.signInWithGoogle()">Continue with Google</button>
        </div>
      } @else if (profileLoading()) {
        <div class="card state">Verifying admin access...</div>
      } @else if (!profile()?.is_admin) {
        <div class="card state">
          <h2>Access denied</h2>
          <p class="muted">This account does not have admin access.</p>
        </div>
      } @else {
        <div class="account-bar card">
          <div>
            <strong>{{ profile()?.display_name }}</strong>
            <p class="muted">{{ profile()?.email }} · admin</p>
          </div>
          <button type="button" class="btn btn-secondary" (click)="auth.signOut()">Sign out</button>
        </div>

        @if (error()) {
          <p class="error-text">{{ error() }}</p>
        }
        @if (actionMsg()) {
          <p class="ok-text">{{ actionMsg() }}</p>
        }

        <div class="grid">
          <div class="card panel">
            <h2>Grant premium</h2>
            <form [formGroup]="grantForm" (ngSubmit)="submitGrant()" novalidate>
              <label for="grant-ad">Ad</label>
              <select id="grant-ad" formControlName="adId">
                <option value="" disabled>Select an ad...</option>
                @for (ad of ads(); track ad.id) {
                  <option [value]="ad.id">{{ ad.title }} ({{ ad.tier }}, {{ ad.status }})</option>
                }
              </select>

              <label for="grant-tier">Tier</label>
              <select id="grant-tier" formControlName="tier">
                <option value="silver">Silver</option>
                <option value="gold">Gold</option>
                <option value="platinum">Platinum</option>
              </select>

              <label for="grant-days">Duration</label>
              <select id="grant-days" formControlName="duration_days">
                <option [ngValue]="7">7 days</option>
                <option [ngValue]="15">15 days</option>
                <option [ngValue]="30">30 days</option>
              </select>

              <label for="grant-proof">Proof reference</label>
              <input id="grant-proof" type="text" formControlName="proof_reference" placeholder="e.g. transfer reference" />

              <label for="grant-notes">Notes</label>
              <textarea id="grant-notes" rows="2" formControlName="notes"></textarea>

              @if (grantError()) {
                <p class="error-text">{{ grantError() }}</p>
              }
              <button type="submit" class="btn" [disabled]="grantSaving()">
                {{ grantSaving() ? 'Granting...' : 'Grant premium' }}
              </button>
            </form>
          </div>

          <div class="card panel">
            <h2>Moderation queue ({{ pending().length }})</h2>
            @if (pending().length === 0) {
              <p class="muted">No pending comments.</p>
            } @else {
              <ul class="list">
                @for (comment of pending(); track comment.id) {
                  <li class="row">
                    <div>
                      <strong>{{ comment.author_name || 'Guest' }}</strong>
                      <p class="muted">{{ comment.body }}</p>
                    </div>
                    <div class="actions">
                      <button type="button" class="btn small-btn" (click)="moderate(comment.id, 'approved')">Approve</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="moderate(comment.id, 'rejected')">Reject</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel wide">
            <h2>Premium grant audit</h2>
            @if (grants().length === 0) {
              <p class="muted">No premium grants yet.</p>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ad</th>
                      <th>Tier</th>
                      <th>Days</th>
                      <th>Proof</th>
                      <th>Expires</th>
                      <th>Granted</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (grant of grants(); track grant.id) {
                      <tr>
                        <td>{{ adTitle(grant.ad_id) }}</td>
                        <td>{{ grant.tier }}</td>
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
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem; margin-top: 1rem; align-items: start; }
    .panel { padding: 1.25rem; }
    .panel.wide { grid-column: 1 / -1; }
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
    .small-btn { padding: 0.5rem 0.75rem; min-height: 36px; font-size: 0.85rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border); }
    th { color: var(--text-muted); font-weight: 600; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
  `,
})
export class AdminPageComponent {
  readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly users = inject(UserService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly profile = signal<CurrentUser | null>(null);
  readonly profileLoading = signal(false);
  readonly ads = signal<Ad[]>([]);
  readonly grants = signal<PremiumGrant[]>([]);
  readonly pending = signal<Comment[]>([]);
  readonly error = signal<string | null>(null);
  readonly actionMsg = signal<string | null>(null);
  readonly grantSaving = signal(false);
  readonly grantError = signal<string | null>(null);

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
        this.error.set('Could not load your profile.');
      },
    });
  }

  private loadAdminData(): void {
    forkJoin({
      ads: this.admin.listAds(),
      grants: this.admin.listGrants(),
      pending: this.admin.listComments('pending'),
    }).subscribe({
      next: ({ ads, grants, pending }) => {
        this.ads.set(ads);
        this.grants.set(grants);
        this.pending.set(pending);
      },
      error: () => this.error.set('Could not load admin data.'),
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
        this.actionMsg.set('Premium granted and audited.');
        this.grantForm.reset({ adId: '', tier: 'gold', duration_days: 7, proof_reference: '', notes: '' });
        this.loadAdminData();
      },
      error: () => {
        this.grantSaving.set(false);
        this.grantError.set('Could not grant premium.');
      },
    });
  }

  moderate(commentId: string, status: 'approved' | 'rejected'): void {
    this.actionMsg.set(null);
    this.admin.moderateComment(commentId, status).subscribe({
      next: () => {
        this.actionMsg.set(`Comment ${status}.`);
        this.pending.update((list) => list.filter((c) => c.id !== commentId));
      },
      error: () => this.error.set('Could not moderate comment.'),
    });
  }
}
