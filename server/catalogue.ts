import {
  courseXp,
  type Catalogue,
  type CatalogueCourse,
  type CourseCategory,
  type CourseInput,
  type StoredLadder,
} from '@shared/catalogue';
import { SEED_CATEGORIES, SEED_COURSES, SEED_LADDERS, slug } from '@shared/seed-catalogue';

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

const parseList = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : typeof value === 'string' ? JSON.parse(value) : [];

export async function readCatalogue(): Promise<Catalogue> {
  const [categories, courses, paths, pathCategories, rungs, rungCourses, milestones] =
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

// ---- placeholder progress -------------------------------------------------------------------

/** Share of rung 3 a new learner starts with, course by course. */
const RUNG3_START = [100, 100, 100, 100, 45, 10];

/**
 * Placeholder starting progress for a learner's first path, so a new path isn't empty: the
 * first two rungs finished and part of the third. Stages the seed alone reaches count as
 * signed off. Built here, never taken from the browser.
 */
export function startingProgress(
  ladder: StoredLadder,
  courses: Map<string, CatalogueCourse>
): {
  records: { courseId: string; title: string; xp: number; progress: number }[];
  reached: string[];
} {
  const records: { courseId: string; title: string; xp: number; progress: number }[] = [];
  const done = new Set<string>();
  ladder.rungs.slice(0, 3).forEach((rung, ri) =>
    rung.courseIds.forEach((courseId, ci) => {
      const course = courses.get(courseId);
      if (!course) return;
      const progress = ri < 2 ? 100 : (RUNG3_START[ci] ?? 0);
      if (!progress) return;
      records.push({ courseId, title: course.title, xp: courseXp(course.weight), progress });
      if (progress === 100) done.add(courseId);
    })
  );
  const reached = ladder.milestones
    .filter((m) =>
      ladder.rungs
        .slice(0, m.afterRung + 1)
        .every((r) => r.courseIds.every((id) => done.has(id) || courses.get(id)?.archived))
    )
    .map((m) => m.id);
  return { records, reached };
}
