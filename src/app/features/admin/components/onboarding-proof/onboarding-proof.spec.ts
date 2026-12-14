import { TestBed } from '@angular/core/testing';

import type { LearnerSnapshot, OnboardingClaim } from '@shared/learner-api';

import { ReviewStore } from '../../state/review.store';
import { OnboardingProof } from './onboarding-proof';

describe('OnboardingProof', () => {
  const claim = (over: Partial<OnboardingClaim> = {}): OnboardingClaim => ({
    id: 9,
    status: 'pending',
    submittedAt: '2026-12-08T10:00:00.000Z',
    steps: [
      {
        stepId: 'add-entry',
        title: 'Add a time entry',
        expected: 'A screenshot of your entry.',
        proof: { kind: 'screenshot', name: 'entry.png', type: 'image/png' },
      },
    ],
    review: null,
    history: [],
    ...over,
  });
  const snapshot = (over: Partial<LearnerSnapshot>): LearnerSnapshot => ({
    personality: null,
    characterId: null,
    characterLook: null,
    pathId: null,
    pathChosen: false,
    onboarded: true,
    bonusXp: 0,
    dailyDoneOn: null,
    companyDone: [],
    onboarding: {},
    companyOnboarded: false,
    courseRecords: {},
    enrolmentRequests: [],
    signedOff: [],
    stageRequests: [],
    celebrations: { courses: [], rungs: [] },
    foldedRungs: {},
    ...over,
  });
  let decide: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    decide = vi.spyOn(TestBed.inject(ReviewStore), 'decide').mockResolvedValue(null);
  });

  function render(s: LearnerSnapshot) {
    const fixture = TestBed.createComponent(OnboardingProof);
    fixture.componentRef.setInput('snapshot', s);
    fixture.componentRef.setInput('learnerName', 'Test Learner');
    fixture.detectChanges();
    const decided: unknown[] = [];
    fixture.componentInstance.decided.subscribe((d) => decided.push(d));
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
    return { fixture, el, button, decided };
  }

  it('lists every onboarding course with where the learner is with it', () => {
    const { el } = render(
      snapshot({ companyDone: ['cadence'], onboarding: { 'time-tracker': claim() } })
    );
    const rows = [...el.querySelectorAll('.row-head')].map((r) => [
      r.querySelector('.row-title')?.textContent?.trim(),
      r.querySelector('.pill')?.textContent?.trim(),
    ]);
    expect(rows.slice(0, 3)).toEqual([
      ['Time Tracker', 'Waiting for review'],
      ['Code Capsules', 'Not sent'],
      ['Cadence', 'Verified'],
    ]);
  });

  it('shows each step’s proof beside what it asks for, with screenshots as thumbnails', () => {
    const { el } = render(snapshot({ onboarding: { 'time-tracker': claim() } }));
    expect(el.querySelector('.step')?.textContent).toContain(
      'Expected: A screenshot of your entry.'
    );
    const thumb = el.querySelector<HTMLImageElement>('img.thumb')!;
    expect(thumb.getAttribute('src')).toBe('/api/admin/onboarding/9/steps/add-entry/screenshot');
    expect(thumb.closest('a')?.getAttribute('target')).toBe('_blank');
  });

  it('verifies proof waiting for review', async () => {
    const { fixture, button, decided } = render(
      snapshot({ onboarding: { 'time-tracker': claim() } })
    );
    button('Verify').click();
    fixture.detectChanges();
    button('Verify course').click();
    await fixture.whenStable();
    expect(decide).toHaveBeenCalledWith(9, { kind: 'onboarding', action: 'verify' }, '');
    expect(decided.length).toBe(1);
  });

  it('needs a note to send proof back', async () => {
    const { fixture, el, button } = render(snapshot({ onboarding: { 'time-tracker': claim() } }));
    button('Send back').click();
    fixture.detectChanges();
    button('Send back').click();
    fixture.detectChanges();
    expect(decide).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Say what needs fixing');

    const note = el.querySelector('textarea')!;
    note.value = 'Blurry.';
    note.dispatchEvent(new Event('input'));
    button('Send back').click();
    await fixture.whenStable();
    expect(decide).toHaveBeenCalledWith(9, { kind: 'onboarding', action: 'reject' }, 'Blurry.');
  });

  it('offers no decision once proof was reviewed, and shows the note', () => {
    const review = { by: 'Ada Admin', at: '2026-12-08T11:00:00.000Z', note: 'Blurry.' };
    const { el } = render(
      snapshot({ onboarding: { 'time-tracker': claim({ status: 'rejected', review }) } })
    );
    expect(el.querySelector('.actions')).toBeNull();
    expect(el.querySelector('.review-note')?.textContent).toContain('Sent back by Ada Admin');
  });
});
