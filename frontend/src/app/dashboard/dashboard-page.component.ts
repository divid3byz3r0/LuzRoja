import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, LOCALE_ID, computed, effect, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { AdsService } from '../core/services/ads.service';
import { LocationsService } from '../core/services/locations.service';
import { UserService } from '../core/services/user.service';
import { VerificationService } from '../core/services/verification.service';
import { LabelsService } from '../core/services/labels.service';
import { SeoService } from '../core/services/seo.service';
import { MediaService } from '../core/services/media.service';
import { AnalyticsService } from '../core/services/analytics.service';
import { AuthPanelComponent } from '../shared/auth-panel/auth-panel.component';
import { Ad, AdCategory, AdStatus, CurrentUser, LocationCity, LocationCountry, MediaItem, VerificationRequest } from '../core/services/api.types';

function internationalPhoneValidator(control: AbstractControl): ValidationErrors | null {
  const raw = String(control.value ?? '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(cleaned) ? null : { phone: true };
}

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, RouterLink, AuthPanelComponent],
  template: `
    <section class="container page">
      <p class="eyebrow" i18n="@@dashboard.eyebrow">My Profile</p>
      <h1 i18n="@@dashboard.title">Manage your ads</h1>
      <p class="muted lead" i18n="@@dashboard.lead">
        Sign in to publish ads. Premium upgrades are granted manually by admin after private verification.
      </p>
      <p class="muted small help-links">
        <span i18n="@@dashboard.helpLabel">New here?</span>
        <a routerLink="/how-it-works" i18n="@@dashboard.helpGuide">Read the model guide</a>
        <span aria-hidden="true"> · </span>
        <a routerLink="/faq" i18n="@@dashboard.helpFaq">See the FAQ</a>
      </p>

      @if (!auth.ready()) {
        <div class="card state auth-loading-card" role="status" aria-live="polite" aria-busy="true">
          <span class="auth-spinner" aria-hidden="true"></span>
          <p>@if (auth.signingIn()) {<span i18n="@@auth.signingIn">Signing in...</span>} @else {<span i18n="@@dashboard.checkingSession">Checking session...</span>}</p>
        </div>
      } @else if (!auth.user()) {
        <div class="card state auth-card-wrap">
          <h2 i18n="@@dashboard.signInRequired">Sign in or create an account</h2>
          <p class="muted" i18n="@@dashboard.signInHint">Use your email and password or continue with Google to access the model dashboard.</p>
          <app-auth-panel />
        </div>
      } @else if (accountSuspended()) {
        <div class="card state">
          <h2 i18n="@@account.suspendedTitle">Account suspended</h2>
          <p class="muted" i18n="@@account.suspendedBody">Your account has been suspended. If you believe this is a mistake, contact platform administration to appeal.</p>
          <div class="badges">
            <a class="btn" routerLink="/contact" [queryParams]="{ category: 'support' }" i18n="@@account.contactSupport">Contact support</a>
            <a class="btn btn-secondary" href="mailto:soporte&#64;luzroja.vip" i18n="@@account.emailSupport">Email support</a>
            <button type="button" class="btn btn-secondary" (click)="auth.signOut()" i18n="@@auth.signOut">Sign out</button>
          </div>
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

        @if (auth.user() && !auth.user()!.emailVerified) {
          <div class="card panel verify-banner">
            <strong i18n="@@auth.verifyEmailTitle">Verify your email</strong>
            <p class="muted small" i18n="@@auth.verifyEmailBody">We sent a verification link to your email. Verify it to secure your account and enable password recovery. This page updates automatically when you return after verifying.</p>
            <p class="muted small">{{ auth.user()?.email }}</p>
            <div class="badges">
              <button type="button" class="btn btn-secondary small-btn" (click)="auth.resendVerificationEmail()" [disabled]="auth.emailActionBusy()" i18n="@@auth.resendEmail">Resend email</button>
              <button type="button" class="btn small-btn" (click)="auth.reloadUser()" [disabled]="auth.emailActionBusy()" i18n="@@auth.checkVerified">Check verification status</button>
            </div>
            @if (auth.emailActionOk()) {
              <p class="ok-text">{{ auth.emailActionOk() }}</p>
            }
            @if (auth.authError()) {
              <p class="error-text">{{ auth.authError() }}</p>
            }
          </div>
        }

        <div class="stack">
          <div class="card panel">
            <h2 i18n="@@dashboard.premiumStatus">Premium status</h2>
            <p class="muted" i18n="@@dashboard.premiumInfo">
              Premium tiers: silver, gold, platinum (7/15/30 days). Activation is server-side only by admin audit action.
            </p>
            <p class="muted small"><a routerLink="/why-premium" (click)="trackPremiumCta('why_premium_link')" i18n="@@dashboard.whyPremium">Why Premium?</a></p>
            <p class="note">
              <span i18n="@@dashboard.premiumContact">To request premium, contact the admin via the</span>
              <a routerLink="/contact" [queryParams]="{ category: 'premium' }" (click)="trackPremiumCta('contact_form')" i18n="@@dashboard.contactFormLink">contact form</a>
              <span i18n="@@dashboard.orEmail"> or </span>
              <a href="mailto:soporte&#64;luzroja.vip" (click)="trackPremiumCta('email')">soporte&#64;luzroja.vip</a>
            </p>
          </div>
          <div class="card panel">
            <h2 i18n="@@dashboard.profile">Profile</h2>
            <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" novalidate>
              <div class="row">
                <div>
                  <label for="profile-display-name" i18n="@@form.displayName">Display name</label>
                  <input id="profile-display-name" type="text" formControlName="display_name" autocomplete="nickname" />
                  @if (profileForm.controls.display_name.invalid && profileForm.controls.display_name.touched) {
                    <p class="error-text" i18n="@@form.displayNameError">Display name must be 2–120 characters.</p>
                  }
                </div>
                <div>
                  <label for="profile-phone"><span i18n="@@form.phoneNumber">Phone / WhatsApp</span> <span class="required-mark" aria-hidden="true">*</span></label>
                  <input id="profile-phone" type="tel" formControlName="phone_number" placeholder="+52 55 1234 5678" i18n-placeholder="@@form.phonePlaceholder" autocomplete="tel" required />
                  @if (profileForm.controls.phone_number.invalid && profileForm.controls.phone_number.touched) {
                    <p class="error-text">
                      @if (profileForm.controls.phone_number.hasError('required')) {
                        <span i18n="@@form.phoneRequired">Phone / WhatsApp is required.</span>
                      } @else {
                        <span i18n="@@form.phoneError">Enter a valid phone in international format, e.g. +52 55 1234 5678.</span>
                      }
                    </p>
                  }
                </div>
              </div>

              <div class="row">
                <div>
                  <label for="profile-category" i18n="@@form.category">Gender</label>
                  <select id="profile-category" formControlName="category">
                    <option value="female" i18n="@@category.female">Woman</option>
                    <option value="male" i18n="@@category.male">Man</option>
                    <option value="trans" i18n="@@category.trans">Trans</option>
                  </select>
                </div>
                <div>
                  <label for="profile-height" i18n="@@form.height">Height (cm)</label>
                  <input id="profile-height" type="number" min="100" max="250" formControlName="height_cm" />
                  @if (profileForm.controls.height_cm.invalid && profileForm.controls.height_cm.touched) {
                    <p class="error-text" i18n="@@form.heightError">Height must be between 100 and 250 cm.</p>
                  }
                </div>
              </div>
              <div class="row">
                <div>
                  <label for="profile-hair" i18n="@@form.hairColor">Hair color</label>
                  <input id="profile-hair" type="text" formControlName="hair_color" maxlength="40" />
                </div>
                <div>
                  <label for="profile-eyes" i18n="@@form.eyeColor">Eye color</label>
                  <input id="profile-eyes" type="text" formControlName="eye_color" maxlength="40" />
                </div>
              </div>
              <p class="muted small" i18n="@@form.contactHint">Phone / WhatsApp is required and shown publicly on your published ads after a client taps Contact model.</p>
              <p class="muted small" i18n="@@form.privateEmailHint">Your sign-in email stays private and is never shown publicly.</p>

              @if (profileOk()) {
                <p class="ok-text">{{ profileOk() }}</p>
              }
              @if (profileError()) {
                <p class="error-text">{{ profileError() }}</p>
              }
              <button type="submit" class="btn btn-secondary" [class.btn-dirty]="profileForm.dirty" i18n="@@form.saveProfile">Save profile</button>
            </form>
            <p class="muted small deletion-link">
              <a routerLink="/contact" [queryParams]="{ category: 'account_deletion' }" i18n="@@dashboard.requestDeletion">Request account deletion</a>
            </p>

            <div class="referral-box">
              <h3 i18n="@@referral.title">Invite other models</h3>
              <p class="muted small" i18n="@@referral.help">
                Share your referral link with other models. When someone signs up with it, their account is linked to yours for referral rewards.
              </p>
              <p class="referral-code">
                <span i18n="@@referral.yourCode">Your code</span>: <strong>{{ profile()?.referral_code }}</strong>
                · {{ profile()?.referral_signups }} <span i18n="@@referral.signups">signups</span>
              </p>
              <div class="referral-actions">
                <button type="button" class="btn btn-secondary small-btn" (click)="copyReferralLink()">
                  @if (referralCopied()) {<span i18n="@@referral.linkCopied">Link copied</span>} @else {<span i18n="@@referral.copyLink">Copy referral link</span>}
                </button>
                <button type="button" class="btn btn-secondary small-btn" (click)="shareReferral()" i18n="@@referral.share">Share</button>
              </div>
            </div>

            <h2 class="section-title" i18n="@@verification.title">Verification</h2>
            @if (profile()?.verified) {
              <p class="ok-text" i18n="@@verification.verified">Your profile is verified.</p>
            } @else {
              <div class="verification-explainer">
                <h3 i18n="@@verification.whyTitle">Why we ask for a photo with a code</h3>
                <p i18n="@@verification.whyBody">
                  Verification confirms you are 18+ and that this profile belongs to you. The random reference code links your photo to this specific request so it cannot be reused for another profile. Documents stay private and are never shown publicly.
                </p>
                <ul class="verification-facts">
                  <li i18n="@@verification.faceOptional"><strong>Your face is optional:</strong> if you prefer not to show it, you do not have to. Just make sure the handwritten code is clearly visible.</li>
                  <li i18n="@@verification.idOptional"><strong>For now:</strong> you can skip the legal ID. The photo with the code is required.</li>
                </ul>
              </div>
              @if (activeVerification(); as req) {
              <div class="verification-box">
                <p class="badge">{{ labels.requestStatus(req.status) }}</p>
                <p class="reference-code" i18n="@@verification.reference">Reference code: {{ req.reference_code }}</p>
                <p class="muted small" i18n="@@verification.uploadInstructions">
                  Write the reference code on a piece of paper, take a photo holding it, and upload it below. You do not need to show your face. Documents stay private.
                </p>
              </div>
              <div class="verification-upload-row">
                <div class="verification-upload-item">
                  <input id="verify-selfie-upload" type="file" accept="image/*" class="sr-only-input" (change)="onVerificationFileSelected($event, 'selfie')" [disabled]="verificationUploading()" />
                  <label for="verify-selfie-upload" class="btn" [class.disabled]="verificationUploading()">
                    <span i18n="@@verification.uploadSelfie">Upload photo with code</span>
                    <span class="tag required" i18n="@@verification.requiredTag">Required</span>
                  </label>
                  @if (req.selfie_ref) {
                    <p class="ok-text small" i18n="@@verification.selfieUploaded">Photo with code uploaded</p>
                  }
                </div>
                <div class="verification-upload-item">
                  <input id="verify-id-upload" type="file" accept="image/*" class="sr-only-input" (change)="onVerificationFileSelected($event, 'id_document')" [disabled]="verificationUploading()" />
                  <label for="verify-id-upload" class="btn btn-secondary" [class.disabled]="verificationUploading()">
                    <span i18n="@@verification.uploadId">Upload legal ID</span>
                    <span class="tag optional" i18n="@@verification.optionalTag">Optional for now</span>
                  </label>
                  @if (req.id_document_ref) {
                    <p class="ok-text small" i18n="@@verification.idUploaded">ID document uploaded</p>
                  }
                </div>
              </div>
              @if (verificationUploadOk()) {
                <p class="ok-text">{{ verificationUploadOk() }}</p>
              }
              @if (verificationError()) {
                <p class="error-text">{{ verificationError() }}</p>
              }
              } @else {
                <p class="muted" i18n="@@verification.noRequest">
                  To get verified, request your reference code, then upload a photo with the code. The legal ID is optional for now.
                </p>
                <ol class="verification-steps">
                  <li i18n="@@verification.stepRequest">Request your code and accept the declaration below.</li>
                  <li i18n="@@verification.stepPhoto">Write the code on paper and take a photo holding it. Showing your face is optional.</li>
                  <li i18n="@@verification.stepUpload">Upload the photo and wait for the admin review.</li>
                </ol>
              @if (latestVerification(); as latest) {
                <div class="verification-box">
                  <p class="badge">{{ labels.requestStatus(latest.status) }}</p>
                  @if (latest.decision_note) {
                    <p class="muted">{{ latest.decision_note }}</p>
                  }
                </div>
              }
              <label class="checkbox-row">
                <input type="checkbox" [checked]="attestation()" (change)="attestation.set($any($event.target).checked)" />
                <span i18n="@@verification.attestation">I confirm I am 18+ and consent to identity/age verification and record keeping.</span>
              </label>
              @if (verificationError()) {
                <p class="error-text">{{ verificationError() }}</p>
              }
              @if (!auth.user()?.emailVerified) {
                <p class="error-text" i18n="@@verification.emailVerificationRequired">Verify your email address before requesting verification.</p>
              }
              <button type="button" class="btn" [disabled]="!attestation() || verificationPending() || !auth.user()?.emailVerified" (click)="requestVerification()">
                @if (verificationPending()) {<span i18n="@@verification.submitting">Submitting...</span>} @else {<span i18n="@@verification.requestButton">Request verification</span>}
              </button>
              }
            }
          </div>
          <div class="card panel">
            <h2 i18n="@@media.title">Gallery</h2>
            <p class="muted small" i18n="@@media.hint">
              Upload up to 12 photos (max 10 MB each) and 2 videos (max 30 seconds). Your gallery is shared across all your ads.
            </p>
            <p class="media-policy" i18n="@@media.policy">
              Upload only your own photos and videos. You must be 18+. Third-party content and extreme or non-consensual material — including BDSM, rape, sexual violence, and any content involving minors (CSAM) — are strictly prohibited and will be removed and reported.
            </p>
            <p class="muted small">
              <span i18n="@@media.photos">Photos</span>: {{ photos().length }}/12 ·
              <span i18n="@@media.videos">Videos</span>: {{ videos().length }}/2
            </p>
            <div class="media-upload-row">
              <input id="photo-upload" type="file" accept="image/*" multiple (change)="onPhotosSelected($event)" [disabled]="mediaUploading() || photos().length >= 12 || !auth.user()?.emailVerified" class="sr-only-input" />
              <label for="photo-upload" class="btn btn-secondary" [class.disabled]="mediaUploading() || photos().length >= 12 || !auth.user()?.emailVerified" i18n="@@media.addPhotos">Add photos</label>
              <input id="video-upload" type="file" accept="video/*" multiple (change)="onVideosSelected($event)" [disabled]="mediaUploading() || videos().length >= 2 || !auth.user()?.emailVerified" class="sr-only-input" />
              <label for="video-upload" class="btn btn-secondary" [class.disabled]="mediaUploading() || videos().length >= 2 || !auth.user()?.emailVerified" i18n="@@media.addVideos">Add videos</label>
            </div>
            @if (!auth.user()?.emailVerified) {
              <p class="error-text" i18n="@@media.emailVerificationRequired">Verify your email address before uploading media.</p>
            }
            @if (mediaError()) {
              <p class="error-text">{{ mediaError() }}</p>
            }
            @if (mediaOk()) {
              <p class="ok-text">{{ mediaOk() }}</p>
            }
            @if (hasProcessingMedia()) {
              <p class="processing-note" role="status" aria-live="polite">
                <span class="inline-spinner" aria-hidden="true"></span>
                <span i18n="@@media.processingBanner">Processing uploaded images — this can take a few seconds. The gallery updates automatically.</span>
              </p>
            }
            @if (media().length === 0) {
              <p class="muted" i18n="@@media.none">No media uploaded yet.</p>
            } @else {
              <div class="media-grid">
                @for (item of media(); track item.id; let i = $index) {
                  <figure class="media-item card">
                    <button type="button" class="media-open" (click)="openLightbox(i)" aria-label="View larger" i18n-aria-label="@@gallery.open">
                      @if (item.type === 'photo') {
                        <img [src]="item.url" alt="" loading="lazy" />
                      } @else {
                        <video [src]="item.url" [poster]="item.thumbnail_url || undefined" preload="metadata"></video>
                      }
                    </button>
                    @if (item.processing_status === 'queued' || item.processing_status === 'processing') {
                      <span class="media-status processing" i18n="@@media.processingStatus">Processing…</span>
                      <span class="media-processing-overlay" aria-hidden="true"><span class="inline-spinner"></span></span>
                    } @else if (item.processing_status === 'failed') {
                      <span class="media-status failed" [title]="item.processing_error || ''" i18n="@@media.processingFailed">Processing failed</span>
                    } @else {
                      <span class="media-status" [class.approved]="item.status === 'approved'" [class.rejected]="item.status === 'rejected'">{{ labels.mediaStatus(item.status) }}</span>
                    }
                    <button type="button" class="media-delete" (click)="deleteMedia(item)" aria-label="Delete media" i18n-aria-label="@@media.deleteAria">✕</button>
                  </figure>
                }
              </div>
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
              <textarea id="ad-description" rows="3" maxlength="5000" formControlName="description"></textarea>
              @if (adForm.controls.description.invalid && adForm.controls.description.touched) {
                <p class="error-text" i18n="@@form.descriptionError">Description must be 5000 characters or fewer.</p>
              }

              <label for="ad-services" i18n="@@form.services">Services (comma-separated)</label>
              <input id="ad-services" type="text" formControlName="services_text" placeholder="e.g. massage, dinner, travel" i18n-placeholder="@@form.servicesPlaceholder" />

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
                <option value="paused" i18n="@@form.statusPaused">Paused</option>
                <option value="expired" i18n="@@form.statusExpired">Expired</option>
                <option value="archived" i18n="@@form.statusArchived">Archived</option>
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
                      <p class="muted small">{{ ad.view_count }} <span i18n="@@dashboard.viewsLabel">views</span></p>
                    </div>
                    <div class="badges">
                      <span class="badge" [class.premium]="ad.tier !== 'free'">{{ labels.tier(ad.tier) }}</span>
                      <span class="badge">{{ labels.adStatus(ad.status) }}</span>
                      @if (ad.premium_expires_at) {
                        <span class="muted small" i18n="@@dashboard.expires">expires {{ ad.premium_expires_at | date: 'mediumDate' }}</span>
                      }
                      @if (ad.expires_at) {
                        <span class="muted small" i18n="@@dashboard.expires">expires {{ ad.expires_at | date: 'mediumDate' }}</span>
                      }
                      <a class="btn btn-secondary small-btn" [routerLink]="['/ads', ad.id]" target="_blank" rel="noopener" i18n="@@dashboard.viewAd">View ad</a>
                      <button type="button" class="btn btn-secondary small-btn" (click)="copyAdLink(ad)">
                        @if (copiedAdId() === ad.id) {<span i18n="@@dashboard.linkCopied">Link copied</span>} @else {<span i18n="@@dashboard.copyLink">Copy link</span>}
                      </button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="shareAd(ad)" i18n="@@dashboard.shareAd">Share</button>
                      <button type="button" class="btn btn-secondary small-btn" (click)="editAd(ad)" i18n="@@dashboard.edit">Edit</button>
                      <button type="button" class="btn btn-secondary small-btn danger-btn" (click)="deleteAd(ad)" i18n="@@dashboard.delete">Delete</button>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>
        </div>
      }

      @if (mediaUploading() || verificationUploading()) {
        <div class="upload-overlay" role="status" aria-live="polite" aria-busy="true">
          <div class="upload-spinner-box card">
            <span class="spinner" aria-hidden="true"></span>
            <p>{{ uploadingMessage() }}</p>
          </div>
        </div>
      }

      @if (lightboxOpen()) {
        <div class="lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Gallery viewer" i18n-aria-label="@@gallery.viewer" (click)="onLightboxBackdrop($event)">
          <div class="lightbox" (click)="$event.stopPropagation()">
            <button type="button" class="lightbox-close" (click)="closeLightbox()" aria-label="Close gallery" i18n-aria-label="@@gallery.close">✕</button>
            @if (currentMedia(); as item) {
              <div class="lightbox-stage">
                <button type="button" class="lightbox-nav prev" (click)="prevLightbox()" [disabled]="media().length <= 1" aria-label="Previous media" i18n-aria-label="@@gallery.prev">‹</button>
                @if (item.type === 'photo') {
                  <img [src]="item.url" alt="" />
                } @else {
                  <video [src]="item.url" [poster]="item.thumbnail_url || undefined" controls autoplay preload="metadata"></video>
                }
                <button type="button" class="lightbox-nav next" (click)="nextLightbox()" [disabled]="media().length <= 1" aria-label="Next media" i18n-aria-label="@@gallery.next">›</button>
              </div>
              <p class="lightbox-counter">{{ lightboxIndex() + 1 }} / {{ media().length }} · {{ labels.mediaStatus(item.status) }}</p>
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
    .help-links { margin: 0.35rem 0 0; }
    .help-links a { color: #fff; text-decoration: underline; }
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
    .row-3 { grid-template-columns: repeat(3, 1fr); }
    button[type='submit'], .panel > .btn { margin-top: 1rem; width: 100%; }
    .form-actions { display: flex; gap: 0.75rem; margin-top: 1rem; }
    .form-actions .btn { flex: 1; margin-top: 0; }
    .small-btn { padding: 0.45rem 0.75rem; min-height: 36px; font-size: 0.82rem; }
    .media-policy { margin: 0.25rem 0 0.75rem; padding: 0.65rem 0.8rem; border-left: 2px solid var(--accent); background: rgba(215,38,45,0.08); color: #f2d7d8; font-size: 0.82rem; line-height: 1.45; }
    .media-upload-row { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 0.75rem 0 0.5rem; }
    .sr-only-input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
    .btn.disabled { opacity: 0.5; pointer-events: none; }
    .btn.btn-dirty { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn.btn-dirty:hover { filter: brightness(1.08); }
    .media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; margin-top: 0.75rem; }
    .media-item { position: relative; margin: 0; overflow: hidden; aspect-ratio: 1 / 1; background: #111; }
    .media-open { display: block; width: 100%; height: 100%; padding: 0; border: none; background: transparent; cursor: zoom-in; }
    .media-open img, .media-open video { width: 100%; height: 100%; object-fit: cover; }
    .media-open video { pointer-events: none; }
    .media-delete { position: absolute; top: 0.35rem; right: 0.35rem; z-index: 2; width: 28px; height: 28px; border-radius: 999px; border: 1px solid var(--border); background: rgba(10,10,10,0.85); color: #fff; cursor: pointer; font-size: 0.8rem; line-height: 1; }
    .media-delete:hover { border-color: var(--accent); background: var(--accent); }
    .media-status { position: absolute; left: 0.35rem; bottom: 0.35rem; z-index: 2; padding: 0.2rem 0.4rem; border-radius: 3px; font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; background: rgba(10,10,10,0.85); border: 1px solid var(--border); color: var(--text-muted); pointer-events: none; }
    .media-status.approved { color: #8affb0; border-color: rgba(138,255,176,0.5); }
    .media-status.rejected { color: #ff8a8a; border-color: rgba(255,138,138,0.5); }
    .danger-btn:hover { border-color: var(--accent); color: #fff; background: rgba(215,38,45,0.25); }
    .upload-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(10,10,10,0.78); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 1rem; cursor: progress; }
    .upload-spinner-box { display: flex; flex-direction: column; align-items: center; gap: 0.85rem; padding: 1.5rem 2rem; min-width: 240px; text-align: center; }
    .upload-spinner-box p { margin: 0; font-weight: 700; }
    .spinner { width: 38px; height: 38px; border-radius: 50%; border: 3px solid rgba(255,255,255,0.18); border-top-color: var(--accent); animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .checkbox-row { display: flex; gap: 0.5rem; align-items: start; font-size: 0.85rem; }
    .required-mark { color: var(--accent); font-weight: 700; }
    .verification-explainer { border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: 6px; padding: 0.9rem 1rem; margin: 0 0 1rem; background: rgba(215,38,45,0.06); }
    .verification-explainer h3 { margin: 0 0 0.4rem; font-size: 1rem; }
    .verification-explainer p { margin: 0 0 0.55rem; font-size: 0.9rem; line-height: 1.5; }
    .verification-facts { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.88rem; line-height: 1.45; }
    .verification-steps { margin: 0 0 0.9rem; padding-left: 1.2rem; display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.88rem; }
    .verification-box { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; margin-bottom: 0.75rem; }
    .reference-code { font-size: 1.05rem; font-weight: 700; letter-spacing: 0.06em; }
    .verification-upload-row { display: flex; gap: 0.75rem; flex-wrap: wrap; }
    .verification-upload-item { display: flex; flex-direction: column; gap: 0.35rem; align-items: flex-start; }
    .verification-upload-item .btn { display: inline-flex; align-items: center; gap: 0.45rem; margin-top: 0; width: auto; }
    .tag { font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; padding: 0.12rem 0.35rem; border-radius: 3px; border: 1px solid currentColor; }
    .tag.required { color: #fff; background: rgba(0,0,0,0.25); }
    .tag.optional { color: var(--text-muted); }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
    @media (max-width: 640px) { .row, .row-3 { grid-template-columns: 1fr; } }
  `,
})
export class DashboardPageComponent {
  readonly auth = inject(AuthService);
  private readonly adsService = inject(AdsService);
  private readonly locationsService = inject(LocationsService);
  private readonly users = inject(UserService);
  private readonly verification = inject(VerificationService);
  private readonly mediaService = inject(MediaService);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly labels = inject(LabelsService);

  readonly ads = signal<Ad[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submitOk = signal<string | null>(null);
  readonly profile = signal<CurrentUser | null>(null);
  readonly accountSuspended = signal(false);
  readonly profileOk = signal<string | null>(null);
  readonly profileError = signal<string | null>(null);
  readonly verificationRequests = signal<VerificationRequest[]>([]);
  readonly verificationPending = signal(false);
  readonly verificationError = signal<string | null>(null);
  readonly verificationUploading = signal(false);
  readonly verificationUploadOk = signal<string | null>(null);
  readonly attestation = signal(false);
  readonly editingAdId = signal<string | null>(null);
  readonly countries = signal<LocationCountry[]>([]);
  readonly media = signal<MediaItem[]>([]);
  readonly lightboxOpen = signal(false);
  readonly lightboxIndex = signal(0);
  readonly mediaUploading = signal(false);
  readonly mediaError = signal<string | null>(null);
  readonly mediaOk = signal<string | null>(null);
  readonly copiedAdId = signal<string | null>(null);
  readonly referralCopied = signal(false);
  private mediaPollTimer: number | null = null;
  private mediaPollInFlight = false;
  readonly selectedCountryCode = signal<string>('');

  readonly adForm = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', [Validators.maxLength(5000)]],
    services_text: [''],
    country_code: [''],
    city_id: [''],
    status: this.fb.control<AdStatus>('draft'),
  });

  readonly profileForm = this.fb.group({
    display_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    phone_number: ['', [Validators.required, internationalPhoneValidator]],
    height_cm: ['', [Validators.pattern(/^$|^(1\d{2}|2[0-4]\d|250)$/)]],
    hair_color: ['', [Validators.maxLength(40)]],
    eye_color: ['', [Validators.maxLength(40)]],
    category: this.fb.control<AdCategory>('female'),
  });

  readonly photos = computed(() => this.media().filter((m) => m.type === 'photo'));
  readonly videos = computed(() => this.media().filter((m) => m.type === 'video'));
  readonly hasProcessingMedia = computed(() =>
    this.media().some((m) => m.processing_status === 'queued' || m.processing_status === 'processing')
  );
  readonly activeVerification = computed(() => this.verificationRequests().find((r) => r.status === 'pending') ?? null);
  readonly latestVerification = computed(() => this.verificationRequests()[0] ?? null);
  readonly currentMedia = computed(() => this.media()[this.lightboxIndex()] ?? null);
  readonly uploadingMessage = computed(() => {
    if (this.verificationUploading()) {
      return $localize`:@@verification.uploadingOverlay:Uploading verification document, please wait...`;
    }
    if (this.mediaUploading()) {
      return $localize`:@@media.uploadingOverlay:Uploading media, please wait...`;
    }
    return '';
  });

  readonly formCities = computed<LocationCity[]>(() => {
    const code = this.selectedCountryCode();
    const country = this.countries().find((c) => c.code === code);
    return country ? country.cities : [];
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.stopMediaPolling());
    this.seo.setPage({
      description: $localize`:@@seo.dashboardDescription:Manage your Luz Roja profile, gallery, verification and ads.`,
      robots: 'noindex,nofollow',
    });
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
        this.accountSuspended.set(false);
        this.loadAds();
        this.loadProfile();
        this.loadMedia();
      } else {
        this.accountSuspended.set(false);
        this.ads.set([]);
        this.profile.set(null);
        this.verificationRequests.set([]);
        this.media.set([]);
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
        this.fillProfileForm(profile);
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 403) this.accountSuspended.set(true);
      },
    });
    this.verification.listRequests().subscribe({
      next: (requests) => this.verificationRequests.set(requests),
      error: () => this.verificationRequests.set([]),
    });
  }

  private fillProfileForm(profile: CurrentUser): void {
    const physical = (profile.physical ?? {}) as Record<string, unknown>;
    this.profileForm.patchValue({
      display_name: profile.display_name ?? '',
      phone_number: profile.phone_number ?? '',
      height_cm: physical['height_cm'] != null ? String(physical['height_cm']) : '',
      hair_color: typeof physical['hair_color'] === 'string' ? physical['hair_color'] : '',
      eye_color: typeof physical['eye_color'] === 'string' ? physical['eye_color'] : '',
      category: profile.category,
    });
    this.profileForm.markAsPristine();
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.profileOk.set(null);
    this.profileError.set(null);
    const value = this.profileForm.getRawValue();
    const heightRaw = String(value.height_cm ?? '').trim();
    const heightCm = heightRaw ? Number(heightRaw) : null;
    this.users.updateMe({
      display_name: String(value.display_name ?? '').trim(),
      category: value.category,
      phone_number: String(value.phone_number ?? '').trim(),
      physical: {
        ...((this.profile()?.physical ?? {}) as Record<string, unknown>),
        height_cm: heightCm,
        hair_color: String(value.hair_color ?? '').trim() || null,
        eye_color: String(value.eye_color ?? '').trim() || null,
      },
    }).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.fillProfileForm(profile);
        this.profileOk.set($localize`:@@dashboard.profileSaved:Profile saved.`);
        this.analytics.track('profile_saved');
      },
      error: () => this.profileError.set($localize`:@@dashboard.profileSaveError:Could not save profile.`),
    });
  }

  async onVerificationFileSelected(event: Event, kind: 'id_document' | 'selfie'): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const request = this.activeVerification();
    if (!file || !request) return;

    this.verificationError.set(null);
    this.verificationUploadOk.set(null);
    if (!file.type.startsWith('image/')) {
      this.verificationError.set($localize`:@@verification.invalidImage:Please select an image file.`);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.verificationError.set($localize`:@@verification.fileTooLarge:Image must be 10 MB or smaller.`);
      return;
    }

    this.verificationUploading.set(true);
    try {
      const signed = await firstValueFrom(
        this.verification.uploadSign(kind, file.name, file.type || 'image/jpeg')
      );
      await firstValueFrom(this.verification.uploadToSignedUrl(signed, file));
      const payload = kind === 'id_document'
        ? { id_document_ref: signed.storage_key }
        : { selfie_ref: signed.storage_key };
      const updated = await firstValueFrom(this.verification.updateRequest(request.id, payload));
      this.verificationRequests.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
      this.verificationUploadOk.set(
        kind === 'id_document'
          ? $localize`:@@verification.idUploadedOk:ID document uploaded.`
          : $localize`:@@verification.selfieUploadedOk:Photo with code uploaded.`
      );
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      this.verificationError.set(
        status === 503
          ? $localize`:@@verification.storageNotConfigured:Private verification storage is not configured.`
          : $localize`:@@verification.uploadError:Could not upload verification document. Check the file and storage configuration.`
      );
    } finally {
      this.verificationUploading.set(false);
    }
  }

  requestVerification(): void {
    if (!this.auth.user()?.emailVerified) {
      this.verificationError.set($localize`:@@verification.emailVerificationRequired:Verify your email address before requesting verification.`);
      return;
    }
    this.verificationPending.set(true);
    this.verificationError.set(null);
    this.verification.createRequest(this.attestation()).subscribe({
      next: (request) => {
        this.verificationPending.set(false);
        this.verificationRequests.update((list) => [request, ...list]);
        this.profile.update((p) => (p ? { ...p, verification_status: 'pending' } : p));
        this.analytics.track('verification_requested');
      },
      error: () => {
        this.verificationPending.set(false);
        this.verificationError.set($localize`:@@verification.createError:Could not create verification request.`);
      },
    });
  }

  private publicAdUrl(ad: Ad, source: 'provider_copy' | 'provider_share'): string {
    if (typeof window === 'undefined') return '';
    const lang = this.locale.startsWith('es') ? 'es' : 'en';
    const url = new URL(`/${lang}/ads/${ad.id}`, window.location.origin);
    url.searchParams.set('utm_source', source);
    url.searchParams.set('utm_medium', 'share');
    url.searchParams.set('utm_campaign', 'provider_share');
    return url.toString();
  }

  copyAdLink(ad: Ad): void {
    const url = this.publicAdUrl(ad, 'provider_copy');
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        this.copiedAdId.set(ad.id);
        this.analytics.track('ad_share', { channel: 'provider_copy', ad_id: ad.id });
        window.setTimeout(() => {
          if (this.copiedAdId() === ad.id) this.copiedAdId.set(null);
        }, 2000);
      })
      .catch(() => undefined);
  }

  async shareAd(ad: Ad): Promise<void> {
    const url = this.publicAdUrl(ad, 'provider_share');
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { share?: (data: { title?: string; text?: string; url?: string }) => Promise<void> })
      : null;
    if (url && nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title: ad.title, text: `${ad.title} — Luz Roja`, url });
        this.analytics.track('ad_share', { channel: 'provider_native', ad_id: ad.id });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    this.copyAdLink(ad);
  }

  referralUrl(): string {
    const profile = this.profile();
    if (!profile?.referral_code || typeof window === 'undefined') return '';
    const lang = this.locale.startsWith('es') ? 'es' : 'en';
    const url = new URL(`/${lang}/women/`, window.location.origin);
    url.searchParams.set('ref', profile.referral_code);
    url.searchParams.set('utm_source', 'model_referral');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'model_referral');
    return url.toString();
  }

  copyReferralLink(): void {
    const url = this.referralUrl();
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        this.referralCopied.set(true);
        this.analytics.track('referral_copied');
        window.setTimeout(() => this.referralCopied.set(false), 2000);
      })
      .catch(() => undefined);
  }

  async shareReferral(): Promise<void> {
    const url = this.referralUrl();
    if (!url) return;
    const text = $localize`:@@referral.shareText:Join me on Luz Roja — create your profile and publish your ad.`;
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { share?: (data: { title?: string; text?: string; url?: string }) => Promise<void> })
      : null;
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title: 'Luz Roja', text, url });
        this.analytics.track('referral_shared', { channel: 'native' });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    this.copyReferralLink();
  }

  trackPremiumCta(source: string): void {
    this.analytics.track('premium_cta_click', { source: 'dashboard', target: source });
  }

  private parseServiceTags(raw: string): string[] {
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter((tag) => tag.length > 0)
          .slice(0, 20)
      )
    );
  }

  deleteAd(ad: Ad): void {
    if (typeof window !== 'undefined' && !window.confirm($localize`:@@dashboard.deleteConfirm:Delete this ad? This cannot be undone.`)) {
      return;
    }
    this.adsService.deleteAd(ad.id).subscribe({
      next: () => {
        if (this.editingAdId() === ad.id) this.resetForm();
        this.loadAds();
      },
      error: () => this.error.set($localize`:@@dashboard.deleteError:Could not delete ad.`),
    });
  }

  editAd(ad: Ad): void {
    this.editingAdId.set(ad.id);
    this.submitError.set(null);
    this.submitOk.set(null);
    const status: AdStatus = ad.status === 'pending_review' ? 'draft' : ad.status;
    this.selectedCountryCode.set(ad.country_code ?? '');
    const tags = (ad.services as { tags?: string[] } | null)?.tags ?? [];
    this.adForm.setValue({
      title: ad.title,
      description: ad.description ?? '',
      services_text: tags.join(', '),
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
    this.adForm.reset({ title: '', description: '', services_text: '', country_code: '', city_id: '', status: 'draft' });
    this.selectedCountryCode.set('');
  }

  private resetForm(): void {
    this.editingAdId.set(null);
    this.adForm.reset({ title: '', description: '', services_text: '', country_code: '', city_id: '', status: 'draft' });
    this.selectedCountryCode.set('');
  }

  private loadMedia(): void {
    this.mediaService.listMine().subscribe({
      next: (items) => {
        this.media.set(items);
        this.syncMediaPolling();
      },
      error: () => this.media.set([]),
    });
  }

  private syncMediaPolling(): void {
    if (this.hasProcessingMedia() && !this.mediaPollTimer && typeof window !== 'undefined') {
      this.mediaPollTimer = window.setInterval(() => this.pollMediaProcessing(), 2500);
    } else if (!this.hasProcessingMedia()) {
      this.stopMediaPolling();
    }
  }

  private stopMediaPolling(): void {
    if (this.mediaPollTimer) {
      window.clearInterval(this.mediaPollTimer);
      this.mediaPollTimer = null;
    }
  }

  private pollMediaProcessing(): void {
    if (this.mediaPollInFlight) return;
    this.mediaPollInFlight = true;
    this.mediaService.listMine().subscribe({
      next: (items) => {
        this.mediaPollInFlight = false;
        this.media.set(items);
        if (!this.hasProcessingMedia()) {
          if (items.some((m) => m.processing_status === 'failed')) {
            this.mediaError.set($localize`:@@media.processingFailedNotice:Some images could not be processed. Delete them and try again.`);
          } else {
            this.mediaOk.set($localize`:@@media.processingComplete:Images processed and pending review.`);
          }
        }
        this.syncMediaPolling();
      },
      error: () => {
        this.mediaPollInFlight = false;
      },
    });
  }

  async onPhotosSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    await this.uploadMediaFiles(files, 'photo');
    input.value = '';
  }

  async onVideosSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    await this.uploadMediaFiles(files, 'video');
    input.value = '';
  }

  private getVideoDuration(file: File): Promise<number | null> {
    return new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve(null);
        return;
      }
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      const cleanup = (value: number | null) => {
        URL.revokeObjectURL(url);
        video.remove();
        resolve(value);
      };
      video.preload = 'metadata';
      video.onloadedmetadata = () => cleanup(Number.isFinite(video.duration) ? video.duration : null);
      video.onerror = () => cleanup(null);
      video.src = url;
    });
  }

  private loadImageElement(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('INVALID_TYPE'));
      };
      img.src = url;
    });
  }

  private averageHashHex(img: HTMLImageElement): string {
    const hashCanvas = document.createElement('canvas');
    hashCanvas.width = 8;
    hashCanvas.height = 8;
    const hctx = hashCanvas.getContext('2d', { willReadFrequently: true });
    if (!hctx) return '';
    hctx.drawImage(img, 0, 0, 8, 8);
    const data = hctx.getImageData(0, 0, 8, 8).data;
    const lums: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      lums.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    const avg = lums.reduce((sum, value) => sum + value, 0) / lums.length;
    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      let nibble = 0;
      for (let b = 0; b < 4; b++) {
        nibble = (nibble << 1) | (lums[i + b] >= avg ? 1 : 0);
      }
      hex += nibble.toString(16);
    }
    return hex;
  }

  private async processPhoto(file: File): Promise<{ file: File; perceptualHash: string }> {
    const img = await this.loadImageElement(file);
    const perceptualHash = this.averageHashHex(img);

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    const maxDimension = 2048;
    const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PROCESS_FAILED');
    // Re-encoding through canvas strips EXIF/GPS metadata from the uploaded image.
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('PROCESS_FAILED'))), 'image/webp', 0.88);
    });
    const baseName = (file.name.replace(/\.[^.]+$/, '') || 'photo').replace(/[^A-Za-z0-9._-]+/g, '_');
    return {
      file: new File([blob], `${baseName}.webp`, { type: 'image/webp' }),
      perceptualHash,
    };
  }

  private async uploadMediaFiles(files: File[], type: 'photo' | 'video'): Promise<void> {
    if (!files.length) return;
    if (!this.auth.user()?.emailVerified) {
      this.mediaError.set($localize`:@@media.emailVerificationRequired:Verify your email address before uploading media.`);
      return;
    }
    this.mediaError.set(null);
    this.mediaOk.set(null);
    this.mediaUploading.set(true);

    const maxPhotos = 12;
    const maxVideos = 2;
    const available = type === 'photo' ? maxPhotos - this.photos().length : maxVideos - this.videos().length;
    if (available <= 0 || files.length > available) {
      this.mediaError.set($localize`:@@media.limitError:You can only have up to 12 photos and 2 videos in your gallery.`);
      this.mediaUploading.set(false);
      return;
    }

    let uploaded = 0;
    let processingQueued = 0;
    let errorMessage: string | null = null;

    for (const sourceFile of files) {
      try {
        let uploadFile = sourceFile;
        let durationSeconds: number | null = null;
        let perceptualHash: string | null = null;
        if (type === 'photo') {
          if (!sourceFile.type.startsWith('image/')) throw new Error('INVALID_TYPE');
          if (sourceFile.size > 10 * 1024 * 1024) throw new Error('PHOTO_TOO_LARGE');
          const processed = await this.processPhoto(sourceFile);
          uploadFile = processed.file;
          perceptualHash = processed.perceptualHash || null;
          if (uploadFile.size > 10 * 1024 * 1024) throw new Error('PHOTO_TOO_LARGE');
        } else {
          if (!sourceFile.type.startsWith('video/')) throw new Error('INVALID_TYPE');
          const duration = await this.getVideoDuration(sourceFile);
          if (duration === null) throw new Error('DURATION_ERROR');
          if (duration > 30) throw new Error('VIDEO_TOO_LONG');
          durationSeconds = Math.ceil(duration);
        }

        const signed = await firstValueFrom(
          this.mediaService.sign({
            type,
            filename: uploadFile.name,
            content_type: uploadFile.type || 'application/octet-stream',
            size_bytes: uploadFile.size,
            duration_seconds: durationSeconds,
          })
        );
        await firstValueFrom(this.mediaService.uploadToSignedUrl(signed, uploadFile));
        const created = await firstValueFrom(
          this.mediaService.create({ type, url: signed.public_url, perceptual_hash: perceptualHash })
        );
        uploaded++;
        if (created.processing_status === 'queued' || created.processing_status === 'processing') {
          processingQueued++;
        }
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (code === 'PHOTO_TOO_LARGE') {
          errorMessage = $localize`:@@media.photoTooLarge:Each photo must be 10 MB or smaller.`;
        } else if (code === 'VIDEO_TOO_LONG') {
          errorMessage = $localize`:@@media.videoTooLong:Videos must be 30 seconds or shorter.`;
        } else if (code === 'INVALID_TYPE') {
          errorMessage = $localize`:@@media.invalidType:Invalid file type.`;
        } else if (code === 'DURATION_ERROR') {
          errorMessage = $localize`:@@media.durationError:Could not read video duration.`;
        } else {
          errorMessage = $localize`:@@media.uploadError:Could not upload media. Check the file and storage configuration.`;
        }
      }
    }

    this.mediaUploading.set(false);
    if (uploaded > 0) {
      this.mediaOk.set(
        processingQueued > 0
          ? $localize`:@@media.uploadedProcessing:Media uploaded — processing images now. This may take a few seconds; the gallery updates automatically.`
          : $localize`:@@media.uploadedPending:Media uploaded for review. It will appear publicly after approval.`
      );
      this.analytics.track('media_uploaded', { type, count: uploaded });
      this.loadMedia();
    }
    if (errorMessage) {
      this.mediaError.set(errorMessage);
    }
  }

  openLightbox(index: number): void {
    if (!this.media().length) return;
    this.lightboxIndex.set(Math.max(0, Math.min(index, this.media().length - 1)));
    this.lightboxOpen.set(true);
  }

  closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  prevLightbox(): void {
    const length = this.media().length;
    if (length <= 1) return;
    this.lightboxIndex.update((index) => (index - 1 + length) % length);
  }

  nextLightbox(): void {
    const length = this.media().length;
    if (length <= 1) return;
    this.lightboxIndex.update((index) => (index + 1) % length);
  }

  onLightboxBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeLightbox();
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.lightboxOpen()) return;
    if (event.key === 'Escape') {
      this.closeLightbox();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevLightbox();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextLightbox();
    }
  }

  deleteMedia(item: MediaItem): void {
    this.mediaError.set(null);
    this.mediaOk.set(null);
    this.mediaService.delete(item.id).subscribe({
      next: () => {
        this.media.update((list) => list.filter((m) => m.id !== item.id));
        if (!this.media().length) this.closeLightbox();
        this.mediaOk.set($localize`:@@media.deleted:Media deleted.`);
      },
      error: () => this.mediaError.set($localize`:@@media.deleteError:Could not delete media.`),
    });
  }

  submitAd(): void {
    if (this.adForm.invalid) {
      this.adForm.markAllAsTouched();
      return;
    }
    const value = this.adForm.getRawValue();
    if (value.status === 'published' && !this.auth.user()?.emailVerified) {
      this.submitError.set($localize`:@@form.emailVerificationRequired:Verify your email address before publishing an ad.`);
      return;
    }
    if (value.status === 'published' && (!value.country_code || !value.city_id)) {
      this.submitError.set($localize`:@@form.locationRequired:Country and city are required to publish an ad.`);
      return;
    }
    if (value.status === 'published' && !this.profile()?.phone_number) {
      this.submitError.set(
        $localize`:@@form.contactRequiredToPublish:Add a phone number in your profile before publishing an ad.`
      );
      return;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.submitOk.set(null);

    const commonPayload = {
      title: value.title,
      description: value.description,
      services: { tags: this.parseServiceTags(value.services_text) },
      status: value.status,
      country_code: value.country_code || null,
      city_id: value.city_id || null,
    };
    const editingId = this.editingAdId();
    const request$ = editingId
      ? this.adsService.updateAd(editingId, commonPayload)
      : this.adsService.createAd(commonPayload);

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
        this.analytics.track(
          ad.status === 'published' ? 'ad_published' : ad.status === 'pending_review' ? 'ad_submitted_review' : 'ad_saved',
          { status: ad.status, mode: editingId ? 'edit' : 'create' }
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
