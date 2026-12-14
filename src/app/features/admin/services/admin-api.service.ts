import { inject, Injectable } from '@angular/core';

import type { Learner } from '@shared/auth-messages';
import type { LearnerDetail, ReviewQueue } from '@shared/learner-api';

import { ApiClient, ApiError } from '../../../core/services/api-client';

export type { Learner };

/** One page of a learner search, and how many accounts there are in all. */
export interface LearnerList {
  learners: Learner[];
  total: number;
}

/** What an admin can decide on a request, a completion, onboarding proof or a career stage. */
export type ReviewAction =
  | { kind: 'requests'; action: 'approve' | 'deny' }
  | { kind: 'completions' | 'onboarding'; action: 'verify' | 'reject' }
  | { kind: 'stages'; action: 'approve' | 'decline' };

/** Admin-only endpoints. The server checks the role on every call. */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly api = inject(ApiClient);

  learners(search = ''): Promise<LearnerList> {
    const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    return this.api.getJson<LearnerList>(`/api/admin/learners${query}`);
  }

  /** One learner with their whole climb, or null when no account has that id. */
  async learner(id: number): Promise<LearnerDetail | null> {
    try {
      return await this.api.getJson<LearnerDetail>(`/api/admin/learners/${id}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  review(): Promise<ReviewQueue> {
    return this.api.getJson<ReviewQueue>('/api/admin/review');
  }

  /** Records a decision and answers with the updated queue. */
  decide(id: number, { kind, action }: ReviewAction, note: string): Promise<ReviewQueue> {
    return this.api.sendJson<ReviewQueue>('POST', `/api/admin/${kind}/${id}/${action}`, { note });
  }

  /** Where an admin opens a screenshot a learner sent as onboarding proof. */
  screenshotUrl(submissionId: number, stepId: string): string {
    return `/api/admin/onboarding/${submissionId}/steps/${encodeURIComponent(stepId)}/screenshot`;
  }

  /** Where an admin opens a learner's uploaded certificate. */
  certificateUrl(completionId: number): string {
    return `/api/admin/completions/${completionId}/certificate`;
  }
}
