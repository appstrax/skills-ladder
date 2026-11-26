import { Routes } from '@angular/router';

export const onboardingRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'welcome' },
  {
    path: 'welcome',
    title: 'Welcome · Skill Ladder',
    loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome),
  },
  {
    path: 'path',
    title: 'Choose your path · Skill Ladder',
    loadComponent: () => import('./pages/choose-path/choose-path').then((m) => m.ChoosePath),
  },
  {
    path: 'ready',
    title: 'Ready to climb · Skill Ladder',
    loadComponent: () => import('./pages/ready/ready').then((m) => m.Ready),
  },
];
