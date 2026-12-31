import { DestroyRef, Injectable, LOCALE_ID, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';
import { AnalyticsService } from './analytics.service';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

type FirebaseAuthModule = typeof import('firebase/auth');

const EMAIL_FOR_SIGNIN_KEY = 'luzroja_email_for_signin';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly analytics = inject(AnalyticsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(this.platformId);
  private lastVerificationCheck = 0;

  readonly user = signal<AuthUser | null>(null);
  readonly ready = signal(!this.browser);
  readonly signingIn = signal(false);
  readonly authError = signal<string | null>(null);
  readonly emailActionBusy = signal(false);
  readonly emailActionOk = signal<string | null>(null);
  readonly emailLinkPending = signal(false);
  readonly emailLinkEmail = signal<string | null>(null);

  private authModule: FirebaseAuthModule | null = null;
  private authInstance: import('firebase/auth').Auth | null = null;
  private initPromise: Promise<void> | null = null;

  constructor() {
    if (this.browser) {
      void this.init().then(() => {
        if (this.emailLinkPending() && this.emailLinkEmail()) {
          void this.completeEmailLinkSignIn();
        }
      });
      const onFocus = () => void this.reloadUserSilently();
      const onVisibility = () => {
        if (!document.hidden) void this.reloadUserSilently();
      };
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisibility);
      });
    }
  }

  private init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const [appModule, authModule] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      const app = appModule.getApps().length ? appModule.getApp() : appModule.initializeApp(environment.firebase);
      const auth = authModule.getAuth(app);
      this.authModule = authModule;
      this.authInstance = auth;
      authModule.onAuthStateChanged(auth, (user) => {
        this.user.set(this.mapUser(user));
        this.ready.set(true);
        if (user && !user.emailVerified) {
          void this.reloadUserSilently(true);
        }
      });
      if (authModule.isSignInWithEmailLink(auth, window.location.href)) {
        this.emailLinkPending.set(true);
        try {
          const stored = window.localStorage.getItem(EMAIL_FOR_SIGNIN_KEY);
          if (stored) this.emailLinkEmail.set(stored);
        } catch {
          // localStorage may be unavailable in private mode.
        }
      }
    })();
    return this.initPromise;
  }

  private async ensureAuth(): Promise<{ authModule: FirebaseAuthModule; auth: import('firebase/auth').Auth }> {
    await this.init();
    if (!this.authModule || !this.authInstance) throw new Error('Auth not initialized');
    return { authModule: this.authModule, auth: this.authInstance };
  }

  private mapUser(user: import('firebase/auth').User | null): AuthUser | null {
    return user
      ? {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          emailVerified: user.emailVerified,
        }
      : null;
  }

  private actionCodeSettings(path: string, handleCodeInApp = false): import('firebase/auth').ActionCodeSettings {
    const lang = this.locale.startsWith('es') ? 'es' : 'en';
    return {
      url: `${window.location.origin}/${lang}${path}`,
      handleCodeInApp,
    };
  }

  clearAuthError(): void {
    this.authError.set(null);
  }

  clearEmailActionMessages(): void {
    this.authError.set(null);
    this.emailActionOk.set(null);
  }

  private friendlyAuthError(err: unknown): string {
    const code = (err as { code?: string } | null)?.code ?? '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return $localize`:@@auth.errorInvalidCredentials:Incorrect email or password.`;
      case 'auth/invalid-email':
        return $localize`:@@auth.emailError:Enter a valid email address.`;
      case 'auth/email-already-in-use':
        return $localize`:@@auth.errorEmailInUse:An account already exists for this email. Try signing in or reset your password.`;
      case 'auth/weak-password':
        return $localize`:@@auth.passwordError:Password must be at least 8 characters.`;
      case 'auth/too-many-requests':
        return $localize`:@@auth.errorTooMany:Too many attempts. Please wait a moment and try again.`;
      case 'auth/network-request-failed':
        return $localize`:@@auth.errorNetwork:Network error. Check your connection and try again.`;
      case 'auth/operation-not-allowed':
        return $localize`:@@auth.errorProviderDisabled:This sign-in method is not enabled yet. Please contact support.`;
      case 'auth/account-exists-with-different-credential':
        return $localize`:@@auth.errorDifferentMethod:An account already exists for this email with another sign-in method. Try that method instead.`;
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return $localize`:@@auth.errorPopupClosed:Sign-in was cancelled.`;
      case 'auth/invalid-action-code':
      case 'auth/expired-action-code':
        return $localize`:@@auth.errorEmailLinkInvalid:This sign-in link is invalid or has expired. Request a new one.`;
      case 'auth/unauthorized-continue-uri':
      case 'auth/invalid-continue-uri':
        return $localize`:@@auth.errorContinueUri:Sign-in link configuration is not authorized. Please contact support.`;
      case 'auth/quota-exceeded':
        return $localize`:@@auth.errorQuota:Too many requests. Please try again later.`;
      case 'auth/missing-email':
        return $localize`:@@auth.emailError:Enter a valid email address.`;
      default:
        return $localize`:@@auth.signInFailed:Sign-in failed. Please try again.`;
    }
  }

  async signInWithGoogle(): Promise<boolean> {
    if (!this.browser || this.signingIn()) return false;
    this.authError.set(null);
    this.signingIn.set(true);
    this.analytics.track('signin_started', { provider: 'google' });
    try {
      const { authModule, auth } = await this.ensureAuth();
      const provider = new authModule.GoogleAuthProvider();
      const credential = await authModule.signInWithPopup(auth, provider);
      this.user.set(this.mapUser(credential.user));
      this.ready.set(true);
      this.analytics.track('signin_completed', { provider: 'google' });
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.signingIn.set(false);
    }
  }

  async signInWithEmail(email: string, password: string): Promise<boolean> {
    if (!this.browser || this.signingIn()) return false;
    this.authError.set(null);
    this.signingIn.set(true);
    this.analytics.track('signin_started', { provider: 'email' });
    try {
      const { authModule, auth } = await this.ensureAuth();
      const credential = await authModule.signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      this.user.set(this.mapUser(credential.user));
      this.ready.set(true);
      this.analytics.track('signin_completed', { provider: 'email' });
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.signingIn.set(false);
    }
  }

  async registerWithEmail(displayName: string, email: string, password: string): Promise<boolean> {
    if (!this.browser || this.signingIn()) return false;
    this.authError.set(null);
    this.signingIn.set(true);
    this.analytics.track('signup_started', { provider: 'email' });
    try {
      const { authModule, auth } = await this.ensureAuth();
      const credential = await authModule.createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await authModule.updateProfile(credential.user, { displayName: displayName.trim() });
      // Refresh the token so the backend receives the display name claim.
      await credential.user.getIdToken(true);
      try {
        await authModule.sendEmailVerification(credential.user, this.actionCodeSettings('/dashboard'));
        this.analytics.track('verification_email_sent', { provider: 'email' });
      } catch {
        // Registration should succeed even if the verification email cannot be sent now.
      }
      await credential.user.reload();
      this.user.set(this.mapUser(credential.user));
      this.ready.set(true);
      this.analytics.track('signup_completed', { provider: 'email' });
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.signingIn.set(false);
    }
  }

  async sendPasswordReset(email: string): Promise<boolean> {
    if (!this.browser || this.signingIn()) return false;
    this.authError.set(null);
    this.signingIn.set(true);
    try {
      const { authModule, auth } = await this.ensureAuth();
      await authModule.sendPasswordResetEmail(auth, email.trim().toLowerCase(), this.actionCodeSettings('/login'));
      this.analytics.track('password_reset_requested', { provider: 'email' });
      return true;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? '';
      if (code === 'auth/user-not-found') return true;
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.signingIn.set(false);
    }
  }

  private async reloadUserSilently(force = false): Promise<void> {
    if (!this.browser) return;
    if (!force && Date.now() - this.lastVerificationCheck < 5000) return;
    const current = this.authInstance?.currentUser;
    if (!current || current.emailVerified) return;
    this.lastVerificationCheck = Date.now();
    try {
      await current.reload();
      const fresh = this.authInstance?.currentUser;
      if (fresh?.emailVerified) {
        try {
          await fresh.getIdToken(true);
        } catch {
          // Token refresh is best-effort; the next API request retries it.
        }
        this.user.set(this.mapUser(fresh));
        this.emailActionOk.set($localize`:@@auth.emailVerifiedNow:Your email is verified.`);
        this.analytics.track('email_verified');
      }
    } catch {
      // Silent refresh should never interrupt the user.
    }
  }

  async sendSignInLink(email: string): Promise<boolean> {
    if (!this.browser || this.signingIn()) return false;
    this.authError.set(null);
    this.signingIn.set(true);
    this.analytics.track('signin_started', { provider: 'email_link' });
    try {
      const { authModule, auth } = await this.ensureAuth();
      const normalized = email.trim().toLowerCase();
      await authModule.sendSignInLinkToEmail(auth, normalized, this.actionCodeSettings('/login', true));
      try {
        window.localStorage.setItem(EMAIL_FOR_SIGNIN_KEY, normalized);
      } catch {
        // localStorage may be unavailable in private mode; user can re-enter email on link page.
      }
      this.analytics.track('email_link_sent', { provider: 'email_link' });
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.signingIn.set(false);
    }
  }

  async completeEmailLinkSignIn(email?: string): Promise<boolean> {
    if (!this.browser || this.emailActionBusy()) return false;
    const targetEmail = (email || this.emailLinkEmail() || '').trim().toLowerCase();
    if (!targetEmail) {
      this.authError.set($localize`:@@auth.errorEmailLinkNeedsEmail:Enter the email address you used to request the sign-in link.`);
      return false;
    }
    this.emailActionBusy.set(true);
    this.authError.set(null);
    try {
      const { authModule, auth } = await this.ensureAuth();
      if (!authModule.isSignInWithEmailLink(auth, window.location.href)) {
        this.authError.set($localize`:@@auth.errorEmailLinkInvalid:This sign-in link is invalid or has expired. Request a new one.`);
        return false;
      }
      const credential = await authModule.signInWithEmailLink(auth, targetEmail, window.location.href);
      try {
        window.localStorage.removeItem(EMAIL_FOR_SIGNIN_KEY);
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignore storage/history failures.
      }
      this.emailLinkPending.set(false);
      this.emailLinkEmail.set(null);
      this.user.set(this.mapUser(credential.user));
      this.ready.set(true);
      this.analytics.track('email_link_completed', { provider: 'email_link' });
      this.analytics.track('signin_completed', { provider: 'email_link' });
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.emailActionBusy.set(false);
    }
  }

  cancelEmailLinkSignIn(): void {
    this.emailLinkPending.set(false);
    this.emailLinkEmail.set(null);
    this.authError.set(null);
    if (!this.browser) return;
    try {
      window.localStorage.removeItem(EMAIL_FOR_SIGNIN_KEY);
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignore storage/history failures.
    }
  }

  async resendVerificationEmail(): Promise<boolean> {
    if (!this.browser || this.emailActionBusy()) return false;
    this.emailActionBusy.set(true);
    this.authError.set(null);
    this.emailActionOk.set(null);
    try {
      const { authModule, auth } = await this.ensureAuth();
      const current = auth.currentUser;
      if (!current) return false;
      await authModule.sendEmailVerification(current, this.actionCodeSettings('/dashboard'));
      this.emailActionOk.set($localize`:@@auth.verificationSent:Verification email sent. Check your inbox.`);
      return true;
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
      return false;
    } finally {
      this.emailActionBusy.set(false);
    }
  }

  async reloadUser(): Promise<void> {
    if (!this.browser || this.emailActionBusy()) return;
    this.lastVerificationCheck = Date.now();
    this.emailActionBusy.set(true);
    this.authError.set(null);
    this.emailActionOk.set(null);
    try {
      const { auth } = await this.ensureAuth();
      const current = auth.currentUser;
      if (!current) return;
      await current.reload();
      const fresh = auth.currentUser;
      if (fresh?.emailVerified) {
        try {
          await fresh.getIdToken(true);
        } catch {
          // Token refresh is best-effort; the next API request retries it.
        }
      }
      this.user.set(this.mapUser(fresh));
      if (fresh?.emailVerified) {
        this.emailActionOk.set($localize`:@@auth.emailVerifiedNow:Your email is verified.`);
        this.analytics.track('email_verified');
      } else {
        this.emailActionOk.set($localize`:@@auth.emailNotVerifiedYet:Email not verified yet. Check your inbox and try again.`);
      }
    } catch (err) {
      this.authError.set(this.friendlyAuthError(err));
    } finally {
      this.emailActionBusy.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (!this.browser) return;
    this.authError.set(null);
    this.emailActionOk.set(null);
    const { authModule, auth } = await this.ensureAuth();
    await authModule.signOut(auth);
  }

  async getIdToken(): Promise<string | null> {
    if (!this.browser) return null;
    const { auth } = await this.ensureAuth();
    const current = auth.currentUser;
    if (!current) return null;
    return current.getIdToken();
  }
}
