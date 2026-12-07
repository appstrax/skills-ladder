import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../services/auth.service';
import { adminGuard } from './admin.guard';

const USER = {
  id: 1,
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'j@appstrax.tech',
  role: 'employee' as const,
};
const route = {} as ActivatedRouteSnapshot;
const state = { url: '/admin/requests' } as RouterStateSnapshot;

describe('adminGuard', () => {
  const checkSession = vi.fn();
  const url = (result: unknown) => TestBed.inject(Router).serializeUrl(result as never);
  const run = () => TestBed.runInInjectionContext(() => adminGuard(route, state));

  beforeEach(() => {
    checkSession.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { checkSession } }],
    });
  });

  it('lets an admin through', async () => {
    checkSession.mockResolvedValue({ ...USER, role: 'admin' });
    expect(await run()).toBe(true);
  });

  it('sends an employee to the dashboard', async () => {
    checkSession.mockResolvedValue({ ...USER, role: 'employee' });
    expect(url(await run())).toBe('/dashboard');
  });

  it('sends a guest to sign in, remembering the admin page', async () => {
    checkSession.mockResolvedValue('expired');
    expect(url(await run())).toBe('/signin?returnUrl=%2Fadmin%2Frequests');
  });

  it('asks the API every time, so a removed role takes effect at once', async () => {
    checkSession.mockResolvedValueOnce({ ...USER, role: 'admin' });
    expect(await run()).toBe(true);
    checkSession.mockResolvedValueOnce({ ...USER, role: 'employee' });
    expect(url(await run())).toBe('/dashboard');
    expect(checkSession).toHaveBeenCalledTimes(2);
  });
});
