import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { ReviewQueue, StageReview } from '@shared/learner-api';

import { AdminApiService } from '../../services/admin-api.service';
import { ReviewStore } from '../../state/review.store';
import { AdminStages } from './admin-stages';

describe('AdminStages', () => {
  const waiting = (over: Partial<StageReview> = {}): StageReview => ({
    id: 1,
    pathId: 'cloud',
    stageId: 'cloud.stage-0',
    requestedAt: '2026-12-09T10:00:00.000Z',
    status: 'pending',
    decision: null,
    history: [],
    learner: { id: 3, name: 'Test Learner' },
    pathName: 'Cloud Operations',
    stageTitle: 'Cloud Associate',
    xp: 300,
    ready: true,
    waitingOn: null,
    courses: [
      { id: 'cloud.a', title: 'Linux basics', finished: true },
      { id: 'cloud.b', title: 'Networking', finished: true },
    ],
    ...over,
  });
  const queue = (stages: StageReview[]): ReviewQueue => ({
    requests: [],
    completions: [],
    onboarding: [],
    stages,
    decidedRequests: [],
    reviewedCompletions: [],
    reviewedOnboarding: [],
    decidedStages: [],
  });

  async function render(stages: StageReview[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const api = TestBed.inject(AdminApiService);
    vi.spyOn(api, 'review').mockResolvedValue(queue(stages));
    const decide = vi.spyOn(api, 'decide').mockResolvedValue(queue([]));
    await TestBed.inject(ReviewStore).load();
    const fixture = TestBed.createComponent(AdminStages);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
    return { fixture, el, decide, button };
  }

  it('shows the learner, path, stage, request date and the courses it rests on', async () => {
    const { el } = await render([waiting()]);
    const card = el.querySelector('article')!;
    expect(card.textContent).toContain('Cloud Associate');
    expect(card.textContent).toContain('Cloud Operations');
    expect(card.textContent).toContain('9 Dec 2026');
    expect(card.textContent).toContain('+300 XP once approved');
    expect(
      [...card.querySelectorAll('.stage-courses li')].map((li) => [
        li.querySelector('a')?.textContent,
        li.querySelector('.caption')?.textContent,
      ])
    ).toEqual([
      ['Linux basics', 'Finished'],
      ['Networking', 'Finished'],
    ]);
    expect(card.querySelector('a[href="/admin/learners/3"]')?.textContent).toBe('Test Learner');
  });

  it('approves a ready stage', async () => {
    const { decide, button } = await render([waiting()]);
    button('Approve').click();
    await Promise.resolve();
    expect(decide).toHaveBeenCalledWith(1, { kind: 'stages', action: 'approve' }, '');
  });

  it('only declines with a note', async () => {
    const { fixture, el, decide, button } = await render([waiting()]);
    button('Decline').click();
    await fixture.whenStable();
    button('Decline sign-off').click();
    await fixture.whenStable();
    expect(decide).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('what’s missing');

    const note = el.querySelector('textarea')!;
    note.value = 'Pair on an on-call first';
    note.dispatchEvent(new Event('input'));
    button('Decline sign-off').click();
    await fixture.whenStable();
    expect(decide).toHaveBeenCalledWith(
      1,
      { kind: 'stages', action: 'decline' },
      'Pair on an on-call first'
    );
  });

  it('marks a request not ready, and won’t approve it', async () => {
    const { el, button } = await render([
      waiting({ ready: false, courses: [{ id: 'cloud.c', title: 'New', finished: false }] }),
      waiting({ id: 2, stageTitle: 'Cloud Engineer', waitingOn: 'Cloud Associate' }),
    ]);
    const [changed, later] = el.querySelectorAll('article');
    expect(changed.textContent).toContain('Not ready');
    expect(changed.textContent).toContain('Not finished');
    expect(later.textContent).toContain('Sign off Cloud Associate first');
    expect(button('Approve').disabled).toBe(true);
    for (const card of [changed, later]) {
      const approve = [...card.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Approve'
      )!;
      expect(approve.disabled).toBe(true);
    }
  });
});
