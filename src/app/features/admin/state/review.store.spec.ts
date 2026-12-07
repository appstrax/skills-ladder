import { TestBed } from '@angular/core/testing';

import type { ReviewQueue } from '@shared/learner-api';

import { AdminApiService, ReviewAction } from '../services/admin-api.service';
import { ReviewStore } from './review.store';

const APPROVE: ReviewAction = { kind: 'requests', action: 'approve' };

const queue = (requestIds: number[]): ReviewQueue =>
  ({
    requests: requestIds.map((id) => ({ id })),
    completions: [],
    decidedRequests: [],
    reviewedCompletions: [],
  }) as unknown as ReviewQueue;

describe('ReviewStore', () => {
  let api: { review: ReturnType<typeof vi.fn>; decide: ReturnType<typeof vi.fn> };
  let store: InstanceType<typeof ReviewStore>;

  beforeEach(() => {
    api = { review: vi.fn(), decide: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    store = TestBed.inject(ReviewStore);
  });

  // A focus reload sent before a decision can answer after it, with the request still pending.
  it('keeps a decision when an older reload answers after it', async () => {
    let slow!: (q: ReviewQueue) => void;
    api.review.mockReturnValue(new Promise<ReviewQueue>((r) => (slow = r)));
    api.decide.mockResolvedValue(queue([]));

    const loading = store.load();
    await store.decide(1, APPROVE, '');
    slow(queue([1]));
    await loading;

    expect(store.queue().requests).toEqual([]);
  });

  it('takes a reload sent after a decision', async () => {
    api.decide.mockResolvedValue(queue([]));
    api.review.mockResolvedValue(queue([2]));

    await store.decide(1, APPROVE, '');
    await store.load();

    expect(store.queue().requests.map((r) => r.id)).toEqual([2]);
  });
});
