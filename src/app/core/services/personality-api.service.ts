import { inject, Injectable } from '@angular/core';

import type { PersonalityQuestion, PersonalityResult } from '@shared/learner-api';

import { ApiClient } from './api-client';

const BASE = '/api/me/personality';

/** The 32-question personality test, scored by the API (via OpenJung). */
@Injectable({ providedIn: 'root' })
export class PersonalityApiService {
  private readonly api = inject(ApiClient);
  /** The questions never change, so they are loaded once. A failed load is not remembered. */
  private loaded?: Promise<PersonalityQuestion[]>;

  questions(): Promise<PersonalityQuestion[]> {
    this.loaded ??= this.api
      .getJson<{ questions: PersonalityQuestion[] }>(`${BASE}/questions`)
      .then((body) => body.questions)
      .catch((error) => {
        this.loaded = undefined;
        throw error;
      });
    return this.loaded;
  }

  /** Answers are keyed by question id, each 1 to 5. */
  async calculate(answers: Record<string, number>): Promise<PersonalityResult> {
    const body = { answers };
    const reply = await this.api.sendJson<{ personality: PersonalityResult }>(
      'POST',
      `${BASE}/calculate`,
      body
    );
    return reply.personality;
  }
}
