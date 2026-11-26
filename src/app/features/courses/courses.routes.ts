import { Routes } from '@angular/router';

export const coursesRoutes: Routes = [
  {
    path: '',
    title: 'Courses · Skill Ladder',
    loadComponent: () => import('./pages/courses/courses').then((m) => m.Courses),
  },
  {
    path: ':id',
    title: 'Course · Skill Ladder',
    loadComponent: () =>
      import('./pages/course-details/course-details').then((m) => m.CourseDetails),
  },
];
