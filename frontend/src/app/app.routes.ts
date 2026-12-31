import { Routes } from '@angular/router';
import { AdCategory } from './core/services/api.types';

const loadListings = () =>
  import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent);

const CATEGORY_BY_SLUG: Record<string, AdCategory> = {
  women: 'female',
  men: 'male',
  trans: 'trans',
};

const categoryRoutes: Routes = Object.entries(CATEGORY_BY_SLUG).flatMap(([slug, category]) => [
  {
    path: slug,
    data: { category },
    loadComponent: loadListings,
  },
  {
    path: `${slug}/:country`,
    data: { category },
    loadComponent: loadListings,
  },
  {
    path: `${slug}/:country/:city`,
    data: { category },
    loadComponent: loadListings,
  },
]);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'women',
  },
  ...categoryRoutes,
  {
    path: 'ads/:id',
    loadComponent: () => import('./public/ad-detail/ad-detail-page.component').then((m) => m.AdDetailPageComponent),
    title: $localize`:@@route.adDetail:Luz Roja — Ad`,
  },
  {
    path: 'legal/terms',
    data: { page: 'terms' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalTerms:Luz Roja — Terms of Service`,
  },
  {
    path: 'legal/privacy',
    data: { page: 'privacy' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalPrivacy:Luz Roja — Privacy Policy`,
  },
  {
    path: 'legal/dmca',
    data: { page: 'dmca' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalDmca:Luz Roja — Copyright Policy`,
  },
  {
    path: 'contact',
    loadComponent: () => import('./public/contact/contact-page.component').then((m) => m.ContactPageComponent),
    title: $localize`:@@route.contact:Luz Roja — Contact`,
  },
  {
    path: 'why-premium',
    loadComponent: () => import('./public/why-premium/why-premium-page.component').then((m) => m.WhyPremiumPageComponent),
    title: $localize`:@@route.whyPremium:Luz Roja — Why Premium?`,
  },
  {
    path: 'faq',
    loadComponent: () => import('./public/faq/faq-page.component').then((m) => m.FaqPageComponent),
    title: $localize`:@@route.faq:Luz Roja — FAQ`,
  },
  {
    path: 'how-it-works',
    loadComponent: () => import('./public/how-it-works/how-it-works-page.component').then((m) => m.HowItWorksPageComponent),
    title: $localize`:@@route.howItWorks:Luz Roja — How it works for models`,
  },
  {
    path: 'login',
    loadComponent: () => import('./public/login/login-page.component').then((m) => m.LoginPageComponent),
    title: $localize`:@@route.login:Luz Roja — Sign in`,
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent),
    title: $localize`:@@route.dashboard:Luz Roja — My Profile`,
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-page.component').then((m) => m.AdminPageComponent),
    title: $localize`:@@route.admin:Luz Roja — Admin`,
  },
  { path: '**', redirectTo: 'women' },
];
