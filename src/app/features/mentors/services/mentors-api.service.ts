import { inject, Injectable } from '@angular/core';

import type { Build, Mentor, MentorInbox, MyMentors, Person } from '@shared/mentor-api';
import type { MentorKind, MentorProfileInput } from '@shared/mentor-rules';

import { ApiClient, type ApiReply } from '../../../core/services/api-client';

/** Ok, or the errors the API sent back (keyed by field, `form` for the whole request). */
export type ApiResult = { ok: true } | { ok: false; errors: Record<string, string> };

const UNREACHABLE = { form: 'Could not reach Skill Ladder. Check your connection and try again.' };

function result(reply: ApiReply<unknown> | null): ApiResult {
  if (reply?.ok) return { ok: true };
  return { ok: false, errors: reply?.body.errors ?? UNREACHABLE };
}

export interface QuestionDraft {
  toUserId: number;
  buildId: number | null;
  subject: string | null;
  body: string;
}

export interface RecommendationDraft {
  toUserId: number;
  kind: MentorKind;
  area: string;
  note: string;
}

/** The /api/mentors and /api/users endpoints. */
@Injectable({ providedIn: 'root' })
export class MentorsApi {
  private readonly api = inject(ApiClient);

  async mentors(): Promise<Mentor[] | null> {
    const reply = await this.api.get<{ mentors: Mentor[] }>('/api/mentors');
    return reply?.ok ? reply.body.mentors : null;
  }

  async mine(): Promise<MyMentors | null> {
    const reply = await this.api.get<MyMentors>('/api/mentors/mine');
    return reply?.ok ? reply.body : null;
  }

  async builds(): Promise<Build[] | null> {
    const reply = await this.api.get<{ builds: Build[] }>('/api/mentors/builds');
    return reply?.ok ? reply.body.builds : null;
  }

  async inbox(): Promise<MentorInbox | null> {
    const reply = await this.api.get<MentorInbox>('/api/mentors/inbox');
    return reply?.ok ? reply.body : null;
  }

  async searchPeople(q: string): Promise<Person[]> {
    const reply = await this.api.get<{ people: Person[] }>(
      `/api/users/search?q=${encodeURIComponent(q)}`
    );
    return reply?.ok ? reply.body.people : [];
  }

  async choose(mentorProfileId: number, pathId: string | null): Promise<ApiResult> {
    return result(await this.api.send('POST', '/api/mentors/choices', { mentorProfileId, pathId }));
  }

  async drop(choiceId: number): Promise<ApiResult> {
    return result(await this.api.send('DELETE', `/api/mentors/choices/${choiceId}`));
  }

  async respond(choiceId: number, accept: boolean): Promise<ApiResult> {
    return result(
      await this.api.send('POST', `/api/mentors/choices/${choiceId}/respond`, { accept })
    );
  }

  async ask(draft: QuestionDraft): Promise<ApiResult> {
    return result(await this.api.send('POST', '/api/mentors/questions', draft));
  }

  async answer(questionId: number, answer: string): Promise<ApiResult> {
    return result(
      await this.api.send('POST', `/api/mentors/questions/${questionId}/answer`, { answer })
    );
  }

  async saveProfile(input: MentorProfileInput): Promise<ApiResult> {
    return result(await this.api.send('POST', '/api/mentors/profile', input));
  }

  async removeProfile(id: number): Promise<ApiResult> {
    return result(await this.api.send('DELETE', `/api/mentors/profile/${id}`));
  }

  async recommend(draft: RecommendationDraft): Promise<ApiResult> {
    return result(await this.api.send('POST', '/api/mentors/recommendations', draft));
  }
}
