import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  GENERIC_GADGETS,
  heldOptions,
  isCharacterLook,
  SIGNATURE_GADGETS,
  STARTING_LOOK,
} from './character-look';

describe('held gadgets', () => {
  it('gives every personality its own gadget first, then a shared one', () => {
    const own = Object.values(SIGNATURE_GADGETS).map((g) => g.id);
    assert.equal(own.length, 16);
    assert.equal(new Set(own).size, 16);
    for (const [code, gadget] of Object.entries(SIGNATURE_GADGETS)) {
      const [first, second] = heldOptions(code);
      assert.equal(first.id, gadget.id);
      assert.ok(GENERIC_GADGETS.some((g) => g.id === second.id));
    }
  });

  it('accepts a personality gadget or a shared one, and nothing else', () => {
    assert.ok(isCharacterLook({ ...STARTING_LOOK, held: 'rook' }));
    assert.ok(isCharacterLook({ ...STARTING_LOOK, held: 'laptop' }));
    assert.ok(!isCharacterLook({ ...STARTING_LOOK, held: 'sword' }));
  });
});
