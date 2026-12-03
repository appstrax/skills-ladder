import { inject, Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';

import { SessionStore } from '../state/session.store';

/** Admin pages are for admins only; everyone else goes back to the dashboard. */
@Injectable({ providedIn: 'root' })
export class AdminGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  canActivate(): boolean | UrlTree {
    return this.session.isAdmin() ? true : this.router.createUrlTree(['/dashboard']);
  }
}
