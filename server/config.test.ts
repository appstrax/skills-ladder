import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeOrigin } from './config';

describe('normalizeOrigin', () => {
  it('reads a bare host as https', () => {
    assert.equal(
      normalizeOrigin('skills-ladder-uzpc.codecapsules.co.za'),
      'https://skills-ladder-uzpc.codecapsules.co.za',
    );
  });

  it('keeps an explicit scheme and drops a trailing slash', () => {
    assert.equal(normalizeOrigin('http://localhost:4200/'), 'http://localhost:4200');
  });
});
