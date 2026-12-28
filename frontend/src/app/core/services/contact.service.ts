import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ContactCategory, ContactMessage } from './api.types';

export interface ContactMessagePayload {
  category: ContactCategory;
  name: string;
  email: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly http = inject(HttpClient);

  send(payload: ContactMessagePayload): Observable<ContactMessage> {
    return this.http.post<ContactMessage>(`${environment.apiUrl}/contact/`, payload);
  }
}
