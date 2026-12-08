import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { OnboardingOverview } from './onboarding-overview';

describe('OnboardingOverview', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  async function backLink(): Promise<HTMLAnchorElement | null> {
    const fixture = TestBed.createComponent(OnboardingOverview);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.back');
  }

  // Reached from the FDE Foundation box on My Path, so it leads back there.
  it('links back to My Path once onboarding is done', async () => {
    TestBed.inject(SessionStore).skipCompanyOnboarding();
    const back = await backLink();
    expect(back?.getAttribute('href')).toBe('/my-path');
    expect(back?.textContent).toContain('My path');
  });

  it('has no way back while onboarding is still the place to start', async () => {
    expect(await backLink()).toBeNull();
  });
});
