import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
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

  async function endNode(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(OnboardingOverview);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.tree-end')!;
  }

  // The tree used to stop at its last course; it now leads on to the learner's path.
  it('ends the tree with a way on to the learner’s path', async () => {
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    const link = (await endNode()).querySelector('a')!;
    expect(link.getAttribute('href')).toBe(`/my-path/${DEFAULT_PATH_ID}`);
    expect(link.textContent).toContain('Continue to your path');
  });

  it('asks a learner without a path to choose one', async () => {
    TestBed.inject(SessionStore).skipCompanyOnboarding();
    const link = (await endNode()).querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/onboarding/path?change=1');
    expect(link.textContent).toContain('Choose your path');
  });

  it('shows the path locked until proof is sent for every course', async () => {
    const end = await endNode();
    expect(end.querySelector('a')).toBeNull();
    expect(end.textContent).toContain('Unlocks once you’ve sent proof for every course (0 of 4)');
  });

  it('never folds the onboarding rung', async () => {
    const fixture = TestBed.createComponent(OnboardingOverview);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.rung-toggle')).toBeNull();
    expect(el.querySelector('.course-card .caption')?.textContent).toBe('1 step · 20 min');
  });
});
