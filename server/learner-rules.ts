import {
  CERTIFICATE_TYPES,
  MAX_CERTIFICATE_BYTES,
  MAX_COURSE_XP,
  MAX_DAILY_XP,
  type ChoosePath,
  type NewCompletionProof,
  type ProfileChange,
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
const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isType = (v: unknown): v is string => typeof v === 'string' && /^[EI][SN][TF][JP]$/.test(v);

/** A course as the learner names it when starting or requesting: title and XP. */
export function checkCourse(input: unknown): Checked<{ title: string; xp: number }> {
  const b = asBody(input);
  if (!isText(b['title'], 300)) return fail('The course needs a title.');
  if (!isWhole(b['xp'], 0, MAX_COURSE_XP)) return fail('The course XP is out of range.');
  return ok({ title: b['title'].trim(), xp: b['xp'] });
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
  if ('onboarded' in b) {
    if (typeof b['onboarded'] !== 'boolean') return fail('Invalid request.');
    change.onboarded = b['onboarded'];
  }
  if ('dailyDone' in b) {
    const d = asBody(b['dailyDone']);
    if (!isDay(d['on']) || !isWhole(d['xp'], 0, MAX_DAILY_XP)) return fail('Invalid challenge.');
    change.dailyDone = { on: d['on'], xp: d['xp'] };
  }
  if ('companyDone' in b) {
    const list = b['companyDone'];
    if (!Array.isArray(list) || list.length > 20 || !list.every(isId)) {
      return fail('Invalid onboarding courses.');
    }
    change.companyDone = list;
  }
  if ('addXp' in b) {
    if (!isWhole(b['addXp'], 1, 1000)) return fail('XP must be a whole number from 1 to 1000.');
    change.addXp = b['addXp'];
  }
  return ok(change);
}

export function checkChoosePath(input: unknown): Checked<ChoosePath> {
  const b = asBody(input);
  if (!isId(b['pathId'])) return fail('Unknown career path.');
  const seed = asBody(b['seed']);
  const entries = Object.entries(seed);
  if (entries.length > 200) return fail('Invalid starting progress.');
  const clean: ChoosePath['seed'] = {};
  for (const [id, raw] of entries) {
    const r = asBody(raw);
    const course = checkCourse(r);
    if (!isId(id) || !course.ok || !isWhole(r['progress'], 0, 100)) {
      return fail('Invalid starting progress.');
    }
    clean[id] = { ...course.value, progress: r['progress'] as number };
  }
  const signed = b['seedSignedOff'] ?? [];
  if (!Array.isArray(signed) || signed.length > 20 || !signed.every(isId)) {
    return fail('Invalid starting progress.');
  }
  return ok({ pathId: b['pathId'], seed: clean, seedSignedOff: signed });
}

export function checkRequest(
  input: unknown
): Checked<{ courseId: string; title: string; xp: number; reason: string; start: string }> {
  const b = asBody(input);
  if (!isId(b['courseId'])) return fail('Unknown course.');
  const course = checkCourse(b);
  if (!course.ok) return course;
  const reason = typeof b['reason'] === 'string' ? b['reason'].trim() : '';
  if (reason.length < 10 || reason.length > 1000) {
    return fail('Say in a sentence why you want this course (10 to 1000 characters).');
  }
  if (!isText(b['start'], 60)) return fail('Choose a preferred start.');
  return ok({ courseId: b['courseId'], ...course.value, reason, start: b['start'].trim() });
}

/** The first bytes each certificate type starts with, so a renamed file can't pass as one. */
const SIGNATURES: Record<string, number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

/** A completion's proof, and the decoded certificate file when there is one. */
export function checkProof(
  input: unknown
): Checked<{ proof: NewCompletionProof; file: Buffer | null }> {
  const b = asBody(input);
  if (b['kind'] === 'link') {
    const url = typeof b['url'] === 'string' ? b['url'].trim() : '';
    let protocol = '';
    try {
      protocol = new URL(url).protocol;
    } catch {
      // not a URL
    }
    if (url.length > 2000 || (protocol !== 'https:' && protocol !== 'http:')) {
      return fail('Use the full link, starting with https://');
    }
    return ok({ proof: { kind: 'link', url }, file: null });
  }
  if (b['kind'] === 'file') {
    const type = b['type'];
    if (typeof type !== 'string' || !CERTIFICATE_TYPES.includes(type)) {
      return fail('Upload the certificate as a PDF, PNG or JPEG.');
    }
    if (!isText(b['name'], 255)) return fail('The certificate needs a file name.');
    const base64 = typeof b['base64'] === 'string' ? b['base64'] : '';
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return fail('That file could not be read.');
    const data = Buffer.from(base64, 'base64');
    if (data.length === 0) return fail('That file is empty.');
    if (data.length > MAX_CERTIFICATE_BYTES)
      return fail('The certificate must be 1 MB or smaller.');
    if (!SIGNATURES[type].every((byte, i) => data[i] === byte)) {
      return fail('That file is not the PDF, PNG or JPEG it says it is.');
    }
    const name = b['name'].trim().replace(/[^\w.\- ()]/g, '_');
    return ok({ proof: { kind: 'file', name, type, base64: '' }, file: data });
  }
  return fail('Add a link or upload your certificate.');
}

/** An admin's note: optional unless `required`, trimmed, 500 characters at most. */
export function checkNote(input: unknown, required: boolean): Checked<string> {
  const raw = asBody(input)['note'];
  const note = typeof raw === 'string' ? raw.trim() : '';
  if (note.length > 500) return fail('Keep the note to 500 characters.');
  if (required && !note)
    return fail('Say what’s wrong, so the learner knows what to send instead.');
  return ok(note);
}
