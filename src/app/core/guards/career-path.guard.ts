import { inject, Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';

import { SessionStore } from '../state/session.store';

/**
 * Once company onboarding is finished, sends learners to pick a path first. Before that the
 * path pages render locked, with the onboarding courses shown above the tree.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  canActivate(): boolean | UrlTree {
    if (this.session.careerUnlocked() && !this.session.pathChosen()) {
      return this.router.createUrlTree(['/onboarding/path'], { queryParams: { change: 1 } });
    }
    return true;
  }
}
