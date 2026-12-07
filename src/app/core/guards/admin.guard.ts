import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { AuthStore } from '../state/auth.store';

/**
 * Keeps the admin pages to admin accounts: guests go to sign in, everyone else to the dashboard.
 * Always asks the API, so a removed role takes effect at once (an unreachable API keeps the last
 * known account). The API checks the role itself on every admin request too.
 */
export const adminGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const user = await auth.verify({ fresh: true });
  if (!user) return router.createUrlTree(['/signin'], { queryParams: { returnUrl: state.url } });
  return user.role === 'admin' || router.createUrlTree(['/dashboard']);
};
