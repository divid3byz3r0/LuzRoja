import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdCategory, CurrentUser } from './api.types';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);

  getMe(): Observable<CurrentUser> {
    return this.http.get<CurrentUser>(`${environment.apiUrl}/auth/me`);
  }

  updateMe(payload: {
    display_name?: string;
    category?: AdCategory;
    physical?: Record<string, unknown>;
    contact_email?: string | null;
    phone_number?: string | null;
  }): Observable<CurrentUser> {
    return this.http.patch<CurrentUser>(`${environment.apiUrl}/auth/me`, payload);
  }
}
