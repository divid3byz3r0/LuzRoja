import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Report, ReportTarget } from './api.types';

export interface ReportCreatePayload {
  target_type: ReportTarget;
  target_id: string;
  reason: string;
  details?: string | null;
  reporter_name?: string | null;
  reporter_email?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);

  create(payload: ReportCreatePayload): Observable<Report> {
    return this.http.post<Report>(`${environment.apiUrl}/reports/`, payload);
  }
}
