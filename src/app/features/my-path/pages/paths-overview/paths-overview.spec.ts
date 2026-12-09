import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { SessionStore } from '../../../../core/state/session.store';
import { PathsOverview } from './paths-overview';

describe('PathsOverview', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
  });

  // The way back to the onboarding courses once onboarding is done.
  it('links the FDE Foundation box to the onboarding courses', async () => {
    const fixture = TestBed.createComponent(PathsOverview);
    await fixture.whenStable();
    const root = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[aria-label="Open FDE Foundation onboarding courses"]'
    );
    expect(root).toBeTruthy();
    expect(root!.getAttribute('href')).toBe('/company-onboarding');
    expect(root!.textContent).toContain('FDE Foundation');
  });
});
