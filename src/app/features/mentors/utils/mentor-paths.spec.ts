import { describe, expect, it } from 'vitest';

import { MENTOR_PATH_IDS } from '@shared/mentor-rules';

import { SEED_LADDERS } from '../../../core/data/career-paths.data';

describe('mentor path ids', () => {
  it('match the career paths, so every path can have mentors and no made-up one can', () => {
    expect([...MENTOR_PATH_IDS].sort()).toEqual(SEED_LADDERS.map((l) => l.id).sort());
  });
});
