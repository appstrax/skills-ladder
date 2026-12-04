import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';

import type { SignupInput } from '@shared/auth-messages';

import { AuthService, AuthUser, LoginResult, SignupResult } from '../services/auth.service';
import { NotificationsStore } from './notifications.store';
import { SessionStore } from './session.store';

/** How long a successful session check is trusted before the guard asks the API again. */
export const SESSION_RECHECK_MS = 5 * 60 * 1000;

interface AuthState {
  /** The account behind the current session; null when nobody is signed in. */
  user: AuthUser | null;
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState<AuthState>({ user: null }),
  withMethods((store, auth = inject(AuthService), session = inject(SessionStore)) => {
    const notifications = inject(NotificationsStore);
    let restore: Promise<void> | null = null;
    let verifiedAt = 0;
    const setUser = (user: AuthUser): void => {
      verifiedAt = Date.now();
      const changed = store.user()?.id !== user.id;
      patchState(store, { user });
      session.signIn(user);
      // A different account: drop anything left from the last one and fetch this one's bell.
      if (changed) {
        notifications.reset();
        void notifications.load();
      }
    };
    return {
      /** Restores the signed-in user from the cookie session, if there is one. */
      loadMe(): Promise<void> {
        restore ??= auth.checkSession().then((result) => {
          if (typeof result === 'object') setUser(result);
        });
        return restore;
      },
      /**
       * The signed-in user, re-checked with the API when the last check is old, so a session that
       * expired or was revoked is noticed on the next navigation. An unreachable API keeps the user.
       */
      async verify(): Promise<AuthUser | null> {
        await this.loadMe();
        const user = store.user();
        if (!user || Date.now() - verifiedAt < SESSION_RECHECK_MS) return user;
        const result = await auth.checkSession();
        if (result === 'expired') {
          patchState(store, { user: null });
          notifications.reset();
          return null;
        }
        if (typeof result === 'object') setUser(result);
        return store.user();
      },
      async login(email: string, password: string): Promise<LoginResult> {
        const result = await auth.login(email, password);
        if (result.ok) setUser(result.user);
        return result;
      },
      async signup(input: SignupInput): Promise<SignupResult> {
        const result = await auth.signup(input);
        if (result.ok) setUser(result.user);
        return result;
      },
      async logout(): Promise<void> {
        await auth.logout();
        patchState(store, { user: null });
        notifications.reset();
        restore = Promise.resolve();
      },
    };
  })
);
