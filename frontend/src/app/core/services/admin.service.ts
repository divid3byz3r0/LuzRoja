import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Ad,
  AdCategory,
  AdminAd,
  AdStatus,
  AdminModel,
  AdminVerificationRequest,
  Comment,
  CommentStatus,
  PremiumGrant,
} from './api.types';

export interface AdminAdFilters {
  status?: AdStatus;
  country?: string;
  city?: string;
  model_name?: string;
  model_email?: string;
  model_phone?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminAdsPage {
  items: AdminAd[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PremiumGrantPayload {
  tier: 'silver' | 'gold' | 'platinum';
  duration_days: 7 | 15 | 30;
  proof_reference?: string | null;
  notes?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  listAds(filters?: AdminAdFilters | AdStatus): Observable<AdminAdsPage> {
    let params = new HttpParams();
    if (typeof filters === 'string') {
      params = params.set('status', filters);
    } else if (filters) {
      if (filters.status) params = params.set('status', filters.status);
      if (filters.country) params = params.set('country', filters.country);
      if (filters.city) params = params.set('city', filters.city);
      if (filters.model_name) params = params.set('model_name', filters.model_name);
      if (filters.model_email) params = params.set('model_email', filters.model_email);
      if (filters.model_phone) params = params.set('model_phone', filters.model_phone);
      if (filters.page) params = params.set('page', filters.page);
      if (filters.pageSize) params = params.set('pageSize', filters.pageSize);
    }
    return this.http.get<AdminAdsPage>(`${environment.apiUrl}/admin/ads`, { params });
  }

  moderateAd(adId: string, status: AdStatus, note?: string): Observable<Ad> {
    return this.http.patch<Ad>(`${environment.apiUrl}/admin/ads/${adId}`, { status, note: note || null });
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

  listModels(): Observable<AdminModel[]> {
    return this.http.get<AdminModel[]>(`${environment.apiUrl}/admin/models`);
  }

  updateModelCategory(modelId: string, category: AdCategory): Observable<AdminModel> {
    return this.http.patch<AdminModel>(`${environment.apiUrl}/admin/models/${modelId}`, { category });
  }

  listVerificationRequests(status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending'): Observable<AdminVerificationRequest[]> {
    const params = new HttpParams().set('status', status);
    return this.http.get<AdminVerificationRequest[]>(`${environment.apiUrl}/admin/verification-requests`, { params });
  }

  decideVerification(requestId: string, action: 'approve' | 'reject', decisionNote?: string): Observable<AdminVerificationRequest> {
    return this.http.patch<AdminVerificationRequest>(`${environment.apiUrl}/admin/verification-requests/${requestId}`, {
      action,
      decision_note: decisionNote || null,
    });
  }

  getVerificationDocumentUrl(requestId: string, kind: 'id_document' | 'selfie'): Observable<{ url: string; expires_in: number }> {
    return this.http.get<{ url: string; expires_in: number }>(
      `${environment.apiUrl}/admin/verification-requests/${requestId}/documents/${kind}`
    );
  }
}
