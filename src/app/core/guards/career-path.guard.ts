import { inject, Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';

import { SessionStore } from '../state/session.store';

/**
 * Career paths stay locked until company onboarding is finished, then until a path is picked.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  canActivate(): boolean | UrlTree {
    if (!this.session.careerUnlocked()) return this.router.createUrlTree(['/company-onboarding']);
    if (!this.session.pathChosen()) {
      return this.router.createUrlTree(['/onboarding/path'], { queryParams: { change: 1 } });
    }
    return true;
  }
}
