import { inject, Injectable } from '@angular/core';

import type {
  ChoosePath,
  LearnerSnapshot,
  NewCompletionProof,
  ProfileChange,
} from '@shared/learner-api';

import { ApiClient } from './api-client';

type Reply = { snapshot: LearnerSnapshot };
const BASE = '/api/me/learner';

/** The signed-in learner's own progress on the API. Every change answers with the whole climb. */
@Injectable({ providedIn: 'root' })
export class LearnerApiService {
  private readonly api = inject(ApiClient);

  async snapshot(): Promise<LearnerSnapshot> {
    return (await this.api.getJson<Reply>(BASE)).snapshot;
  }

  async updateProfile(change: ProfileChange): Promise<LearnerSnapshot> {
    return (await this.api.sendJson<Reply>('PATCH', `${BASE}/profile`, change)).snapshot;
  }

  async choosePath(input: ChoosePath): Promise<LearnerSnapshot> {
    return (await this.api.sendJson<Reply>('POST', `${BASE}/path`, input)).snapshot;
  }

  async startCourse(courseId: string, course: { title: string; xp: number }) {
    const url = `${BASE}/courses/${encodeURIComponent(courseId)}/start`;
    return (await this.api.sendJson<Reply>('POST', url, course)).snapshot;
  }

  async requestEnrolment(input: {
    courseId: string;
    title: string;
    xp: number;
    reason: string;
    start: string;
  }): Promise<LearnerSnapshot> {
    return (await this.api.sendJson<Reply>('POST', `${BASE}/requests`, input)).snapshot;
  }

  async cancelEnrolment(courseId: string): Promise<LearnerSnapshot> {
    const url = `${BASE}/requests/${encodeURIComponent(courseId)}`;
    return (await this.api.sendJson<Reply>('DELETE', url)).snapshot;
  }

  async submitCompletion(courseId: string, proof: NewCompletionProof): Promise<LearnerSnapshot> {
    const url = `${BASE}/courses/${encodeURIComponent(courseId)}/completion`;
    return (await this.api.sendJson<Reply>('POST', url, proof)).snapshot;
  }

  /** Where the learner opens a certificate they uploaded. */
  certificateUrl(completionId: number): string {
    return `${BASE}/completions/${completionId}/certificate`;
  }
}
