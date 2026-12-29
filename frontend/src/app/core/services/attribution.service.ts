import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

const STORAGE_KEY = 'luzroja_acquisition_v1';
const TRACKED_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'ref',
] as const;

@Injectable({ providedIn: 'root' })
export class AttributionService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);

  /** Capture first-touch UTM/referral info from the current URL, preserving the first touch. */
  capture(): void {
    if (!this.browser) return;
    const existing = this.read();
    if (existing && (existing['utm_source'] || existing['ref'] || existing['referrer'])) return;

    const params = new URLSearchParams(window.location.search);
    const payload: Record<string, string> = {};
    for (const key of TRACKED_PARAMS) {
      const value = this.clean(params.get(key), 200);
      if (value) payload[key] = value;
    }

    if (document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin !== window.location.origin) {
          payload['referrer'] = document.referrer.slice(0, 500);
        }
      } catch {
        // Ignore malformed referrer values.
      }
    }

    if (Object.keys(payload).length === 0) return;
    payload['landing_path'] = window.location.pathname.slice(0, 300);
    payload['captured_at'] = new Date().toISOString();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Private mode/storage failures are non-fatal.
    }
  }

  /** URL-encoded JSON for the X-Acquisition request header. */
  headerValue(): string | null {
    if (!this.browser) return null;
    const data = this.read();
    if (!data || Object.keys(data).length === 0) return null;
    try {
      return encodeURIComponent(JSON.stringify(data));
    } catch {
      return null;
    }
  }

  private read(): Record<string, string> | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : null;
    } catch {
      return null;
    }
  }

  private clean(value: string | null, maxLength: number): string {
    if (!value) return '';
    return value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, maxLength);
  }
}
