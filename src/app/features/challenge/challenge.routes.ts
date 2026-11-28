import { Routes } from '@angular/router';

export const challengeRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'daily' },
  {
    path: 'daily',
    title: 'Daily challenge · Skill Ladder',
    loadComponent: () =>
      import('./pages/challenge-player/challenge-player').then((m) => m.ChallengePlayer),
  },
];
