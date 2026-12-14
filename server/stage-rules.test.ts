import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { StoredLadder } from '@shared/catalogue';

import { stageStatus } from './stage-rules';

const LADDER = {
  id: 'cloud',
  rungs: [
    { name: 'Foundation', tagline: '', courseIds: ['a', 'b'] },
    { name: 'Junior', tagline: '', courseIds: ['c'] },
    { name: 'Senior', tagline: '', courseIds: ['d'] },
  ],
  milestones: [
    { id: 'cloud.stage-0', title: 'Cloud Associate', afterRung: 0, xp: 300 },
    { id: 'cloud.stage-1', title: 'Cloud Engineer', afterRung: 1, xp: 600 },
  ],
} as Pick<StoredLadder, 'id' | 'rungs' | 'milestones'>;

const COURSES = new Map([
  ['a', { title: 'A', archived: false }],
  ['b', { title: 'B', archived: false }],
  ['c', { title: 'C', archived: false }],
  ['d', { title: 'D', archived: false }],
]);

const status = (stageId: string, finished: string[], signedOff: string[] = [], courses = COURSES) =>
  stageStatus(LADDER, stageId, { courses, finished: new Set(finished), signedOff });

describe('stage status', () => {
  it('is ready once every course up to the stage is finished', () => {
    assert.equal(status('cloud.stage-0', ['a'])?.ready, false);
    const ready = status('cloud.stage-0', ['a', 'b']);
    assert.equal(ready?.ready, true);
    assert.equal(ready?.stage.title, 'Cloud Associate');
    assert.deepEqual(ready?.courses, [
      { id: 'a', title: 'A', finished: true },
      { id: 'b', title: 'B', finished: true },
    ]);
  });

  it('counts every rung up to and including the stage’s own', () => {
    assert.equal(status('cloud.stage-1', ['c'])?.ready, false);
    assert.equal(status('cloud.stage-1', ['a', 'b', 'c'])?.ready, true);
  });

  it('drops an archived course unless the learner finished it', () => {
    const archived = new Map(COURSES).set('b', { title: 'B', archived: true });
    const skipped = status('cloud.stage-0', ['a'], [], archived);
    assert.equal(skipped?.ready, true);
    assert.deepEqual(
      skipped?.courses.map((c) => c.id),
      ['a']
    );
    assert.deepEqual(
      status('cloud.stage-0', ['a', 'b'], [], archived)?.courses.map((c) => c.id),
      ['a', 'b']
    );
  });

  it('names the first earlier stage the learner doesn’t hold', () => {
    const done = ['a', 'b', 'c'];
    assert.equal(status('cloud.stage-0', done)?.waitingOn, null);
    assert.equal(status('cloud.stage-1', done)?.waitingOn, 'Cloud Associate');
    assert.equal(status('cloud.stage-1', done, ['cloud.stage-0'])?.waitingOn, null);
  });

  it('is null for a stage that isn’t on the path', () => {
    assert.equal(status('cloud.stage-9', ['a', 'b']), null);
  });
});
