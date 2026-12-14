import { inject, Injectable } from '@angular/core';

import type {
  ChoosePath,
  FoldedRungs,
  LearnerSnapshot,
  NewCompletionProof,
  NewOnboardingSubmission,
  ProfileChange,
  ScenePlayed,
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

  /** A path tree scene has played, so no device plays it again. */
  async scenePlayed(played: ScenePlayed): Promise<LearnerSnapshot> {
    return (await this.api.sendJson<Reply>('POST', `${BASE}/celebrations/played`, played)).snapshot;
  }

  async saveFoldedRungs(pathId: string, folds: FoldedRungs): Promise<LearnerSnapshot> {
    const url = `${BASE}/folds/${encodeURIComponent(pathId)}`;
    return (await this.api.sendJson<Reply>('PUT', url, folds)).snapshot;
  }

  async choosePath(input: ChoosePath): Promise<LearnerSnapshot> {
    return (await this.api.sendJson<Reply>('POST', `${BASE}/path`, input)).snapshot;
  }

  /** The API takes the course's title and XP from the catalogue. */
  async startCourse(courseId: string): Promise<LearnerSnapshot> {
    const url = `${BASE}/courses/${encodeURIComponent(courseId)}/start`;
    return (await this.api.sendJson<Reply>('POST', url)).snapshot;
  }

  /** Asks for a career stage to be signed off. */
  async requestSignoff(stageId: string): Promise<LearnerSnapshot> {
    const url = `${BASE}/stages/${encodeURIComponent(stageId)}/signoff`;
    return (await this.api.sendJson<Reply>('POST', url, {})).snapshot;
  }

  async requestEnrolment(input: {
    courseId: string;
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

  /** Proof for every step of an onboarding course, for an admin to review. */
  async submitOnboarding(
    courseId: string,
    submission: NewOnboardingSubmission
  ): Promise<LearnerSnapshot> {
    const url = `${BASE}/onboarding/${encodeURIComponent(courseId)}`;
    return (await this.api.sendJson<Reply>('POST', url, submission)).snapshot;
  }

  /** Where the learner opens a screenshot they sent as onboarding proof. */
  screenshotUrl(submissionId: number, stepId: string): string {
    return `${BASE}/onboarding/${submissionId}/steps/${encodeURIComponent(stepId)}/screenshot`;
  }

  /** Where the learner opens a certificate they uploaded. */
  certificateUrl(completionId: number): string {
    return `${BASE}/completions/${completionId}/certificate`;
  }
}
