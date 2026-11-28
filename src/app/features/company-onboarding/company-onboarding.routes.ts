import { Routes } from '@angular/router';

export const companyOnboardingRoutes: Routes = [
  {
    path: '',
    title: 'Company onboarding · Skill Ladder',
    loadComponent: () =>
      import('./pages/onboarding-overview/onboarding-overview').then((m) => m.OnboardingOverview),
  },
  {
    path: ':id',
    title: 'Onboarding course · Skill Ladder',
    loadComponent: () =>
      import('./pages/company-course/company-course').then((m) => m.CompanyCoursePage),
  },
];
