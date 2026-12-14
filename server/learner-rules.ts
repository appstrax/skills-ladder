import { MAX_RUNGS, type OnboardingStep } from '@shared/catalogue';
import { GEAR_SLOTS, isCharacterLook, type CharacterLook } from '@shared/character-look';
import {
  CERTIFICATE_TYPES,
  FEED_XP,
  MAX_CERTIFICATE_BYTES,
  MAX_DAILY_XP,
  SCREENSHOT_TYPES,
  type ChoosePath,
  type FoldedRungs,
  type NewCompletionProof,
  type ProfileChange,
  type ScenePlayed,
  type StepProof,
} from '@shared/learner-api';

// Checks on what a learner sends. Each returns the cleaned value, or a message fit to show.

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Checked<T> => ({ ok: true, value });
const fail = <T>(error: string): Checked<T> => ({ ok: false, error });

type Body = Record<string, unknown>;
const asBody = (input: unknown): Body =>
  input && typeof input === 'object' && !Array.isArray(input) ? (input as Body) : {};

/** Catalogue, path and stage ids: letters, digits, dots, dashes and underscores. */
export const isId = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(v);
const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isWhole = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isType = (v: unknown): v is string => typeof v === 'string' && /^[EI][SN][TF][JP]$/.test(v);

/** The look's known fields only, so nothing extra a client sends is stored. */
function pickLook(look: CharacterLook): CharacterLook {
  const { skin, hair, hairStyle, eyes } = look;
  return {
    skin,
    hair,
    hairStyle,
    eyes,
    ...Object.fromEntries(GEAR_SLOTS.map((s) => [s, look[s]])),
  } as CharacterLook;
}

export function checkProfile(input: unknown): Checked<ProfileChange> {
  const b = asBody(input);
  const change: ProfileChange = {};
  if ('personality' in b) {
    const p = b['personality'];
    if (p === null) change.personality = null;
    else {
      const q = asBody(p);
      if (!isType(q['code']) || (q['closeCode'] !== null && !isType(q['closeCode']))) {
        return fail('That personality type is not valid.');
      }
      change.personality = { code: q['code'], closeCode: q['closeCode'] as string | null };
    }
  }
  if ('characterId' in b) {
    if (b['characterId'] !== null && !isId(b['characterId'])) return fail('Unknown character.');
    change.characterId = b['characterId'] as string | null;
  }
  if ('characterLook' in b) {
    if (b['characterLook'] !== null && !isCharacterLook(b['characterLook'])) {
      return fail('That look is not valid.');
    }
    change.characterLook = b['characterLook'] === null ? null : pickLook(b['characterLook']);
  }
  if ('onboarded' in b) {
    if (typeof b['onboarded'] !== 'boolean') return fail('Invalid request.');
    change.onboarded = b['onboarded'];
  }
  if ('dailyDone' in b) {
    const d = asBody(b['dailyDone']);
    // The day is the API's own; any date the browser sends is ignored.
    if (!isWhole(d['xp'], 0, MAX_DAILY_XP)) return fail('Invalid challenge.');
    change.dailyDone = { xp: d['xp'] };
  }
  if ('skipCompanyOnboarding' in b) {
    if (b['skipCompanyOnboarding'] !== true) return fail('Invalid request.');
    change.skipCompanyOnboarding = true;
  }
  if ('feedXp' in b) {
    const action = b['feedXp'];
    if (typeof action !== 'string' || !Object.hasOwn(FEED_XP, action)) {
      return fail('Unknown team-feed action.');
    }
    change.feedXp = action as keyof typeof FEED_XP;
  }
  return ok(change);
}

export function checkChoosePath(input: unknown): Checked<ChoosePath> {
  const b = asBody(input);
  return isId(b['pathId']) ? ok({ pathId: b['pathId'] }) : fail('Unknown career path.');
}

export function checkRequest(
  input: unknown
): Checked<{ courseId: string; reason: string; start: string }> {
  const b = asBody(input);
  if (!isId(b['courseId'])) return fail('Unknown course.');
  const reason = typeof b['reason'] === 'string' ? b['reason'].trim() : '';
  if (reason.length < 10 || reason.length > 1000) {
    return fail('Say in a sentence why you want this course (10 to 1000 characters).');
  }
  if (!isText(b['start'], 60)) return fail('Choose a preferred start.');
  return ok({ courseId: b['courseId'], reason, start: b['start'].trim() });
}

/** The first bytes each certificate type starts with, so a renamed file can't pass as one. */
const SIGNATURES: Record<string, number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

/** A link a learner sends as proof: http(s) only. */
function checkLink(value: unknown): Checked<string> {
  const url = typeof value === 'string' ? value.trim() : '';
  let protocol = '';
  try {
    protocol = new URL(url).protocol;
  } catch {
    // not a URL
  }
  if (url.length > 2000 || (protocol !== 'https:' && protocol !== 'http:')) {
    return fail('Use the full link, starting with https://');
  }
  return ok(url);
}

/** An uploaded file as base64, checked against its type's first bytes and the size limit. */
function checkFile(
  b: Body,
  types: string[],
  what: string,
  wrongType: string
): Checked<{ name: string; type: string; data: Buffer }> {
  const type = b['type'];
  if (typeof type !== 'string' || !types.includes(type)) return fail(wrongType);
  if (!isText(b['name'], 255)) return fail(`The ${what} needs a file name.`);
  const base64 = typeof b['base64'] === 'string' ? b['base64'] : '';
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return fail('That file could not be read.');
  const data = Buffer.from(base64, 'base64');
  if (data.length === 0) return fail('That file is empty.');
  if (data.length > MAX_CERTIFICATE_BYTES) return fail(`The ${what} must be 1 MB or smaller.`);
  if (!SIGNATURES[type].every((byte, i) => data[i] === byte)) {
    return fail(`That file is not the ${type.split('/')[1].toUpperCase()} it says it is.`);
  }
  return ok({ name: b['name'].trim().replace(/[^\w.\- ()]/g, '_'), type, data });
}

/** Proof for a step, as stored, with the screenshot's bytes when there is one. */
export interface CheckedStepProof {
  stepId: string;
  proof: StepProof;
  file: Buffer | null;
}

/** Proof for every step of `steps`, in their order: each of the kind its step asks for. */
export function checkOnboardingProof(
  input: unknown,
  steps: readonly OnboardingStep[]
): Checked<CheckedStepProof[]> {
  const list = asBody(input)['steps'];
  const sent = new Map<string, Body>();
  for (const raw of Array.isArray(list) ? list : []) {
    const b = asBody(raw);
    if (typeof b['stepId'] === 'string') sent.set(b['stepId'], b);
  }
  const proofs: CheckedStepProof[] = [];
  for (const step of steps) {
    const b = sent.get(step.id);
    if (!b) return fail(`Add proof for “${step.title}”.`);
    if (b['kind'] !== step.proof) return fail(`“${step.title}” needs a ${step.proof}.`);
    if (step.proof === 'confirm') {
      proofs.push({ stepId: step.id, proof: { kind: 'confirm' }, file: null });
    } else if (step.proof === 'link') {
      const url = checkLink(b['url']);
      if (!url.ok) return fail(`${step.title}: ${url.error}`);
      proofs.push({ stepId: step.id, proof: { kind: 'link', url: url.value }, file: null });
    } else {
      const file = checkFile(
        b,
        SCREENSHOT_TYPES,
        'screenshot',
        'Upload the screenshot as a PNG or JPEG.'
      );
      if (!file.ok) return fail(`${step.title}: ${file.error}`);
      const { name, type, data } = file.value;
      proofs.push({ stepId: step.id, proof: { kind: 'screenshot', name, type }, file: data });
    }
  }
  return ok(proofs);
}

/** A completion's proof, and the decoded certificate file when there is one. */
export function checkProof(
  input: unknown
): Checked<{ proof: NewCompletionProof; file: Buffer | null }> {
  const b = asBody(input);
  if (b['kind'] === 'link') {
    const url = checkLink(b['url']);
    return url.ok ? ok({ proof: { kind: 'link', url: url.value }, file: null }) : url;
  }
  if (b['kind'] === 'file') {
    const file = checkFile(
      b,
      CERTIFICATE_TYPES,
      'certificate',
      'Upload the certificate as a PDF, PNG or JPEG.'
    );
    if (!file.ok) return file;
    const { name, type, data } = file.value;
    return ok({ proof: { kind: 'file', name, type, base64: '' }, file: data });
  }
  return fail('Add a link or upload your certificate.');
}

/**
 * An admin's note, trimmed, 500 characters at most. `required` is the message for a missing one,
 * or false when it's optional.
 */
export function checkNote(input: unknown, required: string | false): Checked<string> {
  const raw = asBody(input)['note'];
  const note = typeof raw === 'string' ? raw.trim() : '';
  if (note.length > 500) return fail('Keep the note to 500 characters.');
  if (required && !note) return fail(required);
  return ok(note);
}

/** Path ids fit the 64 characters their columns hold. */
export const isPathId = (v: unknown): v is string => isId(v) && v.length <= 64;
const isRungIndex = (v: unknown): v is number => isWhole(v, 0, MAX_RUNGS - 1);
/** A finished rung's scene: `<path id>:<rung index>`. */
const isRungKey = (v: unknown): v is string => {
  if (typeof v !== 'string') return false;
  const at = v.lastIndexOf(':');
  return isPathId(v.slice(0, at)) && /^\d+$/.test(v.slice(at + 1)) && isRungIndex(+v.slice(at + 1));
};

export function checkScenePlayed(input: unknown): Checked<ScenePlayed> {
  const b = asBody(input);
  const { kind, key, queueRung } = b;
  if (kind === 'course' && isId(key)) {
    if (queueRung === undefined) return ok({ kind, key });
    if (isRungKey(queueRung)) return ok({ kind, key, queueRung });
  }
  // Only a course's scene can queue its rung's.
  if (kind === 'rung' && isRungKey(key) && queueRung === undefined) return ok({ kind, key });
  return fail('Invalid scene.');
}

export function checkFoldedRungs(input: unknown): Checked<FoldedRungs> {
  const { rungs } = asBody(input);
  if (!Array.isArray(rungs) || rungs.length > MAX_RUNGS || !rungs.every(isRungIndex)) {
    return fail('Invalid folds.');
  }
  return ok({ rungs: [...new Set(rungs)].sort((a, b) => a - b) });
}
