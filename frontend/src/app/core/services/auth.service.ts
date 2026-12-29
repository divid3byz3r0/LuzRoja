import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';
import { AnalyticsService } from './analytics.service';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

type FirebaseAuthModule = typeof import('firebase/auth');

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly analytics = inject(AnalyticsService);
  private readonly browser = isPlatformBrowser(this.platformId);

  readonly user = signal<AuthUser | null>(null);
  readonly ready = signal(!this.browser);
  readonly signingIn = signal(false);
  readonly authError = signal<string | null>(null);

  private authModule: FirebaseAuthModule | null = null;
  private authInstance: import('firebase/auth').Auth | null = null;
  private initPromise: Promise<void> | null = null;

  constructor() {
    if (this.browser) {
      void this.init();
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
      });
    })();
    return this.initPromise;
  }

  private mapUser(user: import('firebase/auth').User | null): AuthUser | null {
    return user
      ? { uid: user.uid, email: user.email, displayName: user.displayName, photoURL: user.photoURL }
      : null;
  }

  async signInWithGoogle(): Promise<void> {
    if (!this.browser || this.signingIn()) return;
    this.authError.set(null);
    this.signingIn.set(true);
    this.analytics.track('signin_started', { provider: 'google' });
    try {
      await this.init();
      if (!this.authModule || !this.authInstance) throw new Error('Auth not initialized');
      const provider = new this.authModule.GoogleAuthProvider();
      const credential = await this.authModule.signInWithPopup(this.authInstance, provider);
      this.user.set(this.mapUser(credential.user));
      this.ready.set(true);
      this.analytics.track('signin_completed', { provider: 'google' });
    } catch (err) {
      this.authError.set(err instanceof Error ? err.message : $localize`:@@auth.signInFailed:Sign-in failed`);
    } finally {
      this.signingIn.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (!this.browser) return;
    await this.init();
    if (this.authModule && this.authInstance) {
      await this.authModule.signOut(this.authInstance);
    }
  }

  async getIdToken(): Promise<string | null> {
    if (!this.browser) return null;
    await this.init();
    const current = this.authInstance?.currentUser;
    if (!current) return null;
    return current.getIdToken();
  }
}
