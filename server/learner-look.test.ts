import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { STARTING_LOOK } from '@shared/character-look';

import { readLook } from './learners';

describe('readLook', () => {
  it('returns a look the driver already parsed, or one left as JSON text', () => {
    assert.deepEqual(readLook(STARTING_LOOK), STARTING_LOOK);
    assert.deepEqual(readLook(JSON.stringify(STARTING_LOOK)), STARTING_LOOK);
  });

  it('gives null for nothing, corrupt text, or a look with unknown values', () => {
    assert.equal(readLook(null), null);
    assert.equal(readLook(undefined), null);
    assert.equal(readLook('{not json'), null);
    assert.equal(readLook(JSON.stringify({ ...STARTING_LOOK, hat: 'tinfoil' })), null);
  });
});
