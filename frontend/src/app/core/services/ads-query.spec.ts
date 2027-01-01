import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdsService } from './ads.service';
import { environment } from '../../../environments/environment';

describe('AdsService', () => {
  let service: AdsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('passes category, location and service filters to ranked ads endpoint', () => {
    service
      .getRankedAds({
        category: 'female',
        country: 'MX',
        city: 'mexico-city',
        service: 'massage',
        q: 'masaje',
        height_min: 160,
        height_max: 180,
        page: 2,
        pageSize: 10,
      })
      .subscribe();
    const req = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/ads/`
    );
    expect(req.request.params.get('category')).toBe('female');
    expect(req.request.params.get('country')).toBe('MX');
    expect(req.request.params.get('city')).toBe('mexico-city');
    expect(req.request.params.get('service')).toBe('massage');
    expect(req.request.params.get('q')).toBe('masaje');
    expect(req.request.params.get('height_min')).toBe('160');
    expect(req.request.params.get('height_max')).toBe('180');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('10');
    req.flush({ items: [], total: 0, page: 2, pageSize: 10 });
  });

  it('tracks an ad view and deletes ads', () => {
    service.trackView('ad-1').subscribe();
    const viewReq = httpMock.expectOne(`${environment.apiUrl}/ads/ad-1/view`);
    expect(viewReq.request.method).toBe('POST');
    viewReq.flush({ view_count: 4 });

    service.deleteAd('ad-1').subscribe();
    const deleteReq = httpMock.expectOne(`${environment.apiUrl}/ads/ad-1`);
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush(null);
  });
});
