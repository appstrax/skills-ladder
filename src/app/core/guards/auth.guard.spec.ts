import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../services/auth.service';
import { SESSION_RECHECK_MS } from '../state/auth.store';
import { authGuard, guestGuard } from './auth.guard';

const USER = {
  id: 1,
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'j@appstrax.tech',
  role: 'employee' as const,
};
const route = {} as ActivatedRouteSnapshot;
const state = { url: '/courses' } as RouterStateSnapshot;

describe('route guards', () => {
  const checkSession = vi.fn();
  let now: number;

  const url = (result: unknown) => TestBed.inject(Router).serializeUrl(result as never);
  const runAuth = () => TestBed.runInInjectionContext(() => authGuard(route, state));
  const runGuest = () => TestBed.runInInjectionContext(() => guestGuard(route, state));

  beforeEach(() => {
    checkSession.mockReset();
    now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { checkSession } }],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  describe('authGuard', () => {
    /** Signs the user in through the first guard run, then lets the last check go stale. */
    async function signedInAndStale(): Promise<void> {
      checkSession.mockResolvedValue(USER);
      await runAuth();
      now += SESSION_RECHECK_MS;
      checkSession.mockClear();
    }

    it('lets a signed-in user through', async () => {
      checkSession.mockResolvedValue(USER);
      expect(await runAuth()).toBe(true);
    });

    it('sends a guest to /signin and remembers the page', async () => {
      checkSession.mockResolvedValue('expired');
      expect(url(await runAuth())).toBe('/signin?returnUrl=%2Fcourses');
    });

    it('trusts a recent check without asking the API again', async () => {
      checkSession.mockResolvedValue(USER);
      await runAuth();
      now += SESSION_RECHECK_MS - 1;
      expect(await runAuth()).toBe(true);
      expect(checkSession).toHaveBeenCalledTimes(1); // only the first load
    });

    it('signs the user out when the session has expired', async () => {
      await signedInAndStale();
      checkSession.mockResolvedValue('expired');
      expect(url(await runAuth())).toBe('/signin?returnUrl=%2Fcourses');
      // Stays signed out afterwards: a later navigation does not resurrect the user.
      expect(url(await runAuth())).toBe('/signin?returnUrl=%2Fcourses');
    });

    it('keeps the user when the API cannot be reached', async () => {
      await signedInAndStale();
      checkSession.mockResolvedValue('unreachable');
      expect(await runAuth()).toBe(true);
    });

    it('renews the check window after a successful recheck', async () => {
      await signedInAndStale();
      expect(await runAuth()).toBe(true);
      now += 1000;
      await runAuth();
      expect(checkSession).toHaveBeenCalledTimes(1);
    });
  });

  describe('guestGuard', () => {
    it('lets a guest see the page', async () => {
      checkSession.mockResolvedValue('expired');
      expect(await runGuest()).toBe(true);
    });

    it('sends a signed-in user to the dashboard', async () => {
      checkSession.mockResolvedValue(USER);
      expect(url(await runGuest())).toBe('/dashboard');
    });
  });
});
