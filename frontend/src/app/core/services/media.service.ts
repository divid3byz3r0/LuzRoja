import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MediaItem } from './api.types';

export interface MediaSignPayload {
  type: 'photo' | 'video';
  filename: string;
  content_type: string;
  size_bytes: number;
  duration_seconds?: number | null;
}

export interface MediaSignResponse {
  upload_url: string;
  method: string;
  headers: Record<string, string>;
  public_url: string;
  expires_in: number;
}

export interface MediaCreatePayload {
  type: 'photo' | 'video';
  url: string;
  thumbnail_url?: string | null;
  position?: number;
  perceptual_hash?: string | null;
}

@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/media`;

  listForAd(adId: string): Observable<MediaItem[]> {
    const params = new HttpParams().set('ad_id', adId);
    return this.http.get<MediaItem[]>(`${this.baseUrl}/`, { params });
  }

  listMine(): Observable<MediaItem[]> {
    return this.http.get<MediaItem[]>(`${this.baseUrl}/mine`);
  }

  sign(payload: MediaSignPayload): Observable<MediaSignResponse> {
    return this.http.post<MediaSignResponse>(`${this.baseUrl}/sign`, payload);
  }

  uploadToSignedUrl(sign: MediaSignResponse, file: File): Observable<string> {
    const headers = new HttpHeaders(sign.headers ?? {});
    return this.http.put(sign.upload_url, file, {
      headers,
      observe: 'body',
      responseType: 'text',
    });
  }

  create(payload: MediaCreatePayload): Observable<MediaItem> {
    return this.http.post<MediaItem>(`${this.baseUrl}/`, payload);
  }

  delete(mediaId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${mediaId}`);
  }
}
