import { DatePipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, HostListener, PLATFORM_ID, computed, effect, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AdsService } from '../../core/services/ads.service';
import { AuthService } from '../../core/services/auth.service';
import { CommentsService } from '../../core/services/comments.service';
import { LabelsService } from '../../core/services/labels.service';
import { MediaService } from '../../core/services/media.service';
import { ReportsService } from '../../core/services/reports.service';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { categoryModelsLabel } from '../../core/seo-phrases';
import { UserService } from '../../core/services/user.service';
import { Ad, AdCategory, AdContact, Comment, CurrentUser, MediaItem } from '../../core/services/api.types';

const CATEGORY_PATHS: Record<AdCategory, string> = { female: 'women', male: 'men', trans: 'trans' };

@Component({
  selector: 'app-ad-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, RouterLink],
  template: `
    <section class="container page">
      <a class="back-link" [routerLink]="categoryLink()" i18n="@@adDetail.back">← Back to listings</a>

      @if (loading()) {
        <div class="card state" i18n="@@adDetail.loading">Loading profile...</div>
      } @else if (error()) {
        <div class="card state error">
          <strong i18n="@@adDetail.errorTitle">Could not load this profile.</strong>
          <p class="muted">{{ error() }}</p>
        </div>
      } @else if (ad()) {
        @let item = ad()!;
        <article class="card hero-card">
          <div class="hero-head">
            <div>
              <p class="eyebrow">{{ labels.category(item.category ?? 'female') }} · {{ labels.tier(item.tier) }}</p>
              <h1>{{ item.title }}</h1>
              @if (item.model_display_name) {
                <p class="muted byline" i18n="@@adDetail.by">By {{ item.model_display_name }}</p>
              }
              @if (item.city_name) {
                <p class="location">{{ item.city_name }}@if (item.country_name) {, {{ item.country_name }}}</p>
              }
            </div>
            <div class="badges">
              @if (item.verified) {
                <span class="verified-badge" i18n="@@listings.verified">Verified</span>
              }
              <span class="badge">{{ labels.adStatus(item.status) }}</span>
              <span class="badge" i18n="@@adDetail.views">{{ item.view_count }} views</span>
            </div>
          </div>
          <p class="description">{{ item.description || '' }}</p>
          @if (serviceTags().length) {
            <div class="tags">
              @for (tag of serviceTags(); track tag) {
                <span class="tag">{{ tag }}</span>
              }
            </div>
          }
          @if (physicalItems().length) {
            <ul class="traits">
              @for (trait of physicalItems(); track trait.label) {
                <li><span class="muted">{{ trait.label }}:</span> {{ trait.value }}</li>
              }
            </ul>
          }
          @if (reportSubmitted()) {
            <p class="ok-text" i18n="@@report.submitted">Report submitted. Thank you.</p>
          }
          @if (item.status !== 'published') {
            <p class="muted notice" i18n="@@adDetail.notPublished">This ad is not publicly published yet.</p>
          } @else {
            <div class="contact-block">
              <div class="hero-actions">
                <button type="button" class="btn" (click)="loadContact()" [disabled]="contactLoading()">
                  @if (contactLoading()) {<span i18n="@@adDetail.contactLoading">Loading contact...</span>} @else {<span i18n="@@adDetail.contactModel">Contact model</span>}
                </button>
                <button type="button" class="btn btn-secondary" (click)="openReport('ad', item.id)" i18n="@@adDetail.reportAd">Report this ad</button>
              </div>
              @if (contactError()) {
                <p class="error-text">{{ contactError() }}</p>
              }
              @if (contactOpen()) {
                <div class="contact-card">
                  @if (contact()?.phone_number; as phone) {
                    <p><span i18n="@@adDetail.phoneLabel">Phone:</span> <a [href]="'tel:' + phone">{{ phone }}</a></p>
                    <p class="contact-actions">
                      <a class="btn btn-secondary small-btn" [href]="'https://wa.me/' + whatsAppPhone(phone)" target="_blank" rel="noopener noreferrer" (click)="trackWhatsAppContact(item.id)" i18n="@@adDetail.whatsAppContact">Message on WhatsApp</a>
                    </p>
                  } @else {
                    <p class="muted" i18n="@@adDetail.noContact">Phone not provided.</p>
                  }
                </div>
              }
            </div>
          }
          @if (item.status === 'published') {
            <div class="share-block">
              <span class="muted small" i18n="@@adDetail.shareTitle">Share this profile</span>
              <div class="share-actions">
                <a class="btn btn-secondary small-btn" [href]="whatsAppShareUrl()" target="_blank" rel="noopener noreferrer" (click)="trackShareClick('whatsapp', item.id)" i18n="@@adDetail.shareWhatsApp">Share on WhatsApp</a>
                <a class="btn btn-secondary small-btn" [href]="telegramShareUrl()" target="_blank" rel="noopener noreferrer" (click)="trackShareClick('telegram', item.id)" i18n="@@adDetail.shareTelegram">Share on Telegram</a>
                <button type="button" class="btn btn-secondary small-btn" (click)="copyShareLink(item.id)">
                  @if (shareCopied()) {<span i18n="@@adDetail.linkCopied">Link copied</span>} @else {<span i18n="@@adDetail.copyLink">Copy link</span>}
                </button>
              </div>
            </div>
          }
        </article>

        <section class="section">
          <div class="section-head">
            <h2 i18n="@@adDetail.gallery">Gallery</h2>
            <p class="muted"><span i18n="@@adDetail.photos">Photos</span>: {{ photos().length }}/12 · <span i18n="@@adDetail.videos">Videos</span>: {{ videos().length }}/2</p>
          </div>
          @if (media().length === 0) {
            <div class="card state muted" i18n="@@adDetail.noMedia">No media uploaded yet.</div>
          } @else {
            <div class="gallery">
              @for (m of media(); track m.id; let i = $index) {
                <figure class="media-card card" [class.is-blurred]="!isMediaRevealed(m.id)">
                  <button type="button" class="media-open" (click)="openLightbox(i)" aria-label="18+ content. Click to view image" i18n-aria-label="@@public.revealImageAria">
                    @if (m.type === 'photo') {
                      <img [src]="m.url" [alt]="item.title" loading="lazy" />
                    } @else {
                      <video [src]="m.url" [poster]="m.thumbnail_url || undefined" preload="metadata"></video>
                    }
                    @if (!isMediaRevealed(m.id)) {
                      <span class="media-blur-overlay" aria-hidden="true">
                        <span class="blur-pill">
                          <span class="blur-age">18+</span>
                          <span i18n="@@public.revealImage">Click to view image</span>
                        </span>
                      </span>
                    }
                  </button>
                </figure>
              }
            </div>
          }
        </section>

        <section class="section">
          <div class="section-head">
            <h2 i18n="@@adDetail.comments">Comments ({{ comments().length }})</h2>
          </div>

          @if (comments().length === 0) {
            <p class="muted" i18n="@@adDetail.noComments">No approved comments yet.</p>
          } @else {
            <ul class="comment-list">
              @for (comment of comments(); track comment.id) {
                <li class="card comment">
                  <div class="comment-meta">
                    <strong>@if (comment.author_name) {{{ comment.author_name }}} @else {<span i18n="@@admin.guest">Guest</span>}</strong>
                    @if (comment.model_id) {
                      <span class="badge owner-badge" i18n="@@adDetail.ownerReply">Model reply</span>
                    }
                    <span class="muted small">{{ comment.created_at | date: 'medium' }}</span>
                    <button type="button" class="comment-report" (click)="openReport('comment', comment.id)" i18n="@@adDetail.reportComment">Report</button>
                  </div>
                  <p>{{ comment.body }}</p>
                </li>
              }
            </ul>
          }

          @if (canReply()) {
            <div class="card panel reply-panel">
              <h3 i18n="@@adDetail.replyTitle">Reply as model</h3>
              <form [formGroup]="replyForm" (ngSubmit)="submitReply()" novalidate>
                <label for="reply-body" i18n="@@adDetail.replyLabel">Reply</label>
                <textarea id="reply-body" rows="3" formControlName="body"></textarea>
                @if (replyError()) {
                  <p class="error-text">{{ replyError() }}</p>
                }
                <button type="submit" class="btn" [disabled]="replySending()">
                  @if (replySending()) {<span i18n="@@adDetail.replySending">Sending...</span>} @else {<span i18n="@@adDetail.replySubmit">Post reply</span>}
                </button>
              </form>
            </div>
          }

          <div class="card panel comment-panel">
            <h3 i18n="@@adDetail.leaveComment">Leave a comment</h3>
            <p class="muted small" i18n="@@adDetail.moderationNote">
              Guest comments are reviewed before appearing publicly.
            </p>
            @if (commentSubmitted()) {
              <p class="ok-text" i18n="@@adDetail.commentSubmitted">Comment submitted for moderation.</p>
            }
            <form [formGroup]="commentForm" (ngSubmit)="submitComment()" novalidate>
              <label for="comment-author" i18n="@@adDetail.authorName">Your name</label>
              <input id="comment-author" type="text" formControlName="author_name" autocomplete="name" />
              @if (commentForm.controls.author_name.invalid && commentForm.controls.author_name.touched) {
                <p class="error-text" i18n="@@adDetail.authorError">Name must be 2–80 characters.</p>
              }

              <label for="comment-body" i18n="@@adDetail.commentBody">Comment</label>
              <textarea id="comment-body" rows="4" formControlName="body"></textarea>
              @if (commentForm.controls.body.invalid && commentForm.controls.body.touched) {
                <p class="error-text" i18n="@@adDetail.bodyError">Comment is required.</p>
              }
              @if (commentError()) {
                <p class="error-text">{{ commentError() }}</p>
              }
              <button type="submit" class="btn" [disabled]="commentSending()">
                @if (commentSending()) {<span i18n="@@adDetail.commentSending">Sending...</span>} @else {<span i18n="@@adDetail.commentSubmit">Submit comment</span>}
              </button>
            </form>
          </div>
        </section>
      }

      @if (lightboxOpen()) {
        <div class="lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Gallery viewer" i18n-aria-label="@@gallery.viewer" (click)="onLightboxBackdrop($event)">
          <div class="lightbox" (click)="$event.stopPropagation()">
            <button type="button" class="lightbox-close" (click)="closeLightbox()" aria-label="Close gallery" i18n-aria-label="@@gallery.close">✕</button>
            @if (currentMedia(); as item) {
              <div class="lightbox-stage">
                <button type="button" class="lightbox-nav prev" (click)="prevLightbox()" [disabled]="media().length <= 1" aria-label="Previous media" i18n-aria-label="@@gallery.prev">‹</button>
                @if (item.type === 'photo') {
                  <img [src]="item.url" [alt]="ad()?.title || ''" />
                } @else {
                  <video [src]="item.url" [poster]="item.thumbnail_url || undefined" controls autoplay preload="metadata"></video>
                }
                <button type="button" class="lightbox-nav next" (click)="nextLightbox()" [disabled]="media().length <= 1" aria-label="Next media" i18n-aria-label="@@gallery.next">›</button>
              </div>
              <p class="lightbox-counter">{{ lightboxIndex() + 1 }} / {{ media().length }}</p>
            }
          </div>
        </div>
      }

      @if (reportOpen()) {
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-modal-title" (click)="onReportBackdrop($event)">
          <div class="modal card">
            <h3 id="report-modal-title" i18n="@@report.title">Report content</h3>
            <form [formGroup]="reportForm" (ngSubmit)="submitReport()" novalidate>
              <label for="report-reason" i18n="@@report.reason">Reason</label>
              <select id="report-reason" formControlName="reason">
                <option value="spam" i18n="@@report.reasonSpam">Spam</option>
                <option value="stolen_photos" i18n="@@report.reasonStolen">Stolen photos</option>
                <option value="underage" i18n="@@report.reasonUnderage">Underage person</option>
                <option value="harassment" i18n="@@report.reasonHarassment">Harassment</option>
                <option value="fake_profile" i18n="@@report.reasonFake">Fake profile</option>
                <option value="other" i18n="@@report.reasonOther">Other</option>
              </select>

              <label for="report-details" i18n="@@report.details">Details (optional)</label>
              <textarea id="report-details" rows="3" formControlName="details"></textarea>

              <label for="report-name" i18n="@@report.yourName">Your name (optional)</label>
              <input id="report-name" type="text" formControlName="reporter_name" />

              <label for="report-email" i18n="@@report.yourEmail">Your email (optional)</label>
              <input id="report-email" type="email" formControlName="reporter_email" />
              @if (reportForm.controls.reporter_email.invalid && reportForm.controls.reporter_email.touched) {
                <p class="error-text" i18n="@@report.emailError">Enter a valid email address.</p>
              }
              @if (reportError()) {
                <p class="error-text">{{ reportError() }}</p>
              }
              <div class="modal-actions">
                <button type="button" class="btn btn-secondary" (click)="closeReport()" i18n="@@report.cancel">Cancel</button>
                <button type="submit" class="btn" [disabled]="reportSubmitting()">
                  @if (reportSubmitting()) {<span i18n="@@report.sending">Sending...</span>} @else {<span i18n="@@report.submit">Submit report</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .page { padding: 2rem 0 3rem; }
    .back-link { color: var(--text-muted); display: inline-block; margin-bottom: 1rem; }
    .back-link:hover { color: var(--text); }
    .state { padding: 1.25rem; }
    .error { border-color: rgba(215,38,45,0.5); }
    .hero-card { padding: 1.5rem; }
    .hero-head { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; align-items: flex-start; }
    h1 { margin: 0.35rem 0 0.5rem; font-size: clamp(1.8rem, 4vw, 2.8rem); text-transform: uppercase; }
    .byline { margin: 0; }
    .location { margin: 0.35rem 0 0; }
    .badges { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .badge { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-radius: 3px; color: var(--text-muted); }
    .verified-badge { padding: 0.25rem 0.5rem; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #0a0a0a; background: #fff; border-radius: 3px; }
    .description { margin: 1rem 0 0; white-space: pre-line; }
    .notice { margin: 0.75rem 0 0; }
    .contact-block { margin-top: 1rem; }
    .contact-card { margin-top: 0.75rem; padding: 0.75rem 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: #111; display: inline-flex; flex-direction: column; gap: 0.35rem; }
    .contact-card p { margin: 0; }
    .contact-card a { color: #fff; text-decoration: underline; }
    .contact-actions { margin-top: 0.5rem !important; }
    .contact-actions a.btn { text-decoration: none; }
    .hero-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-top: 1rem; }
    .share-block { display: flex; flex-direction: column; gap: 0.4rem; margin-top: 1.1rem; padding-top: 0.9rem; border-top: 1px solid var(--border); }
    .share-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .small-btn { padding: 0.45rem 0.75rem; min-height: 36px; font-size: 0.82rem; }
    .tags { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.75rem; }
    .tag { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.05em; padding: 0.22rem 0.5rem; border: 1px solid var(--border); border-radius: 999px; color: var(--text-muted); }
    .traits { list-style: none; padding: 0; margin: 0.75rem 0 0; display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.9rem; }
    .comment-report { background: none; border: none; color: var(--text-dim); font-size: 0.78rem; text-decoration: underline; cursor: pointer; padding: 0; }
    .comment-report:hover { color: #fff; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(10,10,10,0.82); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 1rem; overflow-y: auto; }
    .modal { width: min(100%, 520px); max-height: 90vh; overflow-y: auto; padding: 1.5rem; }
    .modal h3 { margin: 0 0 0.5rem; font-size: 1.2rem; }
    .modal-actions { display: flex; gap: 0.6rem; justify-content: flex-end; margin-top: 1rem; }
    .modal-actions .btn { margin-top: 0; }
    .section { padding: 1.5rem 0 0; }
    .section-head { display: flex; justify-content: space-between; gap: 1rem; align-items: baseline; flex-wrap: wrap; margin-bottom: 0.75rem; }
    .section-head h2 { margin: 0; font-size: 1.3rem; }
    .section-head p { margin: 0; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.75rem; }
    .media-card { margin: 0; overflow: hidden; aspect-ratio: 4 / 5; background: #111; }
    .media-card img, .media-card video { width: 100%; height: 100%; object-fit: cover; }
    .media-open { position: relative; display: block; width: 100%; height: 100%; padding: 0; border: none; background: transparent; cursor: zoom-in; overflow: hidden; }
    .media-open img, .media-open video { transition: filter 0.25s ease, transform 0.25s ease; }
    .media-card.is-blurred .media-open img, .media-card.is-blurred .media-open video { filter: blur(22px); transform: scale(1.08); }
    .media-open video { pointer-events: none; }
    .media-blur-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 0.75rem; background: rgba(5,5,5,0.28); pointer-events: none; }
    .blur-pill { display: flex; flex-direction: column; align-items: center; gap: 0.3rem; padding: 0.5rem 0.65rem; border-radius: 6px; border: 1px solid rgba(255,255,255,0.25); background: rgba(5,5,5,0.8); color: #fff; font-size: 0.75rem; font-weight: 700; line-height: 1.25; text-align: center; }
    .blur-age { display: inline-flex; align-items: center; justify-content: center; padding: 0.12rem 0.4rem; border-radius: 999px; background: var(--accent); color: #fff; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.04em; }
    .comment-list { list-style: none; padding: 0; margin: 0 0 1rem; display: flex; flex-direction: column; gap: 0.75rem; }
    .comment { padding: 0.9rem 1rem; }
    .comment-meta { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.35rem; }
    .comment p { margin: 0; white-space: pre-line; }
    .owner-badge { border-color: rgba(215,38,45,0.6); background: rgba(215,38,45,0.18); color: #fff; }
    .small { font-size: 0.78rem; }
    .panel { padding: 1.25rem; margin-top: 1rem; width: 100%; }
    .panel h3 { margin: 0 0 0.5rem; font-size: 1.05rem; }
    label { display: block; font-size: 0.85rem; color: var(--text-muted); margin: 0.75rem 0 0.3rem; }
    input, textarea { width: 100%; padding: 0.65rem 0.75rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input:focus, textarea:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    button[type='submit'] { margin-top: 0.85rem; width: 100%; }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .error-text { color: #ff8a8a; font-size: 0.85rem; margin: 0.35rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.35rem 0 0; }
  `,
})
export class AdDetailPageComponent {
  private readonly adsService = inject(AdsService);
  private readonly mediaService = inject(MediaService);
  private readonly commentsService = inject(CommentsService);
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly reportsService = inject(ReportsService);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  readonly labels = inject(LabelsService);

  readonly id = input<string>('');

  readonly ad = signal<Ad | null>(null);
  readonly media = signal<MediaItem[]>([]);
  readonly comments = signal<Comment[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly profile = signal<CurrentUser | null>(null);
  readonly commentSending = signal(false);
  readonly commentError = signal<string | null>(null);
  readonly commentSubmitted = signal(false);
  readonly replySending = signal(false);
  readonly replyError = signal<string | null>(null);
  readonly contact = signal<AdContact | null>(null);
  readonly contactOpen = signal(false);
  readonly contactLoading = signal(false);
  readonly contactError = signal<string | null>(null);
  readonly reportOpen = signal(false);
  readonly lightboxOpen = signal(false);
  readonly lightboxIndex = signal(0);
  readonly revealedMedia = signal<Set<string>>(new Set());
  readonly shareCopied = signal(false);
  readonly reportSubmitting = signal(false);
  readonly reportError = signal<string | null>(null);
  readonly reportSubmitted = signal(false);
  private reportTargetType: 'ad' | 'comment' = 'ad';
  private reportTargetId = '';
  private trackedAdId: string | null = null;

  readonly photos = computed(() => this.media().filter((m) => m.type === 'photo'));
  readonly videos = computed(() => this.media().filter((m) => m.type === 'video'));
  readonly categoryLink = computed(() => `/${CATEGORY_PATHS[this.ad()?.category ?? 'female']}`);
  readonly currentMedia = computed(() => this.media()[this.lightboxIndex()] ?? null);
  readonly serviceTags = computed(() => {
    const services = (this.ad()?.services ?? {}) as { tags?: unknown };
    return Array.isArray(services.tags) ? services.tags.filter((t): t is string => typeof t === 'string') : [];
  });
  readonly physicalItems = computed(() => {
    const physical = (this.ad()?.model_physical ?? {}) as Record<string, unknown>;
    const items: { label: string; value: string }[] = [];
    if (physical['height_cm'] != null) {
      items.push({ label: $localize`:@@adDetail.heightLabel:Height`, value: `${physical['height_cm']} cm` });
    }
    if (typeof physical['hair_color'] === 'string' && physical['hair_color']) {
      items.push({ label: $localize`:@@adDetail.hairLabel:Hair`, value: physical['hair_color'] });
    }
    if (typeof physical['eye_color'] === 'string' && physical['eye_color']) {
      items.push({ label: $localize`:@@adDetail.eyesLabel:Eyes`, value: physical['eye_color'] });
    }
    return items;
  });
  readonly canReply = computed(() => {
    const ad = this.ad();
    const profile = this.profile();
    return !!ad && !!profile && (profile.id === ad.model_id || profile.is_admin);
  });

  readonly commentForm = this.fb.group({
    author_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    body: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(2000)]],
  });

  readonly replyForm = this.fb.group({
    body: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(5000)]],
  });

  readonly reportForm = this.fb.group({
    reason: ['spam', [Validators.required]],
    details: ['', [Validators.maxLength(2000)]],
    reporter_name: ['', [Validators.maxLength(80)]],
    reporter_email: ['', [Validators.email]],
  });

  constructor() {
    effect(() => {
      const adId = this.id();
      if (adId) this.load(adId);
    });

    effect(() => {
      const ad = this.ad();
      if (!ad) return;
      const cityCountry = [ad.city_name, ad.country_name].filter(Boolean).join(', ');
      const titleSuffix = [ad.model_display_name, cityCountry].filter(Boolean).join(' · ');
      const title = titleSuffix ? `${ad.title} — ${titleSuffix} | Luz Roja` : `${ad.title} | Luz Roja`;
      const body = (ad.description || '').trim();
      const fallbackParts = [
        ad.title,
        ad.model_display_name,
        categoryModelsLabel(ad.category),
        cityCountry,
      ].filter(Boolean);
      const fallback = fallbackParts.length
        ? `${fallbackParts.join(' — ')}. ${$localize`:@@seo.adFallback:View this profile on Luz Roja.`}`
        : $localize`:@@seo.adFallback:View this profile on Luz Roja.`;
      let description = body || fallback;
      const cityName = (ad.city_name || '').trim();
      if (body && cityCountry && cityName && !body.toLowerCase().includes(cityName.toLowerCase())) {
        description = `${description} — ${cityCountry}`;
      }
      this.seo.setPage({
        title,
        description: description.slice(0, 160),
        robots: ad.status === 'published' ? 'index,follow' : 'noindex,nofollow',
      });
    });

    effect(() => {
      if (this.auth.user()) {
        this.users.getMe().subscribe({
          next: (profile) => this.profile.set(profile),
          error: () => this.profile.set(null),
        });
      } else {
        this.profile.set(null);
      }
    });
  }

  private load(adId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.contact.set(null);
    this.contactOpen.set(false);
    this.contactError.set(null);
    this.reportSubmitted.set(false);
    this.revealedMedia.set(new Set());
    this.shareCopied.set(false);
    forkJoin({
      ad: this.adsService.getAd(adId),
      media: this.mediaService.listForAd(adId),
      comments: this.commentsService.getForAd(adId),
    }).subscribe({
      next: ({ ad, media, comments }) => {
        this.ad.set(ad);
        this.media.set(media);
        this.comments.set(comments);
        this.loading.set(false);
        if (isPlatformBrowser(this.platformId) && this.trackedAdId !== adId) {
          this.trackedAdId = adId;
          this.adsService.trackView(adId).subscribe({
            next: (res) => this.ad.update((current) => (current ? { ...current, view_count: res.view_count } : current)),
            error: () => undefined,
          });
        }
      },
      error: () => {
        this.loading.set(false);
        this.error.set($localize`:@@adDetail.loadError:The profile may not exist or the API is offline.`);
      },
    });
  }

  isMediaRevealed(mediaId: string): boolean {
    return this.revealedMedia().has(mediaId);
  }

  whatsAppPhone(phone: string): string {
    return phone.replace(/\D/g, '');
  }

  trackWhatsAppContact(adId: string): void {
    this.analytics.track('whatsapp_contact_click', { ad_id: adId });
  }

  trackShareClick(channel: 'whatsapp' | 'telegram', adId: string): void {
    this.analytics.track('share_click', { channel, ad_id: adId });
  }

  openLightbox(index: number): void {
    if (!this.media().length) return;
    this.lightboxIndex.set(Math.max(0, Math.min(index, this.media().length - 1)));
    const item = this.media()[this.lightboxIndex()];
    if (item) {
      this.revealedMedia.update((revealed) => {
        const next = new Set(revealed);
        next.add(item.id);
        return next;
      });
      this.analytics.track('gallery_media_open', {
        ad_id: this.ad()?.id ?? '',
        media_type: item.type,
      });
    }
    this.lightboxOpen.set(true);
  }

  private profileShareUrl(source: 'whatsapp' | 'telegram' | 'copy'): string {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('utm_source', source === 'copy' ? 'copy_link' : source);
    url.searchParams.set('utm_medium', 'share');
    return url.toString();
  }

  private shareText(): string {
    return `${this.ad()?.title ?? 'Luz Roja'} — Luz Roja`;
  }

  whatsAppShareUrl(): string {
    const url = this.profileShareUrl('whatsapp');
    return url ? `https://wa.me/?text=${encodeURIComponent(`${this.shareText()} ${url}`)}` : '';
  }

  telegramShareUrl(): string {
    const url = this.profileShareUrl('telegram');
    return url
      ? `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(this.shareText())}`
      : '';
  }

  copyShareLink(adId: string): void {
    const url = this.profileShareUrl('copy');
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        this.shareCopied.set(true);
        this.analytics.track('share_click', { channel: 'copy_link', ad_id: adId });
        window.setTimeout(() => this.shareCopied.set(false), 2000);
      })
      .catch(() => undefined);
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

  openReport(type: 'ad' | 'comment', id: string): void {
    this.reportTargetType = type;
    this.reportTargetId = id;
    this.reportError.set(null);
    this.reportForm.reset({ reason: 'spam', details: '', reporter_name: '', reporter_email: '' });
    this.reportOpen.set(true);
  }

  closeReport(): void {
    this.reportOpen.set(false);
    this.reportError.set(null);
  }

  onReportBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeReport();
  }

  submitReport(): void {
    if (this.reportForm.invalid) {
      this.reportForm.markAllAsTouched();
      return;
    }
    const value = this.reportForm.getRawValue();
    this.reportSubmitting.set(true);
    this.reportError.set(null);
    this.reportsService
      .create({
        target_type: this.reportTargetType,
        target_id: this.reportTargetId,
        reason: value.reason,
        details: value.details.trim() || null,
        reporter_name: value.reporter_name.trim() || null,
        reporter_email: value.reporter_email.trim() || null,
      })
      .subscribe({
        next: () => {
          this.reportSubmitting.set(false);
          this.reportOpen.set(false);
          this.reportSubmitted.set(true);
        },
        error: (err: HttpErrorResponse) => {
          this.reportSubmitting.set(false);
          this.reportError.set(
            err.status === 429
              ? $localize`:@@report.rateLimited:Too many reports. Please try again shortly.`
              : $localize`:@@report.error:Could not submit report. Please try again.`
          );
        },
      });
  }

  loadContact(): void {
    const ad = this.ad();
    if (!ad || this.contactLoading()) return;
    this.contactLoading.set(true);
    this.contactError.set(null);
    this.adsService.getContact(ad.id).subscribe({
      next: (contact) => {
        this.contact.set(contact);
        this.contactLoading.set(false);
        this.contactOpen.set(true);
        this.analytics.track('contact_reveal', { ad_id: ad.id });
      },
      error: (err: HttpErrorResponse) => {
        this.contactLoading.set(false);
        this.contactError.set(
          err.status === 429
            ? $localize`:@@adDetail.contactRateLimited:Too many requests. Please try again shortly.`
            : $localize`:@@adDetail.contactError:Could not load contact info. Please try again.`
        );
      },
    });
  }

  submitComment(): void {
    const ad = this.ad();
    if (!ad) return;
    if (this.commentForm.invalid) {
      this.commentForm.markAllAsTouched();
      return;
    }
    this.commentSending.set(true);
    this.commentError.set(null);
    this.commentSubmitted.set(false);
    this.commentsService.createGuest(ad.id, this.commentForm.getRawValue()).subscribe({
      next: () => {
        this.commentSending.set(false);
        this.commentSubmitted.set(true);
        this.commentForm.reset({ author_name: '', body: '' });
      },
      error: (err: HttpErrorResponse) => {
        this.commentSending.set(false);
        this.commentError.set(
          err.status === 429
            ? $localize`:@@adDetail.rateLimited:Too many comments. Please try again shortly.`
            : $localize`:@@adDetail.commentError:Could not submit comment. Please try again.`
        );
      },
    });
  }

  submitReply(): void {
    const ad = this.ad();
    if (!ad) return;
    if (this.replyForm.invalid) {
      this.replyForm.markAllAsTouched();
      return;
    }
    this.replySending.set(true);
    this.replyError.set(null);
    this.commentsService.reply(ad.id, this.replyForm.getRawValue().body).subscribe({
      next: (comment) => {
        this.replySending.set(false);
        this.replyForm.reset({ body: '' });
        this.comments.update((list) => [comment, ...list]);
      },
      error: () => {
        this.replySending.set(false);
        this.replyError.set($localize`:@@adDetail.replyError:Could not post reply. Please try again.`);
      },
    });
  }
}
