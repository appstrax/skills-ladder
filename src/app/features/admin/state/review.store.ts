import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';

import type { ReviewQueue } from '@shared/learner-api';

import { ApiError } from '../../../core/services/api-client';
import { AdminApiService, ReviewAction } from '../services/admin-api.service';

interface ReviewState {
  queue: ReviewQueue;
  /** True until the first load answers. */
  loading: boolean;
  /** Why the queue couldn't load; empty when it did. */
  error: string;
}

const EMPTY: ReviewQueue = {
  requests: [],
  completions: [],
  onboarding: [],
  stages: [],
  decidedRequests: [],
  reviewedCompletions: [],
  reviewedOnboarding: [],
  decidedStages: [],
};

const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

/** Every learner's requests, completions and stages waiting for an admin, for the admin pages. */
export const ReviewStore = signalStore(
  { providedIn: 'root' },
  withState<ReviewState>({ queue: EMPTY, loading: true, error: '' }),
  withMethods((store, api = inject(AdminApiService)) => {
    // Loads and decisions can answer out of order (a focus reload sent before a decision may
    // answer after it). Each call is numbered when sent, and a queue older than the one shown is
    // dropped, so it can't bring back a request that was just decided.
    let sent = 0;
    let shown = 0;
    const numbered = async (call: () => Promise<ReviewQueue>) => {
      const n = ++sent;
      const queue = await call();
      if (n < shown) return;
      shown = n;
      patchState(store, { queue });
    };
    return {
      async load(): Promise<void> {
        try {
          await numbered(() => api.review());
          patchState(store, { error: '' });
        } catch (error) {
          patchState(store, { error: messageOf(error) });
        } finally {
          patchState(store, { loading: false });
        }
      },
      /** Records a decision. Resolves to an error message, or null when it was recorded. */
      async decide(id: number, action: ReviewAction, note: string): Promise<string | null> {
        try {
          await numbered(() => api.decide(id, action, note));
          return null;
        } catch (error) {
          // Someone else may have decided it first: show the queue as it is now.
          void this.load();
          return messageOf(error);
        }
      },
    };
  })
);
