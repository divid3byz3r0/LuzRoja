import { Routes } from '@angular/router';
import { AdCategory } from './core/services/api.types';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'women',
  },
  {
    path: 'women',
    data: { category: 'female' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: 'Luz Roja — Women',
  },
  {
    path: 'men',
    data: { category: 'male' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: 'Luz Roja — Men',
  },
  {
    path: 'trans',
    data: { category: 'trans' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: 'Luz Roja — Trans',
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent),
    title: 'Luz Roja — Dashboard',
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-page.component').then((m) => m.AdminPageComponent),
    title: 'Luz Roja — Admin',
  },
  { path: '**', redirectTo: 'women' },
];
