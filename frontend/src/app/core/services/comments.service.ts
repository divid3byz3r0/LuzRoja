import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Comment } from './api.types';

@Injectable({ providedIn: 'root' })
export class CommentsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/comments`;

  getForAd(adId: string): Observable<Comment[]> {
    return this.http.get<Comment[]>(`${this.baseUrl}/ads/${adId}`);
  }

  createGuest(adId: string, payload: { author_name: string; body: string }): Observable<Comment> {
    return this.http.post<Comment>(`${this.baseUrl}/ads/${adId}`, payload);
  }

  reply(adId: string, body: string): Observable<Comment> {
    return this.http.post<Comment>(`${this.baseUrl}/ads/${adId}/reply`, { body });
  }
}
