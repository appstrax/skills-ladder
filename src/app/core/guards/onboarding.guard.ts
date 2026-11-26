import { inject, Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';

import { SessionStore } from '../state/session.store';

/** Sends learners who have not picked a path yet to the onboarding flow. */
@Injectable({ providedIn: 'root' })
export class OnboardingGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  canActivate(): boolean | UrlTree {
    return this.session.onboarded() ? true : this.router.createUrlTree(['/onboarding']);
  }
}
