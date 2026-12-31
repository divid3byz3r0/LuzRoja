import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirm = group.get('confirm_password')?.value;
  return password === confirm ? null : { passwordMismatch: true };
}

type AuthMode = 'signin' | 'register' | 'reset' | 'email_link';

@Component({
  selector: 'app-auth-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-panel">
      @if (auth.emailLinkPending()) {
        <div class="email-link-box">
          <h3 i18n="@@auth.emailLinkCompleteTitle">Complete email link sign-in</h3>
          @if (auth.emailLinkEmail()) {
            <p class="muted small" i18n="@@auth.emailLinkSigningIn">Signing you in with your email link...</p>
            <p class="muted small">{{ auth.emailLinkEmail() }}</p>
            <button type="button" class="btn btn-full" (click)="continueEmailLink()" [disabled]="auth.emailActionBusy()">
              @if (auth.emailActionBusy()) {<span i18n="@@auth.emailLinkCompleting">Signing in...</span>} @else {<span i18n="@@auth.emailLinkContinue">Continue sign-in</span>}
            </button>
          } @else {
            <p class="muted small" i18n="@@auth.emailLinkEmailPrompt">We couldn't find the email on this device. Enter the email you used to request the sign-in link.</p>
            <form [formGroup]="emailLinkForm" (ngSubmit)="submitEmailLinkEmail()" novalidate>
              <label for="auth-link-email" i18n="@@auth.emailLabel">Email</label>
              <input id="auth-link-email" type="email" formControlName="email" autocomplete="email" />
              @if (emailLinkForm.controls.email.invalid && emailLinkForm.controls.email.touched) {
                <p class="error-text" i18n="@@auth.emailError">Enter a valid email address.</p>
              }
              <button type="submit" class="btn btn-full" [disabled]="auth.emailActionBusy()">
                @if (auth.emailActionBusy()) {<span i18n="@@auth.emailLinkCompleting">Signing in...</span>} @else {<span i18n="@@auth.emailLinkCompleteButton">Complete sign-in</span>}
              </button>
            </form>
          }
          @if (auth.authError()) {
            <p class="error-text" role="alert">{{ auth.authError() }}</p>
          }
          <button type="button" class="link-btn back-link" (click)="cancelEmailLink()" i18n="@@auth.backToSignIn">Back to sign in</button>
        </div>
      } @else if (auth.user()) {
        <div class="signed-in">
          <p class="muted" i18n="@@auth.alreadySignedIn">You are already signed in.</p>
          <p><strong>{{ auth.user()?.displayName || auth.user()?.email }}</strong></p>
          <a class="btn" routerLink="/dashboard" i18n="@@guide.startCta">Go to My Profile</a>
        </div>
      } @else {
        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" [class.active]="mode() === 'signin'" [attr.aria-selected]="mode() === 'signin'" (click)="setMode('signin')" i18n="@@auth.signInTab">Sign in</button>
          <button type="button" role="tab" [class.active]="mode() === 'register'" [attr.aria-selected]="mode() === 'register'" (click)="setMode('register')" i18n="@@auth.registerTab">Create account</button>
        </div>

        @if (mode() === 'signin') {
          <form [formGroup]="signInForm" (ngSubmit)="submitSignIn()" novalidate>
            <label for="auth-signin-email" i18n="@@auth.emailLabel">Email</label>
            <input id="auth-signin-email" type="email" formControlName="email" autocomplete="email" />
            @if (signInForm.controls.email.invalid && signInForm.controls.email.touched) {
              <p class="error-text" i18n="@@auth.emailError">Enter a valid email address.</p>
            }

            <label for="auth-signin-password" i18n="@@auth.passwordLabel">Password</label>
            <input id="auth-signin-password" type="password" formControlName="password" autocomplete="current-password" />
            @if (signInForm.controls.password.invalid && signInForm.controls.password.touched) {
              <p class="error-text" i18n="@@auth.passwordRequired">Password is required.</p>
            }

            <div class="auth-link-row">
              <button type="button" class="link-btn" (click)="setMode('reset')" i18n="@@auth.forgotPassword">Forgot password?</button>
              <button type="button" class="link-btn" (click)="setMode('email_link')" i18n="@@auth.useEmailLink">Email me a sign-in link</button>
            </div>

            <button type="submit" class="btn btn-full" [disabled]="auth.signingIn()">
              @if (auth.signingIn()) {<span i18n="@@auth.signingIn">Signing in...</span>} @else {<span i18n="@@auth.signInButton">Sign in</span>}
            </button>
          </form>
        }

        @if (mode() === 'register') {
          <form [formGroup]="registerForm" (ngSubmit)="submitRegister()" novalidate>
            <label for="auth-register-name" i18n="@@auth.displayNameLabel">Display name</label>
            <input id="auth-register-name" type="text" formControlName="display_name" autocomplete="nickname" />
            @if (registerForm.controls.display_name.invalid && registerForm.controls.display_name.touched) {
              <p class="error-text" i18n="@@form.displayNameError">Display name must be 2–120 characters.</p>
            }

            <label for="auth-register-email" i18n="@@auth.emailLabel">Email</label>
            <input id="auth-register-email" type="email" formControlName="email" autocomplete="email" />
            @if (registerForm.controls.email.invalid && registerForm.controls.email.touched) {
              <p class="error-text" i18n="@@auth.emailError">Enter a valid email address.</p>
            }

            <label for="auth-register-password" i18n="@@auth.passwordLabel">Password</label>
            <input id="auth-register-password" type="password" formControlName="password" autocomplete="new-password" />
            @if (registerForm.controls.password.invalid && registerForm.controls.password.touched) {
              <p class="error-text" i18n="@@auth.passwordError">Password must be at least 8 characters.</p>
            }

            <label for="auth-register-confirm" i18n="@@auth.confirmPasswordLabel">Confirm password</label>
            <input id="auth-register-confirm" type="password" formControlName="confirm_password" autocomplete="new-password" />
            @if (registerForm.controls.confirm_password.touched && registerForm.hasError('passwordMismatch')) {
              <p class="error-text" i18n="@@auth.passwordMismatch">Passwords do not match.</p>
            }

            <label class="auth-check">
              <input type="checkbox" formControlName="accept_terms" />
              <span>
                <span i18n="@@auth.acceptTermsPrefix">I confirm I am 18+ and accept the</span>
                <a routerLink="/legal/terms" target="_blank" rel="noopener" i18n="@@auth.termsLink">Terms</a>
                <span i18n="@@auth.andLabel">and</span>
                <a routerLink="/legal/privacy" target="_blank" rel="noopener" i18n="@@auth.privacyLink">Privacy Policy</a>.
              </span>
            </label>
            @if (registerForm.controls.accept_terms.invalid && registerForm.controls.accept_terms.touched) {
              <p class="error-text" i18n="@@auth.acceptTermsRequired">You must accept the terms to create an account.</p>
            }

            <button type="submit" class="btn btn-full" [disabled]="auth.signingIn()">
              @if (auth.signingIn()) {<span i18n="@@auth.creatingAccount">Creating account...</span>} @else {<span i18n="@@auth.registerButton">Create account</span>}
            </button>
          </form>
        }

        @if (mode() === 'email_link') {
          <div class="reset-box">
            <h3 i18n="@@auth.emailLinkTitle">Sign in with an email link</h3>
            <p class="muted small" i18n="@@auth.emailLinkHelp">No password needed. Enter your email and we'll send you a one-time sign-in link.</p>
            @if (linkSent()) {
              <p class="ok-text" i18n="@@auth.emailLinkSent">Check your inbox for the sign-in link. Open it on this same browser to finish signing in.</p>
            } @else {
              <form [formGroup]="emailLinkForm" (ngSubmit)="submitEmailLink()" novalidate>
                <label for="auth-email-link" i18n="@@auth.emailLabel">Email</label>
                <input id="auth-email-link" type="email" formControlName="email" autocomplete="email" />
                @if (emailLinkForm.controls.email.invalid && emailLinkForm.controls.email.touched) {
                  <p class="error-text" i18n="@@auth.emailError">Enter a valid email address.</p>
                }
                <button type="submit" class="btn btn-full" [disabled]="auth.signingIn()">
                  @if (auth.signingIn()) {<span i18n="@@auth.sendingLink">Sending link...</span>} @else {<span i18n="@@auth.sendLinkButton">Send sign-in link</span>}
                </button>
              </form>
            }
            <button type="button" class="link-btn back-link" (click)="setMode('signin')" i18n="@@auth.backToSignIn">Back to sign in</button>
          </div>
        }

        @if (mode() === 'reset') {
          <div class="reset-box">
            <h3 i18n="@@auth.resetTitle">Reset password</h3>
            <p class="muted small" i18n="@@auth.resetHelp">Enter your account email and we'll send you a password reset link.</p>
            @if (resetSent()) {
              <p class="ok-text" i18n="@@auth.resetSent">If an account exists for that email, a password reset link is on its way.</p>
            } @else {
              <form [formGroup]="resetForm" (ngSubmit)="submitReset()" novalidate>
                <label for="auth-reset-email" i18n="@@auth.emailLabel">Email</label>
                <input id="auth-reset-email" type="email" formControlName="email" autocomplete="email" />
                @if (resetForm.controls.email.invalid && resetForm.controls.email.touched) {
                  <p class="error-text" i18n="@@auth.emailError">Enter a valid email address.</p>
                }
                <button type="submit" class="btn btn-full" [disabled]="auth.signingIn()">
                  @if (auth.signingIn()) {<span i18n="@@auth.sendingReset">Sending...</span>} @else {<span i18n="@@auth.sendResetButton">Send reset link</span>}
                </button>
              </form>
            }
            <button type="button" class="link-btn back-link" (click)="setMode('signin')" i18n="@@auth.backToSignIn">Back to sign in</button>
          </div>
        }

        <div class="auth-divider"><span i18n="@@auth.or">or</span></div>
        <button type="button" class="btn btn-secondary btn-full" (click)="signInWithGoogle()" [disabled]="auth.signingIn()" i18n="@@auth.continueGoogle">Continue with Google</button>

        @if (auth.authError()) {
          <p class="error-text" role="alert">{{ auth.authError() }}</p>
        }
      }
    </div>
  `,
  styles: `
    .auth-panel { width: 100%; }
    .auth-tabs { display: flex; gap: 0; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; margin-bottom: 1rem; }
    .auth-tabs button { flex: 1; min-height: 42px; padding: 0.55rem 0.75rem; border: 0; background: #111; color: var(--text-muted); font: inherit; font-weight: 700; font-size: 0.85rem; cursor: pointer; }
    .auth-tabs button + button { border-left: 1px solid var(--border); }
    .auth-tabs button.active { background: var(--accent); color: #fff; }
    label { display: block; font-size: 0.82rem; color: var(--text-muted); margin: 0.65rem 0 0.25rem; }
    input[type='email'], input[type='password'], input[type='text'] { width: 100%; padding: 0.6rem 0.7rem; background: #0d0d0d; border: 1px solid var(--border); border-radius: 4px; color: var(--text); font: inherit; }
    input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .auth-check { display: flex; gap: 0.5rem; align-items: flex-start; font-size: 0.8rem; color: var(--text); margin-top: 0.8rem; line-height: 1.4; }
    .auth-check input { width: auto; margin-top: 0.2rem; }
    .auth-check a { color: #fff; text-decoration: underline; }
    .btn-full { width: 100%; margin-top: 0.85rem; }
    .auth-link-row { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.45rem; }
    .link-btn { background: none; border: none; padding: 0; color: var(--text-muted); font: inherit; font-size: 0.8rem; text-decoration: underline; cursor: pointer; }
    .link-btn:hover { color: #fff; }
    .auth-divider { display: flex; align-items: center; gap: 0.6rem; margin: 1rem 0 0.25rem; color: var(--text-muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .auth-divider::before, .auth-divider::after { content: ''; flex: 1; border-top: 1px solid var(--border); }
    .reset-box h3, .email-link-box h3 { margin: 0.25rem 0 0.4rem; font-size: 1rem; }
    .reset-box p, .email-link-box p { margin: 0 0 0.5rem; }
    .email-link-box label { margin-top: 0.5rem; }
    .email-link-box .btn { margin-top: 0.75rem; }
    .back-link { margin-top: 0.7rem; }
    .error-text { color: #ff8a8a; font-size: 0.83rem; margin: 0.4rem 0 0; }
    .ok-text { color: #8affb0; font-size: 0.85rem; margin: 0.4rem 0 0; }
    .signed-in { display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-start; }
    .signed-in p { margin: 0; }
  `,
})
export class AuthPanelComponent {
  readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly mode = signal<AuthMode>('signin');
  readonly resetSent = signal(false);
  readonly linkSent = signal(false);

  readonly signInForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  readonly registerForm = this.fb.group(
    {
      display_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirm_password: ['', [Validators.required]],
      accept_terms: [false, [Validators.requiredTrue]],
    },
    { validators: passwordsMatch }
  );

  readonly resetForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly emailLinkForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  setMode(next: AuthMode): void {
    this.mode.set(next);
    this.resetSent.set(false);
    this.linkSent.set(false);
    this.auth.clearAuthError();
    const email = this.signInForm.controls.email.value;
    if (next === 'reset' && !this.resetForm.controls.email.value && email) {
      this.resetForm.patchValue({ email });
    }
    if (next === 'email_link' && !this.emailLinkForm.controls.email.value && email) {
      this.emailLinkForm.patchValue({ email });
    }
  }

  signInWithGoogle(): void {
    this.auth.clearAuthError();
    void this.auth.signInWithGoogle();
  }

  async submitSignIn(): Promise<void> {
    if (this.signInForm.invalid) {
      this.signInForm.markAllAsTouched();
      return;
    }
    const value = this.signInForm.getRawValue();
    await this.auth.signInWithEmail(value.email, value.password);
  }

  async submitRegister(): Promise<void> {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    const value = this.registerForm.getRawValue();
    await this.auth.registerWithEmail(value.display_name, value.email, value.password);
  }

  async submitEmailLink(): Promise<void> {
    if (this.emailLinkForm.invalid) {
      this.emailLinkForm.markAllAsTouched();
      return;
    }
    const ok = await this.auth.sendSignInLink(this.emailLinkForm.controls.email.value);
    if (ok) this.linkSent.set(true);
  }

  continueEmailLink(): void {
    void this.auth.completeEmailLinkSignIn();
  }

  async submitEmailLinkEmail(): Promise<void> {
    if (this.emailLinkForm.invalid) {
      this.emailLinkForm.markAllAsTouched();
      return;
    }
    await this.auth.completeEmailLinkSignIn(this.emailLinkForm.controls.email.value);
  }

  cancelEmailLink(): void {
    this.auth.cancelEmailLinkSignIn();
  }

  async submitReset(): Promise<void> {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    const ok = await this.auth.sendPasswordReset(this.resetForm.controls.email.value);
    if (ok) this.resetSent.set(true);
  }
}
