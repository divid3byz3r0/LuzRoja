import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Ad, RankedAdsResponse } from './api.types';

@Injectable({ providedIn: 'root' })
export class AdsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/ads`;

  getRankedAds(params?: { page?: number; pageSize?: number; status?: string; tier?: string }): Observable<RankedAdsResponse> {
    let httpParams = new HttpParams();
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.pageSize) httpParams = httpParams.set('pageSize', params.pageSize);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.tier) httpParams = httpParams.set('tier', params.tier);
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
}
