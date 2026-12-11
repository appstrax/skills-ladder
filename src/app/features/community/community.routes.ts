import { Routes } from '@angular/router';

export const communityRoutes: Routes = [
  {
    path: 'write',
    title: 'Write a blog · Skill Ladder',
    loadComponent: () => import('./pages/blog-editor/blog-editor').then((m) => m.BlogEditor),
  },
  {
    path: 'write/:id',
    title: 'Edit your blog · Skill Ladder',
    loadComponent: () => import('./pages/blog-editor/blog-editor').then((m) => m.BlogEditor),
  },
  {
    path: '',
    loadComponent: () => import('./pages/community/community').then((m) => m.Community),
  },
];
