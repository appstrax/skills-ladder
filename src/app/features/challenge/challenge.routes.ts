import { Routes } from '@angular/router';

export const challengeRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'weekly' },
  // The challenge used to be daily; keep old links working.
  { path: 'daily', pathMatch: 'full', redirectTo: 'weekly' },
  {
    path: 'weekly',
    title: 'Weekly challenge · Skill Ladder',
    loadComponent: () =>
      import('./pages/challenge-player/challenge-player').then((m) => m.ChallengePlayer),
  },
];
