import { describe, expect, it } from 'vitest';

import { LAST_STAGE, STAGES, earliestErrorStage, stageHasErrors } from './signup-stages';

describe('signup stages', () => {
  it('lists the stages in order and knows the last one', () => {
    expect(STAGES).toEqual([0, 1, 2, 3]);
    expect(LAST_STAGE).toBe(STAGES[STAGES.length - 1]);
  });

  it('finds the earliest stage that has an error', () => {
    expect(earliestErrorStage({ password: 'x', lastName: 'y' })).toBe(0);
    expect(earliestErrorStage({ password: 'x' })).toBe(2);
  });

  it('counts a username error as a name-stage error', () => {
    expect(stageHasErrors(0, { username: 'x' })).toBe(true);
    expect(earliestErrorStage({ username: 'x', email: 'y' })).toBe(0);
  });

  it('returns null when there are no errors', () => {
    expect(earliestErrorStage({})).toBeNull();
  });

  it('only reports errors for fields on the given stage', () => {
    expect(stageHasErrors(2, { email: 'x' })).toBe(false);
    expect(stageHasErrors(1, { email: 'x' })).toBe(true);
    expect(stageHasErrors(3, { firstName: 'x' })).toBe(false);
  });
});
