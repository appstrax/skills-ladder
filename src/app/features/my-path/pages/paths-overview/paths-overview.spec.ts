import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { snapshotOf } from '../../../../core/state/session.store.testing';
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

  it('names the latest career stage the learner holds on each path', async () => {
    const paths = TestBed.inject(CareerPathsService);
    const path = paths.byId(DEFAULT_PATH_ID)!;
    const stages = [
      { id: `${path.id}.stage-0`, title: 'Associate', afterRung: 0, xp: 100 },
      { id: `${path.id}.stage-1`, title: 'Engineer', afterRung: 1, xp: 200 },
    ];
    vi.spyOn(paths, 'paths').mockReturnValue([{ ...path, milestones: stages }]);
    const session = TestBed.inject(SessionStore);
    const card = async () => {
      const fixture = TestBed.createComponent(PathsOverview);
      await fixture.whenStable();
      return (fixture.nativeElement as HTMLElement).querySelector('.path-stage')?.textContent;
    };
    expect(await card()).toBeUndefined();

    session.hydrate(snapshotOf(session, { signedOff: [stages[0].id, stages[1].id] }));
    expect((await card())?.trim()).toBe('Reached Engineer');
  });
});
