import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { OnboardingReview, ReviewQueue } from '@shared/learner-api';

import { AdminApiService } from '../../services/admin-api.service';
import { ReviewStore } from '../../state/review.store';
import { AdminCompletions } from './admin-completions';

describe('AdminCompletions', () => {
  const waiting = (id: number, learner: string, learnerId: number, title: string) =>
    ({
      id,
      status: 'pending',
      submittedAt: '2026-12-08T10:00:00.000Z',
      steps: [],
      review: null,
      history: [],
      learner: { id: learnerId, name: learner },
      courseId: title.toLowerCase(),
      courseTitle: title,
    }) satisfies OnboardingReview;

  // Onboarding proof is reviewed on each learner's profile; Completions only points there.
  it('points to each learner with onboarding proof waiting, without reviewing it here', async () => {
    const queue: ReviewQueue = {
      requests: [],
      completions: [],
      onboarding: [
        waiting(1, 'Test Learner', 3, 'Time Tracker'),
        waiting(2, 'Sam Tester', 4, 'Cadence'),
        waiting(3, 'Test Learner', 3, 'Code Capsules'),
      ],
      stages: [],
      decidedRequests: [],
      reviewedCompletions: [],
      reviewedOnboarding: [],
      decidedStages: [],
    };
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.spyOn(TestBed.inject(AdminApiService), 'review').mockResolvedValue(queue);
    await TestBed.inject(ReviewStore).load();

    const fixture = TestBed.createComponent(AdminCompletions);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const items = [...el.querySelectorAll('.onboarding-waiting li')];
    expect(
      items.map((i) => [
        i.querySelector('a')?.textContent?.trim(),
        i.querySelector('.caption')?.textContent?.trim(),
      ])
    ).toEqual([
      ['Test Learner', 'Time Tracker, Code Capsules'],
      ['Sam Tester', 'Cadence'],
    ]);
    expect(items[0].querySelector('a')?.getAttribute('href')).toBe('/admin/learners/3#onboarding');
    expect(el.querySelector('img')).toBeNull();
  });
});
