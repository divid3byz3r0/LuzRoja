import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { VerificationRequest } from './api.types';

export interface VerificationUploadSign {
  upload_url: string;
  method: string;
  headers: Record<string, string>;
  storage_key: string;
  expires_in: number;
}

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

  updateRequest(
    requestId: string,
    payload: { id_document_ref?: string; selfie_ref?: string }
  ): Observable<VerificationRequest> {
    return this.http.patch<VerificationRequest>(`${this.baseUrl}/requests/${requestId}`, payload);
  }

  uploadSign(kind: 'id_document' | 'selfie', filename: string, contentType: string): Observable<VerificationUploadSign> {
    return this.http.post<VerificationUploadSign>(`${this.baseUrl}/upload-sign`, {
      kind,
      filename,
      content_type: contentType,
    });
  }

  uploadToSignedUrl(sign: VerificationUploadSign, file: File): Observable<string> {
    const headers = new HttpHeaders(sign.headers ?? {});
    return this.http.put(sign.upload_url, file, {
      headers,
      observe: 'body',
      responseType: 'text',
    });
  }
}
