import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from './app.routes';

const USER = { id: 1, firstName: 'Jane', lastName: 'Doe', username: 'jane_d', email: 'j@appstrax.tech' };

/** The real route table with the API stubbed, to check which guard stands in front of which page. */
describe('route table', () => {
  function signedIn(isSignedIn: boolean): void {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        isSignedIn
          ? new Response(JSON.stringify({ user: USER }), { status: 200 })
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
    expect(await visit('/mentors')).toBe('/signin?returnUrl=%2Fmentors');
  });

  it('keeps guests out of onboarding too', async () => {
    signedIn(false);
    expect(await visit('/onboarding')).toBe('/signin');
  });

  it.each(['/signin', '/signup'])('sends signed-in users away from %s', async (page) => {
    signedIn(true);
    expect(await visit(page)).not.toContain(page);
  });
});
