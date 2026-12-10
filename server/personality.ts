import type { PersonalityQuestion, PersonalityResult } from '@shared/learner-api';

/** OpenJung scores the free OEJTS test. It sits behind this API because the CSP blocks the browser from calling it. */
const BASE = 'https://openjung.org/api';
const TIMEOUT_MS = 10_000;
export const QUESTION_COUNT = 32;
/** A scale this close to 50/50 counts as a near miss and gives the "close match" type. */
const CLOSE_MARGIN = 10;
const PAIRS = ['EI', 'SN', 'TF', 'JP'] as const;

/** OpenJung could not be reached or answered with something unusable. */
export class PersonalityUnavailable extends Error {}

const unexpected = () =>
  new PersonalityUnavailable('The personality service sent an unexpected reply.');

async function call(path: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new PersonalityUnavailable('Could not reach the personality service.');
  }
  if (!res.ok) throw new PersonalityUnavailable(`The personality service answered ${res.status}.`);
  try {
    return await res.json();
  } catch {
    throw unexpected();
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

async function loadQuestions(): Promise<PersonalityQuestion[]> {
  const body = await call('/questions?locale=en');
  const list = isObject(body) ? body['questions'] : null;
  if (!Array.isArray(list) || list.length !== QUESTION_COUNT) throw unexpected();
  const questions = list.map((q) => {
    const ok =
      isObject(q) &&
      Number.isInteger(q['id']) &&
      typeof q['leftTrait'] === 'string' &&
      typeof q['rightTrait'] === 'string';
    if (!ok) throw unexpected();
    return q as unknown as PersonalityQuestion;
  });
  // The answers are keyed by id, so the ids must be exactly 1 to 32.
  const ids = new Set(questions.map((q) => q.id));
  for (let id = 1; id <= QUESTION_COUNT; id++) if (!ids.has(id)) throw unexpected();
  return questions.map(({ id, leftTrait, rightTrait }) => ({ id, leftTrait, rightTrait }));
}

/** The questions never change, so they are fetched once. A failed fetch is not remembered. */
let questions: Promise<PersonalityQuestion[]> | undefined;

/** Drops the remembered questions, so tests can serve different ones. */
export function forgetQuestions(): void {
  questions = undefined;
}

export function fetchQuestions(): Promise<PersonalityQuestion[]> {
  questions ??= loadQuestions().catch((error) => {
    questions = undefined;
    throw error;
  });
  return questions;
}

/** The answers keyed by question id "1".."32", or null unless each is a whole number 1 to 5. */
export function checkAnswers(input: unknown): Record<string, number> | null {
  const raw = isObject(input) ? input['answers'] : null;
  if (!isObject(raw) || Object.keys(raw).length !== QUESTION_COUNT) return null;
  for (let id = 1; id <= QUESTION_COUNT; id++) {
    const v = raw[String(id)];
    if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 5) return null;
  }
  return raw as Record<string, number>;
}

/** Turns OpenJung's type and percentages into our result, flipping the closest scale if it was near 50/50. */
export function toResult(type: unknown, percentages: unknown): PersonalityResult {
  if (typeof type !== 'string' || !/^[EI][SN][TF][JP]$/.test(type) || !isObject(percentages)) {
    throw unexpected();
  }
  let closest = -1;
  let margin = Infinity;
  PAIRS.forEach((_, i) => {
    const share = percentages[type[i]];
    const distance = typeof share === 'number' ? Math.abs(share - 50) : Infinity;
    // The closest scale wins, and the first of equally close ones.
    if (distance <= CLOSE_MARGIN && (closest < 0 || distance < margin)) {
      [closest, margin] = [i, distance];
    }
  });
  if (closest < 0) return { code: type, closeCode: null };
  const [a, b] = PAIRS[closest];
  const flipped = type[closest] === a ? b : a;
  return { code: type, closeCode: type.slice(0, closest) + flipped + type.slice(closest + 1) };
}

/** Scores one test. Nothing is saved on OpenJung's side (save: false). */
export async function calculate(answers: Record<string, number>): Promise<PersonalityResult> {
  const body = await call('/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers, locale: 'en', save: false }),
  });
  const result = isObject(body) ? body['result'] : null;
  if (!isObject(result)) throw unexpected();
  return toResult(result['type'], result['percentages']);
}
