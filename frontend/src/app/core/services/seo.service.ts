import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export interface SeoPage {
  title?: string;
  description?: string;
  robots?: string;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  setPage(page: SeoPage): void {
    if (page.title) {
      this.title.setTitle(page.title);
      this.meta.updateTag({ property: 'og:title', content: page.title });
    }
    if (page.description) {
      this.meta.updateTag({ name: 'description', content: page.description });
      this.meta.updateTag({ property: 'og:description', content: page.description });
    }
    this.meta.updateTag({ name: 'robots', content: page.robots ?? 'index,follow' });
    this.meta.updateTag({ property: 'og:site_name', content: 'Luz Roja' });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary' });
  }
}
