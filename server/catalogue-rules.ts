import {
  MAX_ONBOARDING_MINUTES,
  MAX_ONBOARDING_STEPS,
  MAX_RUNGS,
  MAX_WEIGHT,
  MIN_WEIGHT,
  ONBOARDING_ICONS,
  STEP_PROOF_KINDS,
  type CourseInput,
  type OnboardingIcon,
  type OnboardingStep,
  type StepProofKind,
  type StoredLadder,
} from '@shared/catalogue';
import { slug } from '@shared/seed-catalogue';

import type { OnboardingCourseFields } from './catalogue';
import { isId, type Checked } from './learner-rules';

// Checks on what an admin sends for the catalogue and ladders. Each returns the cleaned value, or
// a message fit to show.

const ok = <T>(value: T): Checked<T> => ({ ok: true, value });
const fail = <T>(error: string): Checked<T> => ({ ok: false, error });

type Body = Record<string, unknown>;
const asBody = (input: unknown): Body =>
  input && typeof input === 'object' && !Array.isArray(input) ? (input as Body) : {};
const text = (v: unknown, max: number, required = true): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > max || (required && !t) ? null : t;
};
const isWhole = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Step ids: kept when an admin edits a step, made from the title for a new one. */
function stepIds(steps: { id?: unknown; title: string }[]): string[] | null {
  const kept = steps.map((s) => (s.id === undefined ? null : s.id));
  if (kept.some((id) => id !== null && !isId(id))) return null;
  const taken = new Set(kept.filter((id): id is string => id !== null));
  if (taken.size !== kept.filter((id) => id !== null).length) return null;
  return steps.map((s, i) => {
    if (kept[i] !== null) return kept[i] as string;
    const base = slug(s.title).slice(0, 56) || 'step';
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
  });
}

export function checkOnboardingInput(input: unknown): Checked<OnboardingCourseFields> {
  const b = asBody(input);
  const title = text(b['title'], 120);
  if (!title) return fail('Give the course a title.');
  const icon = b['icon'];
  if (!ONBOARDING_ICONS.includes(icon as OnboardingIcon)) return fail('Choose an icon.');
  const summary = text(b['summary'], 500, false);
  if (summary === null) return fail('Keep the summary to 500 characters.');
  if (!isWhole(b['minutes'], 1, MAX_ONBOARDING_MINUTES)) {
    return fail(`Minutes must be a whole number from 1 to ${MAX_ONBOARDING_MINUTES}.`);
  }
  const list = Array.isArray(b['steps']) ? b['steps'] : [];
  if (!list.length || list.length > MAX_ONBOARDING_STEPS) {
    return fail(`Give the course 1 to ${MAX_ONBOARDING_STEPS} steps.`);
  }
  const steps: Omit<OnboardingStep, 'id'>[] = [];
  for (const [i, raw] of list.entries()) {
    const step = asBody(raw);
    const stepTitle = text(step['title'], 120);
    if (!stepTitle) return fail(`Give step ${i + 1} a title.`);
    const instructions = text(step['instructions'], 1000, false);
    if (instructions === null) return fail(`Keep step ${i + 1}’s instructions to 1000 characters.`);
    const expected = text(step['expected'], 500);
    if (!expected) return fail(`Say what step ${i + 1}’s proof should show.`);
    if (!STEP_PROOF_KINDS.includes(step['proof'] as StepProofKind)) {
      return fail(`Choose the proof step ${i + 1} needs.`);
    }
    steps.push({ title: stepTitle, instructions, expected, proof: step['proof'] as StepProofKind });
  }
  const ids = stepIds(list.map((raw, i) => ({ id: asBody(raw)['id'], title: steps[i].title })));
  if (!ids) return fail('Invalid request.');
  return ok({
    title,
    icon: icon as OnboardingIcon,
    summary,
    minutes: b['minutes'],
    steps: steps.map((step, i) => ({ id: ids[i], ...step })),
  });
}

export function checkCourseInput(
  input: unknown,
  categoryExists: (id: string) => boolean
): Checked<CourseInput> {
  const b = asBody(input);
  const title = text(b['title'], 300);
  if (!title) return fail('Give the course a title.');
  if (!isId(b['categoryId']) || !categoryExists(b['categoryId'])) {
    return fail('Choose a category, or name a new one.');
  }
  if (!isWhole(b['weight'], MIN_WEIGHT, MAX_WEIGHT)) {
    return fail(`Points must be a whole number from ${MIN_WEIGHT} to ${MAX_WEIGHT}.`);
  }
  const provider = text(b['provider'], 120, false);
  const link = text(b['link'], 2000, false);
  const description = text(b['description'], 5000, false);
  if (provider === null || link === null || description === null) return fail('Invalid course.');
  if (link && !/^https?:\/\/\S+$/i.test(link)) {
    return fail('The link must start with http:// or https://.');
  }
  if (!isWhole(b['price'], 0, 1_000_000)) return fail('Price must be 0 or more, in whole rand.');
  const hours = text(b['hours'], 20);
  if (!hours) return fail('Say how long the course takes, e.g. 3h 30m.');
  if (!isWhole(b['lessons'], 1, 999)) return fail('Lessons must be 1 or more.');
  if (typeof b['certificate'] !== 'boolean') return fail('Invalid course.');
  return ok({
    title,
    categoryId: b['categoryId'],
    weight: b['weight'],
    provider,
    link,
    description,
    price: b['price'],
    hours,
    lessons: b['lessons'],
    certificate: b['certificate'],
  });
}

export function checkCategoryName(input: unknown): Checked<string> {
  const name = text(asBody(input)['name'], 80);
  return name ? ok(name) : fail('Name the category (80 characters at most).');
}

/**
 * A whole ladder for an existing path. Rungs may be empty (an admin adds a rung before filling
 * it); every course must exist and sit on the path once; stages follow an existing rung.
 */
export function checkLadder(
  input: unknown,
  existing: StoredLadder,
  known: { course: (id: string) => boolean; category: (id: string) => boolean }
): Checked<StoredLadder> {
  const b = asBody(input);
  const version = b['version'];
  if (!Number.isInteger(version) || (version as number) < 1) return fail('Invalid ladder.');
  const rawRungs = b['rungs'];
  if (!Array.isArray(rawRungs) || rawRungs.length < 1 || rawRungs.length > MAX_RUNGS) {
    return fail(`A path needs between 1 and ${MAX_RUNGS} rungs.`);
  }
  const seen = new Set<string>();
  const rungs: StoredLadder['rungs'] = [];
  for (const [ri, raw] of rawRungs.entries()) {
    const r = asBody(raw);
    const name = text(r['name'], 80);
    const tagline = text(r['tagline'], 200, false);
    if (!name) return fail(`Rung ${ri + 1} needs a name.`);
    if (tagline === null) return fail(`Rung ${ri + 1}'s description is too long.`);
    const ids = r['courseIds'];
    if (!Array.isArray(ids) || ids.length > 100) return fail('Invalid ladder.');
    for (const id of ids) {
      if (!isId(id) || !known.course(id))
        return fail('A course on the ladder isn’t in the catalogue.');
      if (seen.has(id)) return fail('A course can only be on a path once.');
      seen.add(id);
    }
    rungs.push({ name, tagline, courseIds: ids as string[] });
  }
  const rawStages = b['milestones'];
  if (!Array.isArray(rawStages) || rawStages.length > 20) return fail('Invalid ladder.');
  const stageIds = new Set<string>();
  const milestones: StoredLadder['milestones'] = [];
  for (const raw of rawStages) {
    const m = asBody(raw);
    const title = text(m['title'], 120);
    // Stage ids are unique across paths, so each path's start with its own id.
    if (!isId(m['id']) || !m['id'].startsWith(`${existing.id}.`) || stageIds.has(m['id'])) {
      return fail('Invalid career stage.');
    }
    if (!title) return fail('A career stage has no title.');
    if (!isWhole(m['xp'], 0, 100_000)) return fail(`${title} needs a whole, positive XP reward.`);
    if (!isWhole(m['afterRung'], 0, rungs.length - 1)) {
      return fail(`${title} must come after one of the rungs.`);
    }
    stageIds.add(m['id']);
    milestones.push({ id: m['id'], title, afterRung: m['afterRung'], xp: m['xp'] });
  }
  const categoryIds = b['categoryIds'] ?? existing.categoryIds;
  if (
    !Array.isArray(categoryIds) ||
    categoryIds.length > 50 ||
    !categoryIds.every((id) => isId(id) && known.category(id))
  ) {
    return fail('Unknown category.');
  }
  const people = Array.isArray(b['people']) ? (b['people'] as unknown[]) : existing.people;
  return ok({
    // Name, icon and the like aren't edited here; they stay as they are.
    ...existing,
    version: version as number,
    categoryIds: [...new Set(categoryIds as string[])],
    rungs,
    milestones,
    people: people.map((p) =>
      Array.isArray(p) ? p.filter((x) => typeof x === 'string').slice(0, 20) : []
    ),
  });
}
