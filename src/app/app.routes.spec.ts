import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from './app.routes';

const USER = {
  id: 1,
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'j@appstrax.tech',
  role: 'employee' as const,
};

/** Every signed-in account's stored progress: past onboarding, so only the admin check decides. */
const PAST_ONBOARDING = {
  personality: null,
  characterId: null,
  characterLook: null,
  pathId: null,
  pathChosen: false,
  onboarded: true,
  bonusXp: 0,
  dailyDoneOn: null,
  companyDone: [],
  courseRecords: {},
  enrolmentRequests: [],
  signedOff: [],
};

/** The real route table with the API stubbed, to check which guard stands in front of which page. */
describe('route table', () => {
  function signedIn(
    isSignedIn: boolean,
    role: 'employee' | 'admin' = 'employee',
    progress: { onboarded?: boolean } = {}
  ): void {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        isSignedIn
          ? new Response(
              JSON.stringify({
                user: { ...USER, role },
                snapshot: { ...PAST_ONBOARDING, ...progress },
              }),
              {
                status: 200,
              }
            )
          : new Response('{}', { status: 401 })
      )
    );
  }

  async function visit(url: string): Promise<string> {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it.each(['/signin', '/signup'])('shows %s to guests', async (page) => {
    signedIn(false);
    expect(await visit(page)).toBe(page);
  });

  it('shows the landing page at / to guests', async () => {
    signedIn(false);
    expect(await visit('/')).toBe('/');
  });

  it('sends signed-in users from / on to the app', async () => {
    signedIn(true);
    expect(await visit('/')).not.toBe('/');
  });

  it('keeps guests out of the app', async () => {
    signedIn(false);
    expect(await visit('/courses')).toBe('/signin');
  });

  it('keeps guests out of the mentors page', async () => {
    signedIn(false);
    expect(await visit('/mentors')).toBe('/signin');
  });

  it('keeps guests out of onboarding too', async () => {
    signedIn(false);
    expect(await visit('/onboarding')).toBe('/signin');
  });

  it.each(['/signin', '/signup'])('sends signed-in users away from %s', async (page) => {
    signedIn(true);
    expect(await visit(page)).not.toContain(page);
  });

  it('keeps guests out of the admin pages', async () => {
    signedIn(false);
    expect(await visit('/admin/requests')).toBe('/signin?returnUrl=%2Fadmin%2Frequests');
  });

  it('sends employees away from the admin pages', async () => {
    signedIn(true, 'employee');
    expect(await visit('/admin')).toBe('/dashboard');
  });

  it('opens the admin pages for admins', async () => {
    signedIn(true, 'admin');
    expect(await visit('/admin/completions')).toBe('/admin/completions');
  });

  it('takes a signed-in account that hasn’t onboarded straight to the dashboard', async () => {
    signedIn(true, 'employee', { onboarded: false });
    expect(await visit('/dashboard')).toBe('/dashboard');
  });

  it('lets an admin who hasn’t done their own onboarding open the admin pages', async () => {
    signedIn(true, 'admin', { onboarded: false });
    expect(await visit('/admin')).toBe('/admin/requests');
  });
});
