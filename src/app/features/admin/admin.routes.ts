import { Routes } from '@angular/router';

import { AdminShell } from './pages/admin-shell/admin-shell';

export const adminRoutes: Routes = [
  {
    path: '',
    component: AdminShell,
    children: [
      {
        // The section tabs show what's waiting, so the admin area opens on the first queue.
        path: '',
        pathMatch: 'full',
        redirectTo: 'requests',
      },
      {
        path: 'paths',
        title: 'Paths and courses · Admin · Skill Ladder',
        loadComponent: () => import('./pages/admin-paths/admin-paths').then((m) => m.AdminPaths),
      },
      {
        path: 'onboarding',
        title: 'Onboarding courses · Admin · Skill Ladder',
        loadComponent: () =>
          import('./pages/admin-onboarding/admin-onboarding').then((m) => m.AdminOnboarding),
      },
      {
        path: 'requests',
        title: 'Course requests · Admin · Skill Ladder',
        loadComponent: () =>
          import('./pages/admin-requests/admin-requests').then((m) => m.AdminRequests),
      },
      {
        path: 'completions',
        title: 'Completions · Admin · Skill Ladder',
        loadComponent: () =>
          import('./pages/admin-completions/admin-completions').then((m) => m.AdminCompletions),
      },
      {
        path: 'stages',
        title: 'Career stages · Admin · Skill Ladder',
        loadComponent: () => import('./pages/admin-stages/admin-stages').then((m) => m.AdminStages),
      },
      {
        path: 'learners',
        title: 'Learners · Admin · Skill Ladder',
        loadComponent: () =>
          import('./pages/admin-learners/admin-learners').then((m) => m.AdminLearners),
      },
      {
        path: 'learners/:id',
        title: 'Learner · Admin · Skill Ladder',
        loadComponent: () =>
          import('./pages/learner-profile/learner-profile').then((m) => m.LearnerProfile),
      },
    ],
  },
];
