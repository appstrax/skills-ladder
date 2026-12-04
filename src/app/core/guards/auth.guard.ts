import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { AuthStore } from '../state/auth.store';

/** Sends visitors without a signed-in account to the sign in page. */
export const authGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (await auth.verify()) return true;
  return router.createUrlTree(['/signin']);
};

/** Keeps signed-in users off the sign in and sign up pages. */
export const guestGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.loadMe();
  return auth.user() ? router.createUrlTree(['/dashboard']) : true;
};
