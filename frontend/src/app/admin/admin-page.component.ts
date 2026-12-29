import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { AdminService, PremiumGrantPayload } from '../core/services/admin.service';
import { UserService } from '../core/services/user.service';
import { LabelsService } from '../core/services/labels.service';
import { LocationsService } from '../core/services/locations.service';
import { SeoService } from '../core/services/seo.service';
import { AdCategory, AdminAd, AdminDuplicateMediaGroup, AdminMedia, AdminModel, AdminStats, AdminVerificationRequest, AuditLogEntry, Comment, ContactCategory, ContactMessage, ContactStatus, CurrentUser, LocationCity, LocationCountry, PremiumGrant, Report } from '../core/services/api.types';

@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, RouterLink],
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

        @if (stats(); as s) {
          <div class="stats-grid">
            <div class="card stat">
              <span class="stat-value">{{ s.models_total }}</span>
              <span class="stat-label" i18n="@@admin.statsModels">Models</span>
              <span class="stat-sub"><span i18n="@@admin.statsVerified">Verified</span>: {{ s.models_verified }}</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.ads_published }}</span>
              <span class="stat-label" i18n="@@admin.statsPublishedAds">Published ads</span>
              <span class="stat-sub"><span i18n="@@admin.statsPendingReview">Pending review</span>: {{ s.ads_pending_review }}</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.ads_premium }}</span>
              <span class="stat-label" i18n="@@admin.statsPremiumAds">Premium ads</span>
              <span class="stat-sub"><span i18n="@@admin.statsTotalAds">Total ads</span>: {{ s.ads_total }}</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.ad_views_total }}</span>
              <span class="stat-label" i18n="@@admin.statsAdViews">Ad views</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.pending_comments }}</span>
              <span class="stat-label" i18n="@@admin.statsPendingComments">Pending comments</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.pending_media }}</span>
              <span class="stat-label" i18n="@@admin.statsPendingMedia">Pending media</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.pending_verifications }}</span>
              <span class="stat-label" i18n="@@admin.statsPendingVerifications">Pending verifications</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.open_reports }}</span>
              <span class="stat-label" i18n="@@admin.statsOpenReports">Open reports</span>
            </div>
            <div class="card stat">
              <span class="stat-value">{{ s.new_contact_messages }}</span>
              <span class="stat-label" i18n="@@admin.statsNewMessages">New messages</span>
            </div>
          </div>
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
                      <th i18n="@@admin.currentPlan">Current plan</th>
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
                        <td>
                          <div class="plan-cell">
                            <span class="badge" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                            @if (ad.premium_expires_at) {
                              <span class="muted small"><span i18n="@@admin.planExpiresLabel">Expires</span> {{ ad.premium_expires_at | date: 'mediumDate' }}</span>
                            }
                          </div>
                        </td>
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
                      @if (ad.description) {
                        <p class="ad-full-text">{{ ad.description }}</p>
                      }
                      @if (serviceTags(ad).length) {
                        <div class="ad-services">
                          <span class="muted small" i18n="@@admin.servicesLabel">Services:</span>
                          <div class="ad-service-tags">
                            @for (tag of serviceTags(ad); track tag) {
                              <span class="ad-service-tag">{{ tag }}</span>
                            }
                          </div>
                        </div>
                      }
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
            <h2 i18n="@@admin.mediaQueue">Media moderation ({{ mediaQueue().length }})</h2>
            @if (mediaQueue().length === 0) {
              <p class="muted" i18n="@@admin.noPendingMedia">No pending media.</p>
            } @else {
              <ul class="list">
                @for (media of mediaQueue(); track media.id) {
                  <li class="row media-review-row">
                    <div class="media-preview">
                      @if (media.type === 'photo') {
                        <img [src]="media.url" alt="" loading="lazy" />
                      } @else {
                        <video [src]="media.url" [poster]="media.thumbnail_url || undefined" preload="metadata" controls></video>
                      }
                    </div>
                    <div class="media-meta">
                      <strong>{{ media.model_display_name || '—' }} ({{ media.model_email || '—' }})</strong>
                      <p class="muted small">{{ labels.mediaStatus(media.status) }} · {{ media.type }}</p>
                      <div class="actions">
                        <button type="button" class="btn small-btn" (click)="moderateMedia(media.id, 'approve')" i18n="@@admin.approve">Approve</button>
                        <button type="button" class="btn btn-secondary small-btn" (click)="moderateMedia(media.id, 'reject')" i18n="@@admin.reject">Reject</button>
                      </div>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.duplicateMedia">Duplicate media</h2>
            @if (duplicateMedia().length === 0) {
              <p class="muted" i18n="@@admin.noDuplicates">No duplicate media detected.</p>
            } @else {
              @for (group of duplicateMedia(); track group.perceptual_hash) {
                <div class="duplicate-group">
                  <p class="muted small"><span i18n="@@admin.perceptualHash">Perceptual hash:</span> {{ group.perceptual_hash }} · {{ group.count }}</p>
                  <ul class="list">
                    @for (media of group.items; track media.id) {
                      <li class="row media-review-row">
                        <div class="media-preview">
                          @if (media.type === 'photo') {
                            <img [src]="media.url" alt="" loading="lazy" />
                          } @else {
                            <video [src]="media.url" [poster]="media.thumbnail_url || undefined" preload="metadata" controls></video>
                          }
                        </div>
                        <div class="media-meta">
                          <strong>{{ media.model_display_name || '—' }} ({{ media.model_email || '—' }})</strong>
                          <p class="muted small">{{ labels.mediaStatus(media.status) }} · {{ media.type }}</p>
                          <div class="actions">
                            @if (media.status !== 'rejected') {
                              <button type="button" class="btn btn-secondary small-btn" (click)="moderateMedia(media.id, 'reject')" i18n="@@admin.reject">Reject</button>
                            }
                          </div>
                        </div>
                      </li>
                    }
                  </ul>
                </div>
              }
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.reportsQueue">Reports ({{ reports().length }})</h2>
            @if (reports().length === 0) {
              <p class="muted" i18n="@@admin.noReports">No open reports.</p>
            } @else {
              <ul class="list">
                @for (report of reports(); track report.id) {
                  <li class="row">
                    <div>
                      <strong>{{ report.reason }} · {{ report.target_type }}</strong>
                      <p class="muted">{{ report.target_context || report.target_id }}</p>
                      @if (report.details) {
                        <p>{{ report.details }}</p>
                      }
                      @if (report.owner_model_id) {
                        <p class="muted small"><span i18n="@@admin.ownerLabel">Owner:</span> {{ report.owner_display_name || '—' }} ({{ report.owner_email || '—' }})</p>
                      }
                      @if (report.reporter_name || report.reporter_email) {
                        <p class="muted small">{{ report.reporter_name || '' }} {{ report.reporter_email || '' }}</p>
                      }
                      <label class="sr-only-label" [attr.for]="'resolution-note-' + report.id" i18n="@@admin.resolutionNote">Resolution note</label>
                      <input
                        [id]="'resolution-note-' + report.id"
                        type="text"
                        class="decision-note"
                        placeholder="Resolution note (optional)"
                        i18n-placeholder="@@admin.resolutionNotePlaceholder"
                        [value]="resolutionNotes()[report.id] || ''"
                        (input)="setResolutionNote(report.id, $any($event.target).value)"
                      />
                    </div>
                    <div class="actions">
                      @if (report.owner_model_id) {
                        <button type="button" class="btn btn-secondary small-btn" (click)="suspendFromReport(report)" i18n="@@admin.suspendOwner">Suspend owner</button>
                      }
                      <button type="button" class="btn small-btn" (click)="resolveReport(report.id, 'resolved')" i18n="@@admin.resolve">Resolve</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="resolveReport(report.id, 'dismissed')" i18n="@@admin.dismiss">Dismiss</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.contactMessages">Contact messages ({{ contactMessages().length }})</h2>
            @if (contactMessages().length === 0) {
              <p class="muted" i18n="@@admin.noContactMessages">No contact messages.</p>
            } @else {
              <ul class="list">
                @for (message of contactMessages(); track message.id) {
                  <li class="row">
                    <div>
                      <strong>{{ categoryLabel(message.category) }} · {{ message.name }} ({{ message.email }})</strong>
                      <p class="muted">{{ message.message }}</p>
                      <p class="muted small">{{ message.created_at | date: 'medium' }} · {{ contactStatusLabel(message.status) }}</p>
                    </div>
                    <div class="actions">
                      @if (message.status === 'new') {
                        <button type="button" class="btn btn-secondary small-btn" (click)="updateContactMessage(message.id, 'read')" i18n="@@admin.markRead">Mark read</button>
                      }
                      @if (message.status !== 'resolved') {
                        <button type="button" class="btn small-btn" (click)="updateContactMessage(message.id, 'resolved')" i18n="@@admin.resolve">Resolve</button>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.verificationQueue">Verification requests ({{ verificationRequests().length }})</h2>
            <div class="queue-filter">
              <label for="verification-status-filter" i18n="@@admin.verificationStatus">Verification status</label>
              <select id="verification-status-filter" [value]="verificationStatus()" (change)="onVerificationStatusChange($any($event.target).value)">
                <option value="pending" i18n="@@admin.statusPending">Pending</option>
                <option value="approved" i18n="@@admin.statusApproved">Approved</option>
                <option value="rejected" i18n="@@admin.statusRejected">Rejected</option>
                <option value="all" i18n="@@admin.allStatuses">All</option>
              </select>
            </div>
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
                            <span i18n="@@admin.selfieLabel">Photo with code:</span>
                            @if (documentUrls()[req.id + ':selfie']; as url) {
                              <a [href]="url" target="_blank" rel="noopener" i18n="@@admin.openSelfie">Open photo with code</a>
                            } @else {
                              <button type="button" class="link-btn" (click)="loadDocumentUrl(req.id, 'selfie')" i18n="@@admin.loadSelfie">Load photo with code link</button>
                            }
                          </span>
                        }
                      </p>
                      @if (!req.selfie_ref) {
                        <p class="error-text" i18n="@@admin.missingCodePhoto">Photo with code not uploaded yet.</p>
                      }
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
                      @if (req.id_document_ref || req.selfie_ref) {
                        <button type="button" class="btn btn-secondary small-btn" (click)="purgeVerification(req.id)" i18n="@@admin.purgeDocs">Purge docs</button>
                      }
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
                    <th i18n="@@admin.source">Source</th>
                    <th i18n="@@admin.referral">Referral</th>
                    <th i18n="@@admin.category">Gender</th>
                    <th i18n="@@admin.verification">Verification</th>
                    <th i18n="@@admin.status">Status</th>
                    <th i18n="@@admin.actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (model of models(); track model.id) {
                    <tr>
                      <td>{{ model.display_name }}</td>
                      <td>{{ model.email }}</td>
                      <td class="source-cell">{{ acquisitionSource(model) }}</td>
                      <td class="source-cell">
                        <strong>{{ model.referral_code }}</strong>
                        @if (model.referred_by_model_name) {
                          <div class="muted"><span i18n="@@admin.referredBy">Referred by</span>: {{ model.referred_by_model_name }}</div>
                        }
                        @if (model.referral_signups > 0) {
                          <div class="muted"><span i18n="@@admin.signups">Signups</span>: {{ model.referral_signups }}</div>
                        }
                      </td>
                      <td>
                        <select [value]="model.category" (change)="changeCategory(model.id, $any($event.target).value)" aria-label="Gender" i18n-aria-label="@@admin.category">
                          <option value="female" i18n="@@category.female">Woman</option>
                          <option value="male" i18n="@@category.male">Man</option>
                          <option value="trans" i18n="@@category.trans">Trans</option>
                        </select>
                      </td>
                      <td>{{ labels.verificationStatus(model.verification_status) }}</td>
                      <td>{{ labels.accountStatus(model.account_status) }}</td>
                      <td>
                        <div class="actions">
                          @if (model.profile_ad_id) {
                            <a class="btn btn-secondary small-btn" [routerLink]="['/ads', model.profile_ad_id]" target="_blank" rel="noopener" i18n="@@admin.viewProfile">View profile</a>
                          } @else {
                            <button type="button" class="btn btn-secondary small-btn" disabled title="This model has no ads yet." i18n-title="@@admin.noAdsYet" i18n="@@admin.viewProfile">View profile</button>
                          }
                          @if (model.account_status === 'active') {
                            <button type="button" class="btn btn-secondary small-btn" (click)="toggleSuspend(model)" i18n="@@admin.suspend">Suspend</button>
                          } @else {
                            <button type="button" class="btn small-btn" (click)="toggleSuspend(model)" i18n="@@admin.reactivate">Reactivate</button>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="card panel">
            <h2 i18n="@@admin.auditLogTitle">Audit log (latest {{ auditLogs().length }})</h2>
            @if (auditLogs().length === 0) {
              <p class="muted" i18n="@@admin.noAuditLogs">No audit entries yet.</p>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th i18n="@@admin.auditTime">Time</th>
                      <th i18n="@@admin.auditAction">Action</th>
                      <th i18n="@@admin.auditEntity">Entity</th>
                      <th i18n="@@admin.auditDetails">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (entry of auditLogs(); track entry.id) {
                      <tr>
                        <td>{{ entry.created_at | date: 'medium' }}</td>
                        <td>{{ entry.action }}</td>
                        <td>{{ entry.entity_type }}: {{ entry.entity_id }}</td>
                        <td class="audit-details">{{ detailsText(entry) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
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
              <p class="muted small plan-cell">
                <span i18n="@@admin.currentPlan">Current plan</span>:
                <span class="badge" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                @if (ad.premium_expires_at) {
                  <span>· <span i18n="@@admin.planExpiresLabel">Expires</span> {{ ad.premium_expires_at | date: 'mediumDate' }}</span>
                }
              </p>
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
    .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; margin-top: 1rem; }
    .stat { padding: 0.85rem 1rem; display: flex; flex-direction: column; gap: 0.2rem; }
    .stat-value { font-size: 1.55rem; font-weight: 800; line-height: 1; }
    .stat-label { font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .stat-sub { font-size: 0.72rem; color: var(--text-dim); }
    .source-cell { font-size: 0.8rem; color: var(--text-muted); max-width: 180px; word-break: break-word; }
    .plan-cell { display: flex; flex-direction: column; gap: 0.2rem; align-items: flex-start; }
    .plan-cell .badge { display: inline-flex; }
    .badge.premium { border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); color: #fff; }
    .doc-links { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.35rem 0 0; font-size: 0.82rem; }
    .ad-full-text { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text); font-size: 0.92rem; line-height: 1.5; margin: 0.45rem 0 0; max-width: 75ch; }
    .ad-services { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-top: 0.5rem; }
    .ad-service-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .ad-service-tag { font-size: 0.75rem; padding: 0.15rem 0.45rem; border: 1px solid var(--border); border-radius: 999px; color: var(--text); background: #111; }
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
    .media-review-row { flex-direction: row; align-items: center; }
    .media-preview { width: 120px; height: 100px; flex: 0 0 120px; border-radius: 4px; overflow: hidden; background: #111; display: flex; align-items: center; justify-content: center; }
    .media-preview img, .media-preview video { width: 100%; height: 100%; object-fit: cover; }
    .media-meta { flex: 1; min-width: 0; }
    .media-meta p { margin: 0.2rem 0 0.5rem; }
    .queue-filter { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
    .queue-filter label { margin: 0; }
    .queue-filter select { width: auto; min-height: 36px; padding: 0.35rem 0.5rem; }
    .audit-details { word-break: break-word; font-size: 0.78rem; color: var(--text-muted); max-width: 420px; }
    .duplicate-group { margin-bottom: 1rem; }
    .duplicate-group:last-child { margin-bottom: 0; }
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
  private readonly seo = inject(SeoService);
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
  readonly verificationStatus = signal<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  readonly mediaQueue = signal<AdminMedia[]>([]);
  readonly duplicateMedia = signal<AdminDuplicateMediaGroup[]>([]);
  readonly reports = signal<Report[]>([]);
  readonly contactMessages = signal<ContactMessage[]>([]);
  readonly stats = signal<AdminStats | null>(null);
  readonly resolutionNotes = signal<Record<string, string>>({});
  readonly auditLogs = signal<AuditLogEntry[]>([]);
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
    this.seo.setPage({
      description: $localize`:@@seo.adminDescription:Luz Roja platform administration.`,
      robots: 'noindex,nofollow',
    });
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
        this.mediaQueue.set([]);
        this.duplicateMedia.set([]);
        this.reports.set([]);
        this.auditLogs.set([]);
        this.contactMessages.set([]);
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
      stats: this.admin.getStats(),
      ads: this.admin.listAds({ pageSize: 100 }),
      grantAds: this.admin.listAds({
        ...this.buildGrantFilters(),
        page: this.grantPage(),
        pageSize: this.grantPageSize(),
      }),
      grants: this.admin.listGrants(),
      pending: this.admin.listComments('pending'),
      models: this.admin.listModels(),
      verification: this.admin.listVerificationRequests(this.verificationStatus()),
      mediaQueue: this.admin.listMedia('pending'),
      duplicateMedia: this.admin.listDuplicateMedia(),
      reports: this.admin.listReports('open'),
      auditLogs: this.admin.listAuditLog(),
      contactMessages: this.admin.listContactMessages('all'),
    }).subscribe({
      next: ({ stats, ads, grantAds, grants, pending, models, verification, mediaQueue, duplicateMedia, reports, auditLogs, contactMessages }) => {
        this.stats.set(stats);
        this.ads.set(ads.items);
        this.grantAds.set(grantAds.items);
        this.grantTotal.set(grantAds.total);
        this.grants.set(grants);
        this.pending.set(pending);
        this.models.set(models);
        this.verificationRequests.set(verification);
        this.mediaQueue.set(mediaQueue);
        this.duplicateMedia.set(duplicateMedia);
        this.reports.set(reports);
        this.auditLogs.set(auditLogs);
        this.contactMessages.set(contactMessages);
        this.documentUrls.set({});
        this.decisionNotes.set({});
        this.resolutionNotes.set({});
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

  onVerificationStatusChange(value: string): void {
    if (!['pending', 'approved', 'rejected', 'all'].includes(value)) return;
    this.verificationStatus.set(value as 'pending' | 'approved' | 'rejected' | 'all');
    this.documentUrls.set({});
    this.decisionNotes.set({});
    this.admin.listVerificationRequests(this.verificationStatus()).subscribe({
      next: (requests) => this.verificationRequests.set(requests),
      error: () => this.error.set($localize`:@@admin.loadDataError:Could not load admin data.`),
    });
  }

  moderateMedia(mediaId: string, action: 'approve' | 'reject'): void {
    this.actionMsg.set(null);
    this.admin.moderateMedia(mediaId, action).subscribe({
      next: () => {
        this.actionMsg.set(
          action === 'approve'
            ? $localize`:@@admin.mediaApproved:Media approved.`
            : $localize`:@@admin.mediaRejected:Media rejected.`
        );
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.mediaModerateError:Could not moderate media.`),
    });
  }

  updateContactMessage(messageId: string, status: 'read' | 'resolved'): void {
    this.actionMsg.set(null);
    this.admin.updateContactMessage(messageId, status).subscribe({
      next: () => {
        this.actionMsg.set(
          status === 'resolved'
            ? $localize`:@@admin.contactMessageResolved:Contact message resolved.`
            : $localize`:@@admin.contactMessageRead:Contact message marked read.`
        );
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.contactMessageError:Could not update contact message.`),
    });
  }

  acquisitionSource(model: AdminModel): string {
    const acquisition = model.acquisition ?? {};
    if (acquisition['ref']) {
      const source = acquisition['utm_source'];
      return source ? `ref:${acquisition['ref']} (${source})` : `ref:${acquisition['ref']}`;
    }
    const source = acquisition['utm_source'];
    if (source) {
      const medium = acquisition['utm_medium'];
      const campaign = acquisition['utm_campaign'];
      return [source, medium, campaign].filter(Boolean).join(' / ');
    }
    const referrer = acquisition['referrer'];
    if (referrer) {
      try {
        return new URL(referrer).hostname;
      } catch {
        return referrer.slice(0, 60);
      }
    }
    return '—';
  }

  serviceTags(ad: AdminAd): string[] {
    const services = ad.services ?? {};
    const tags = services['tags'];
    if (Array.isArray(tags)) {
      return tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0);
    }
    return Object.entries(services)
      .filter(([, value]) => value === true)
      .map(([key]) => key);
  }

  categoryLabel(category: ContactCategory): string {
    switch (category) {
      case 'premium':
        return $localize`:@@contact.categoryPremium:Premium listings`;
      case 'verification':
        return $localize`:@@contact.categoryVerification:Verification`;
      case 'report':
        return $localize`:@@contact.categoryReport:Report content`;
      case 'support':
        return $localize`:@@contact.categorySupport:General support`;
      default:
        return $localize`:@@contact.categoryOther:Other`;
    }
  }

  contactStatusLabel(status: ContactStatus): string {
    switch (status) {
      case 'new':
        return $localize`:@@contactStatus.new:New`;
      case 'read':
        return $localize`:@@contactStatus.read:Read`;
      default:
        return $localize`:@@contactStatus.resolved:Resolved`;
    }
  }

  setResolutionNote(reportId: string, value: string): void {
    this.resolutionNotes.update((notes) => ({ ...notes, [reportId]: value }));
  }

  resolveReport(reportId: string, status: 'resolved' | 'dismissed'): void {
    this.actionMsg.set(null);
    this.admin.updateReport(reportId, status, this.resolutionNotes()[reportId] || undefined).subscribe({
      next: () => {
        this.actionMsg.set(
          status === 'resolved'
            ? $localize`:@@admin.reportResolved:Report resolved.`
            : $localize`:@@admin.reportDismissed:Report dismissed.`
        );
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.reportUpdateError:Could not update report.`),
    });
  }

  purgeVerification(requestId: string): void {
    this.actionMsg.set(null);
    this.admin.purgeVerificationDocuments(requestId).subscribe({
      next: () => {
        this.actionMsg.set($localize`:@@admin.documentsPurged:Verification documents purged.`);
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.documentsPurgeError:Could not purge verification documents.`),
    });
  }

  detailsText(entry: AuditLogEntry): string {
    return JSON.stringify(entry.details ?? {});
  }

  toggleSuspend(model: AdminModel): void {
    if (model.account_status === 'active') {
      const reason = typeof window !== 'undefined'
        ? window.prompt($localize`:@@admin.suspendPrompt:Reason for suspending this account:`)
        : null;
      if (!reason || reason.trim().length < 3) return;
      this.actionMsg.set(null);
      this.admin.suspendModel(model.id, reason.trim()).subscribe({
        next: () => {
          this.actionMsg.set($localize`:@@admin.modelSuspended:Account suspended.`);
          this.loadAdminData();
        },
        error: () => this.error.set($localize`:@@admin.modelSuspendError:Could not suspend account.`),
      });
    } else {
      this.actionMsg.set(null);
      this.admin.reactivateModel(model.id).subscribe({
        next: () => {
          this.actionMsg.set($localize`:@@admin.modelReactivated:Account reactivated.`);
          this.loadAdminData();
        },
        error: () => this.error.set($localize`:@@admin.modelReactivateError:Could not reactivate account.`),
      });
    }
  }

  suspendFromReport(report: Report): void {
    if (!report.owner_model_id) return;
    const reason = typeof window !== 'undefined'
      ? window.prompt($localize`:@@admin.suspendPrompt:Reason for suspending this account:`, report.reason)
      : null;
    if (!reason || reason.trim().length < 3) return;
    this.actionMsg.set(null);
    this.admin.suspendModel(report.owner_model_id, reason.trim()).subscribe({
      next: () => {
        this.actionMsg.set($localize`:@@admin.modelSuspended:Account suspended.`);
        this.loadAdminData();
      },
      error: () => this.error.set($localize`:@@admin.modelSuspendError:Could not suspend account.`),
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
