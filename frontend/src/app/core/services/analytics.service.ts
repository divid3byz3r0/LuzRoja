import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';

declare global {
  interface Window {
    umami?: {
      track: (event?: string | Record<string, unknown>, data?: Record<string, unknown>) => void;
    };
  }
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly enabled =
    isPlatformBrowser(this.platformId) &&
    environment.production &&
    Boolean(environment.umami.websiteId);
  private ready = false;
  private queue: Array<{ name: string; data?: Record<string, unknown> }> = [];

  constructor() {
    if (!this.enabled || typeof document === 'undefined') return;
    const script = document.createElement('script');
    script.defer = true;
    script.src = environment.umami.scriptUrl || 'https://cloud.umami.is/script.js';
    script.dataset['websiteId'] = environment.umami.websiteId;
    if (environment.umami.domains) {
      script.dataset['domains'] = environment.umami.domains;
    }
    script.addEventListener('load', () => {
      this.ready = true;
      this.flush();
    });
    document.head.appendChild(script);
  }

  track(name: string, data?: Record<string, unknown>): void {
    if (!this.enabled) return;
    if (this.ready && window.umami?.track) {
      this.send(name, data);
      return;
    }
    this.queue.push({ name, data });
    if (this.queue.length > 50) this.queue.shift();
  }

  private flush(): void {
    while (this.queue.length) {
      const item = this.queue.shift();
      if (!item) break;
      this.send(item.name, item.data);
    }
  }

  private send(name: string, data?: Record<string, unknown>): void {
    try {
      if (data) window.umami?.track(name, data);
      else window.umami?.track(name);
    } catch {
      // Analytics must never break the app.
    }
  }
}
