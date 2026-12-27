import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Ad, Comment, CommentStatus, PremiumGrant } from './api.types';

export interface PremiumGrantPayload {
  tier: 'silver' | 'gold' | 'platinum';
  duration_days: 7 | 15 | 30;
  proof_reference?: string | null;
  notes?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  listAds(): Observable<Ad[]> {
    return this.http.get<Ad[]>(`${environment.apiUrl}/admin/ads`);
  }

  listGrants(): Observable<PremiumGrant[]> {
    return this.http.get<PremiumGrant[]>(`${environment.apiUrl}/admin/premium-grants`);
  }

  createGrant(adId: string, payload: PremiumGrantPayload): Observable<PremiumGrant> {
    return this.http.post<PremiumGrant>(`${environment.apiUrl}/admin/ads/${adId}/premium-grants`, payload);
  }

  listComments(status: CommentStatus | 'all' = 'pending'): Observable<Comment[]> {
    const params = new HttpParams().set('status', status);
    return this.http.get<Comment[]>(`${environment.apiUrl}/admin/comments`, { params });
  }

  moderateComment(commentId: string, status: Exclude<CommentStatus, 'pending'>): Observable<Comment> {
    return this.http.patch<Comment>(`${environment.apiUrl}/admin/comments/${commentId}`, { status });
  }
}
