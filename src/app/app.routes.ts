import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './guards/role.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'SkiMap România – pârtiile din România, live', loadComponent: () => import('./pages/acasa/acasa').then((m) => m.AcasaPage) },
  { path: 'harta', title: 'Hartă – SkiMap România', loadComponent: () => import('./pages/harta/harta').then((m) => m.HartaPage) },
  {
    path: 'recomandari',
    title: 'Unde schiez azi? – SkiMap România',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/recomandari/recomandari').then((m) => m.RecomandariPage),
  },
  {
    path: 'operator',
    title: 'Operator – SkiMap România',
    canActivate: [roleGuard],
    data: { roles: ['operator', 'admin'] },
    loadComponent: () => import('./pages/operator/operator').then((m) => m.OperatorPage),
  },
  {
    path: 'admin',
    title: 'Admin – SkiMap România',
    canActivate: [roleGuard],
    data: { roles: ['admin'] },
    loadComponent: () => import('./pages/admin/admin').then((m) => m.AdminPage),
  },
  { path: 'login', title: 'Autentificare – SkiMap România', loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage) },
  { path: '**', redirectTo: '' },
];
