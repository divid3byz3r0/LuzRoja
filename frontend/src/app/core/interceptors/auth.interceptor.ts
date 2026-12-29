import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { AttributionService } from '../services/attribution.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }
  const auth = inject(AuthService);
  const attribution = inject(AttributionService);
  return from(auth.getIdToken()).pipe(
    switchMap((token) => {
      if (!token) return next(req);
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      const acquisition = attribution.headerValue();
      if (acquisition) headers['X-Acquisition'] = acquisition;
      return next(req.clone({ setHeaders: headers }));
    })
  );
};
