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
  decidedRequests: [],
  reviewedCompletions: [],
};

const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

/** Every learner's requests and completions waiting for an admin, shared by the admin pages. */
export const ReviewStore = signalStore(
  { providedIn: 'root' },
  withState<ReviewState>({ queue: EMPTY, loading: true, error: '' }),
  withMethods((store, api = inject(AdminApiService)) => ({
    async load(): Promise<void> {
      try {
        patchState(store, { queue: await api.review(), error: '' });
      } catch (error) {
        patchState(store, { error: messageOf(error) });
      } finally {
        patchState(store, { loading: false });
      }
    },
    /** Records a decision. Resolves to an error message, or null when it was recorded. */
    async decide(id: number, action: ReviewAction, note: string): Promise<string | null> {
      try {
        patchState(store, { queue: await api.decide(id, action, note) });
        return null;
      } catch (error) {
        // Someone else may have decided it first: show the queue as it is now.
        void this.load();
        return messageOf(error);
      }
    },
  }))
);
