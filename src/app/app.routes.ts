import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    // Outside the shell on purpose: a work order prints as a bare A4 page.
    path: 'jobs/:id/print',
    canActivate: [authGuard],
    loadComponent: () => import('./features/jobs/job-print').then((m) => m.JobPrint),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'jobs',
        loadComponent: () => import('./features/jobs/job-list').then((m) => m.JobList),
      },
      {
        path: 'jobs/new',
        loadComponent: () => import('./features/jobs/job-form').then((m) => m.JobForm),
      },
      {
        path: 'jobs/:id/edit',
        loadComponent: () => import('./features/jobs/job-form').then((m) => m.JobForm),
      },
      {
        path: 'jobs/:id',
        loadComponent: () => import('./features/jobs/job-detail').then((m) => m.JobDetail),
      },
      {
        path: 'schedule',
        loadComponent: () =>
          import('./features/schedule/schedule-page').then((m) => m.SchedulePage),
      },
      {
        path: 'clients',
        loadComponent: () => import('./features/clients/client-list').then((m) => m.ClientList),
      },
      {
        path: 'clients/new',
        loadComponent: () => import('./features/clients/client-form').then((m) => m.ClientForm),
      },
      {
        path: 'clients/:id/edit',
        loadComponent: () => import('./features/clients/client-form').then((m) => m.ClientForm),
      },
      {
        path: 'clients/:id',
        loadComponent: () => import('./features/clients/client-detail').then((m) => m.ClientDetail),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
