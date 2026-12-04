import { inject, Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';

import { AuthStore } from '../state/auth.store';
import { SessionStore } from '../state/session.store';

/** Sends learners who have not picked a path yet to the onboarding flow. */
@Injectable({ providedIn: 'root' })
export class OnboardingGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthStore);
  private readonly session = inject(SessionStore);

  async canActivate(): Promise<boolean | UrlTree> {
    // Guards on a route run together: wait for the sign-in check, which loads the learner's
    // progress, before asking whether they're onboarded.
    await this.auth.verify();
    return this.session.onboarded() ? true : this.router.createUrlTree(['/onboarding']);
  }
}
