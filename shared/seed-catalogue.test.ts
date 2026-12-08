import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_WEIGHT, MIN_WEIGHT } from './catalogue';
import { SEED_CATEGORIES, SEED_COURSES, SEED_LADDERS } from './seed-catalogue';

describe('seed catalogue', () => {
  it('has 25 courses with unique ids, five per path', () => {
    assert.equal(SEED_COURSES.length, 25);
    assert.equal(new Set(SEED_COURSES.map((c) => c.id)).size, 25);
    assert.equal(SEED_LADDERS.length, 5);
    for (const path of SEED_LADDERS) {
      assert.equal(path.rungs.flatMap((r) => r.courseIds).length, 5, path.id);
    }
    // Every course is on exactly one path.
    const placed = SEED_LADDERS.flatMap((p) => p.rungs.flatMap((r) => r.courseIds)).sort();
    assert.deepEqual(placed, SEED_COURSES.map((c) => c.id).sort());
  });

  it('gives every path Foundation, Junior, Intermediate and Senior, with 2, 1, 1 and 1 courses', () => {
    for (const path of SEED_LADDERS) {
      assert.deepEqual(
        path.rungs.map((r) => [r.name, r.courseIds.length]),
        [
          ['Foundation', 2],
          ['Junior', 1],
          ['Intermediate', 1],
          ['Senior', 1],
        ],
        path.id
      );
      assert.equal(path.people.length, path.rungs.length);
    }
  });

  it('seeds no career stages', () => {
    for (const path of SEED_LADDERS) assert.deepEqual(path.milestones, [], path.id);
  });

  it('only uses categories it seeds, and every category is used', () => {
    const ids = new Set(SEED_CATEGORIES.map((c) => c.id));
    for (const c of SEED_COURSES) assert.ok(ids.has(c.categoryId), c.id);
    for (const p of SEED_LADDERS) for (const id of p.categoryIds) assert.ok(ids.has(id), p.id);
    assert.deepEqual([...new Set(SEED_COURSES.map((c) => c.categoryId))].sort(), [...ids].sort());
  });

  it('has complete, valid course details', () => {
    for (const c of SEED_COURSES) {
      assert.ok(c.title && c.description && c.provider && c.hours, c.id);
      assert.ok(c.weight >= MIN_WEIGHT && c.weight <= MAX_WEIGHT, c.id);
      assert.ok(Number.isInteger(c.price) && c.price >= 0, c.id);
      assert.ok(Number.isInteger(c.lessons) && c.lessons >= 1, c.id);
      assert.ok(c.link === '' || /^https:\/\/\S+$/.test(c.link), c.id);
      assert.equal(c.archived, false);
    }
  });
});
