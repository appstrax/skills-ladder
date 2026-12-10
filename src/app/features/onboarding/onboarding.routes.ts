import { Routes } from '@angular/router';

import { OnboardingDarkTheme } from './components/dark-theme/dark-theme';

export const onboardingRoutes: Routes = [
  {
    path: '',
    component: OnboardingDarkTheme,
    children: [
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
        path: 'test',
        title: 'Personality test · Skill Ladder',
        loadComponent: () =>
          import('./pages/personality-test/personality-test').then((m) => m.PersonalityTest),
      },
      {
        path: 'result',
        title: 'Your result · Skill Ladder',
        loadComponent: () =>
          import('./pages/personality-summary/personality-summary').then(
            (m) => m.PersonalitySummary
          ),
      },
      {
        path: 'character',
        title: 'Choose your character · Skill Ladder',
        loadComponent: () =>
          import('./pages/choose-character/choose-character').then((m) => m.ChooseCharacter),
      },
      {
        path: 'ready',
        title: 'Ready to climb · Skill Ladder',
        loadComponent: () => import('./pages/ready/ready').then((m) => m.Ready),
      },
    ],
  },
];
