import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Ad, AdCategory, AdContact, RankedAdsResponse } from './api.types';

export interface RankedAdsQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  tier?: string;
  category?: AdCategory;
  country?: string;
  city?: string;
  service?: string;
  q?: string;
  height_min?: number;
  height_max?: number;
}

@Injectable({ providedIn: 'root' })
export class AdsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/ads`;

  getRankedAds(params?: RankedAdsQuery): Observable<RankedAdsResponse> {
    let httpParams = new HttpParams();
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.tier) httpParams = httpParams.set('tier', params.tier);
    if (params?.category) httpParams = httpParams.set('category', params.category);
    if (params?.country) httpParams = httpParams.set('country', params.country);
    if (params?.city) httpParams = httpParams.set('city', params.city);
    if (params?.service) httpParams = httpParams.set('service', params.service);
    if (params?.q) httpParams = httpParams.set('q', params.q);
    if (params?.height_min !== undefined) httpParams = httpParams.set('height_min', params.height_min);
    if (params?.height_max !== undefined) httpParams = httpParams.set('height_max', params.height_max);
    return this.http.get<RankedAdsResponse>(`${this.baseUrl}/`, { params: httpParams });
  }

  getMyAds(): Observable<Ad[]> {
    return this.http.get<Ad[]>(`${this.baseUrl}/mine`);
  }

  getAd(id: string): Observable<Ad> {
    return this.http.get<Ad>(`${this.baseUrl}/${id}`);
  }

  createAd(payload: Partial<Ad>): Observable<Ad> {
    return this.http.post<Ad>(`${this.baseUrl}/`, payload);
  }

  updateAd(id: string, payload: Partial<Ad>): Observable<Ad> {
    return this.http.patch<Ad>(`${this.baseUrl}/${id}`, payload);
  }

  getContact(id: string): Observable<AdContact> {
    return this.http.get<AdContact>(`${this.baseUrl}/${id}/contact`);
  }

  trackView(id: string): Observable<{ view_count: number }> {
    return this.http.post<{ view_count: number }>(`${this.baseUrl}/${id}/view`, {});
  }

  deleteAd(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
