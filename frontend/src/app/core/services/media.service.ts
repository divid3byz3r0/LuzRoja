import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MediaItem } from './api.types';

@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/media`;

  listForAd(adId: string): Observable<MediaItem[]> {
    const params = new HttpParams().set('ad_id', adId);
    return this.http.get<MediaItem[]>(`${this.baseUrl}/`, { params });
  }
}
