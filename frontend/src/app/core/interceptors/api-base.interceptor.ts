import { HttpInterceptorFn } from '@angular/common/http';
import { LOCALE_ID, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';

/**
 * On the server, relative API URLs (e.g. /api/ads) need an absolute internal URL.
 * In Docker this is http://backend:8000; locally it defaults to http://localhost:8000.
 */
export const apiBaseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (isPlatformServer(inject(PLATFORM_ID))) {
    const locale = inject(LOCALE_ID);
    const headers = req.headers.has('Accept-Language') ? req.headers : req.headers.set('Accept-Language', locale);
    if (req.url.startsWith('/')) {
      const env = typeof process !== 'undefined' ? process.env : undefined;
      const internal = env?.['INTERNAL_API_URL'] || 'http://localhost:8000';
      return next(req.clone({ url: `${internal.replace(/\/$/, '')}${req.url}`, headers }));
    }
    return next(req.clone({ headers }));
  }
  return next(req);
};
