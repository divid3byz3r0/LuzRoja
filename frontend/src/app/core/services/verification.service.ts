import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { VerificationRequest } from './api.types';

@Injectable({ providedIn: 'root' })
export class VerificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/verification`;

  listRequests(): Observable<VerificationRequest[]> {
    return this.http.get<VerificationRequest[]>(`${this.baseUrl}/requests`);
  }

  createRequest(attestationAccepted: boolean): Observable<VerificationRequest> {
    return this.http.post<VerificationRequest>(`${this.baseUrl}/requests`, {
      attestation_accepted: attestationAccepted,
      consent_version: 'v1',
    });
  }
}
