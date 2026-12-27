import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocationCountry } from './api.types';

@Injectable({ providedIn: 'root' })
export class LocationsService {
  private readonly http = inject(HttpClient);
  private cache$: Observable<LocationCountry[]> | null = null;

  getLocations(): Observable<LocationCountry[]> {
    if (!this.cache$) {
      this.cache$ = this.http.get<LocationCountry[]>(`${environment.apiUrl}/locations/`).pipe(shareReplay(1));
    }
    return this.cache$;
  }
}
