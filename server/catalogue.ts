import {
  type Catalogue,
  type CatalogueCourse,
  type CourseCategory,
  type CourseInput,
  type OnboardingCourse,
  type OnboardingStep,
  type StoredLadder,
} from '@shared/catalogue';
import {
  SEED_CATEGORIES,
  SEED_COURSES,
  SEED_LADDERS,
  SEED_ONBOARDING,
  slug,
} from '@shared/seed-catalogue';

import { query, transaction, type Tx } from './db';

// The course catalogue and the career path ladders. Ladders are saved whole: an admin's edit
// replaces the path's rungs, courses and stages in one transaction.

interface CourseRow {
  id: string;
  title: string;
  category_id: string;
  weight: number;
  provider: string;
  link: string;
  description: string;
  price: number;
  hours: string;
  lessons: number;
  certificate: number;
  archived: number;
}

function toCourse(r: CourseRow): CatalogueCourse {
  return {
    id: r.id,
    title: r.title,
    categoryId: r.category_id,
    weight: Number(r.weight),
    provider: r.provider,
    link: r.link,
    description: r.description,
    price: Number(r.price),
    hours: r.hours,
    lessons: Number(r.lessons),
    certificate: !!r.certificate,
    archived: !!r.archived,
  };
}

interface OnboardingRow {
  id: string;
  title: string;
  icon: OnboardingCourse['icon'];
  summary: string;
  minutes: number;
  steps: unknown;
  archived: number;
}

const ONBOARDING_SELECT = `SELECT id, title, icon, summary, minutes, steps, archived
  FROM onboarding_courses`;

const parseList = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : typeof value === 'string' ? JSON.parse(value) : [];

function toOnboarding(r: OnboardingRow): OnboardingCourse {
  return {
    id: r.id,
    title: r.title,
    icon: r.icon,
    summary: r.summary,
    minutes: Number(r.minutes),
    steps: parseList<OnboardingStep>(r.steps),
    archived: !!r.archived,
  };
}

export async function readCatalogue(): Promise<Catalogue> {
  const [categories, courses, paths, pathCategories, rungs, rungCourses, milestones, onboarding] =
    await Promise.all([
      query<CourseCategory>('SELECT id, name FROM course_categories ORDER BY name'),
      query<CourseRow>('SELECT * FROM courses ORDER BY created_at, id'),
      query<{
        id: string;
        name: string;
        short: string;
        icon: StoredLadder['icon'];
        blurb: string;
        roles: unknown;
        people: unknown;
        version: number;
      }>(
        'SELECT id, name, short, icon, blurb, roles, people, version FROM career_paths ORDER BY position'
      ),
      query<{ path_id: string; category_id: string }>(
        'SELECT path_id, category_id FROM path_categories ORDER BY category_id'
      ),
      query<{ path_id: string; position: number; name: string; tagline: string }>(
        'SELECT path_id, position, name, tagline FROM path_rungs ORDER BY path_id, position'
      ),
      query<{ path_id: string; rung_position: number; course_id: string }>(
        `SELECT path_id, rung_position, course_id FROM path_rung_courses
          ORDER BY path_id, rung_position, sort`
      ),
      query<{ id: string; path_id: string; title: string; after_rung: number; xp: number }>(
        'SELECT id, path_id, title, after_rung, xp FROM path_milestones ORDER BY after_rung, id'
      ),
      query<OnboardingRow>(`${ONBOARDING_SELECT} ORDER BY position`),
    ]);
  return {
    categories: categories.map((c) => ({ id: c.id, name: c.name })),
    courses: courses.map(toCourse),
    paths: paths.map((p) => ({
      id: p.id,
      name: p.name,
      short: p.short,
      icon: p.icon,
      blurb: p.blurb,
      roles: parseList<string>(p.roles),
      people: parseList<string[]>(p.people),
      version: Number(p.version),
      categoryIds: pathCategories.filter((c) => c.path_id === p.id).map((c) => c.category_id),
      rungs: rungs
        .filter((r) => r.path_id === p.id)
        .map((r) => ({
          name: r.name,
          tagline: r.tagline,
          courseIds: rungCourses
            .filter((c) => c.path_id === p.id && Number(c.rung_position) === Number(r.position))
            .map((c) => c.course_id),
        })),
      milestones: milestones
        .filter((m) => m.path_id === p.id)
        .map((m) => ({
          id: m.id,
          title: m.title,
          afterRung: Number(m.after_rung),
          xp: Number(m.xp),
        })),
    })),
    onboarding: onboarding.map(toOnboarding),
  };
}

export async function findCourse(id: string): Promise<CatalogueCourse | null> {
  const rows = await query<CourseRow>('SELECT * FROM courses WHERE id = ?', [id]);
  return rows[0] ? toCourse(rows[0]) : null;
}

export async function findPath(id: string): Promise<StoredLadder | null> {
  return (await readCatalogue()).paths.find((p) => p.id === id) ?? null;
}

// ---- writing --------------------------------------------------------------------------------

const courseValues = (c: CourseInput) => [
  c.title,
  c.categoryId,
  c.weight,
  c.provider,
  c.link,
  c.description,
  c.price,
  c.hours,
  c.lessons,
  c.certificate ? 1 : 0,
];

async function insertCourse(tx: Tx, id: string, c: CourseInput, archived = false) {
  await tx.execute(
    `INSERT INTO courses (id, title, category_id, weight, provider, link, description, price,
                          hours, lessons, certificate, archived)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ...courseValues(c), archived ? 1 : 0]
  );
}

/** A category id that's free: readable from the name when possible. */
async function freeCategoryId(tx: Tx, name: string): Promise<string> {
  const base = slug(name) || 'category';
  const [rows] = (await tx.execute('SELECT id FROM course_categories WHERE id LIKE ?', [
    `${base}%`,
  ])) as unknown as [{ id: string }[]];
  const taken = new Set(rows.map((r) => r.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Adds a category, or returns the existing one with the same name (ignoring case). */
export async function addCategory(name: string): Promise<CourseCategory> {
  return transaction(async (tx) => {
    const [existing] = (await tx.execute(
      'SELECT id, name FROM course_categories WHERE LOWER(name) = LOWER(?) FOR UPDATE',
      [name]
    )) as unknown as [CourseCategory[]];
    if (existing[0]) return { id: existing[0].id, name: existing[0].name };
    const id = await freeCategoryId(tx, name);
    await tx.execute('INSERT INTO course_categories (id, name) VALUES (?, ?)', [id, name]);
    return { id, name };
  });
}

export async function categoryExists(id: string): Promise<boolean> {
  return (await query('SELECT id FROM course_categories WHERE id = ?', [id])).length > 0;
}

/** Adds a course and returns it. */
export async function addCourse(input: CourseInput): Promise<CatalogueCourse> {
  const id = `course-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await transaction((tx) => insertCourse(tx, id, input));
  return (await findCourse(id))!;
}

/** Changes a course everywhere it's used. False when there's no such course. */
export async function updateCourse(id: string, input: CourseInput): Promise<boolean> {
  const result = (await query(
    `UPDATE courses SET title = ?, category_id = ?, weight = ?, provider = ?, link = ?,
            description = ?, price = ?, hours = ?, lessons = ?, certificate = ?
      WHERE id = ?`,
    [...courseValues(input), id]
  )) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}

/** Archived courses leave the catalogue and pickers but stay on paths that use them. */
export async function setArchived(id: string, archived: boolean): Promise<boolean> {
  const result = (await query('UPDATE courses SET archived = ? WHERE id = ?', [
    archived ? 1 : 0,
    id,
  ])) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}

async function writeLadder(tx: Tx, ladder: StoredLadder): Promise<void> {
  // Children first; the path row itself stays, so its id and position are kept.
  for (const table of ['path_rung_courses', 'path_rungs', 'path_milestones', 'path_categories']) {
    await tx.execute(`DELETE FROM ${table} WHERE path_id = ?`, [ladder.id]);
  }
  for (const id of ladder.categoryIds) {
    await tx.execute('INSERT INTO path_categories (path_id, category_id) VALUES (?, ?)', [
      ladder.id,
      id,
    ]);
  }
  for (const [ri, rung] of ladder.rungs.entries()) {
    await tx.execute(
      'INSERT INTO path_rungs (path_id, position, name, tagline) VALUES (?, ?, ?, ?)',
      [ladder.id, ri, rung.name, rung.tagline]
    );
    for (const [ci, courseId] of rung.courseIds.entries()) {
      await tx.execute(
        'INSERT INTO path_rung_courses (path_id, rung_position, sort, course_id) VALUES (?, ?, ?, ?)',
        [ladder.id, ri, ci, courseId]
      );
    }
  }
  for (const m of ladder.milestones) {
    await tx.execute(
      'INSERT INTO path_milestones (id, path_id, title, after_rung, xp) VALUES (?, ?, ?, ?, ?)',
      [m.id, ladder.id, m.title, m.afterRung, m.xp]
    );
  }
  // Colleagues placeholder: one list per rung, so it follows added and removed rungs.
  const people = ladder.rungs.map((_, i) => ladder.people[i] ?? []);
  await tx.execute('UPDATE career_paths SET people = ? WHERE id = ?', [
    JSON.stringify(people),
    ladder.id,
  ]);
}

/**
 * Replaces a path's rungs, courses, stages and categories. The ladder was checked already
 * (`checkLadder`). False when there's no such path.
 */
/**
 * Replaces a path's ladder, if it was made from the version saved now. `stale` means someone
 * saved the path since, and nothing was written.
 */
export async function saveLadder(ladder: StoredLadder): Promise<'saved' | 'missing' | 'stale'> {
  return transaction(async (tx) => {
    const [rows] = (await tx.execute('SELECT version FROM career_paths WHERE id = ? FOR UPDATE', [
      ladder.id,
    ])) as unknown as [{ version: number }[]];
    if (!rows[0]) return 'missing';
    if (Number(rows[0].version) !== ladder.version) return 'stale';
    await writeLadder(tx, ladder);
    await tx.execute('UPDATE career_paths SET version = version + 1 WHERE id = ?', [ladder.id]);
    return 'saved';
  });
}

/** Fills an empty catalogue with the default courses and ladders. Returns whether it did. */
export async function seedCatalogue(): Promise<boolean> {
  return transaction(async (tx) => {
    const [existing] = (await tx.execute(
      'SELECT id FROM career_paths LIMIT 1 FOR UPDATE'
    )) as unknown as [unknown[]];
    if (existing.length) return false;
    for (const c of SEED_CATEGORIES) {
      await tx.execute('INSERT IGNORE INTO course_categories (id, name) VALUES (?, ?)', [
        c.id,
        c.name,
      ]);
    }
    for (const { id, archived, ...course } of SEED_COURSES) {
      await insertCourse(tx, id, course, archived);
    }
    for (const [position, ladder] of SEED_LADDERS.entries()) {
      await tx.execute(
        `INSERT INTO career_paths (id, position, name, short, icon, blurb, roles, people)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ladder.id,
          position,
          ladder.name,
          ladder.short,
          ladder.icon,
          ladder.blurb,
          JSON.stringify(ladder.roles),
          JSON.stringify(ladder.people),
        ]
      );
      await writeLadder(tx, ladder);
    }
    return true;
  });
}

// ---- company onboarding courses -------------------------------------------------------------

/** Ids of the onboarding courses learners do now: archived ones no longer count. */
export async function activeOnboardingIds(tx?: Tx): Promise<string[]> {
  const sql = 'SELECT id FROM onboarding_courses WHERE archived = 0 ORDER BY position';
  const rows = tx
    ? ((await tx.execute(sql)) as unknown as [{ id: string }[]])[0]
    : await query<{ id: string }>(sql);
  return rows.map((r) => r.id);
}

export async function findOnboarding(id: string): Promise<OnboardingCourse | null> {
  const rows = await query<OnboardingRow>(`${ONBOARDING_SELECT} WHERE id = ?`, [id]);
  return rows[0] ? toOnboarding(rows[0]) : null;
}

/** An onboarding course as saved: every step has its id (see `checkOnboardingInput`). */
export type OnboardingCourseFields = Omit<OnboardingCourse, 'id' | 'archived'>;

const onboardingValues = (c: OnboardingCourseFields) => [
  c.title,
  c.icon,
  c.summary,
  c.minutes,
  JSON.stringify(c.steps),
];

async function insertOnboarding(
  tx: Tx,
  id: string,
  c: OnboardingCourseFields,
  archived = false
): Promise<void> {
  // New courses go last. The row lock on the table's end keeps two adds from sharing a place.
  await tx.execute(
    `INSERT INTO onboarding_courses (id, position, title, icon, summary, minutes, steps, archived)
     SELECT ?, COALESCE(MAX(position) + 1, 0), ?, ?, ?, ?, ?, ? FROM onboarding_courses`,
    [id, ...onboardingValues(c), archived ? 1 : 0]
  );
}

/** Adds an onboarding course at the end and returns it. */
export async function addOnboardingCourse(
  input: OnboardingCourseFields
): Promise<OnboardingCourse> {
  const id = `onboarding-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await transaction((tx) => insertOnboarding(tx, id, input));
  return (await findOnboarding(id))!;
}

/** False when there's no such course. */
export async function updateOnboardingCourse(
  id: string,
  input: OnboardingCourseFields
): Promise<boolean> {
  const result = (await query(
    `UPDATE onboarding_courses SET title = ?, icon = ?, summary = ?, minutes = ?, steps = ?
      WHERE id = ?`,
    [...onboardingValues(input), id]
  )) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}

/** Archived courses leave onboarding; learners keep what they earned from them. */
export async function setOnboardingArchived(id: string, archived: boolean): Promise<boolean> {
  const result = (await query('UPDATE onboarding_courses SET archived = ? WHERE id = ?', [
    archived ? 1 : 0,
    id,
  ])) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}

/** Fills an empty onboarding table with the default courses. Returns whether it did. */
export async function seedOnboarding(): Promise<boolean> {
  return transaction(async (tx) => {
    const [existing] = (await tx.execute(
      'SELECT id FROM onboarding_courses LIMIT 1 FOR UPDATE'
    )) as unknown as [unknown[]];
    if (existing.length) return false;
    for (const { id, archived, ...course } of SEED_ONBOARDING) {
      await insertOnboarding(tx, id, course, archived);
    }
    return true;
  });
}
