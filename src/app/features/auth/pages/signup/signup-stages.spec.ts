import { describe, expect, it } from 'vitest';

import { earliestErrorStage, stageHasErrors, stageOfField } from './signup-stages';

describe('signup stages', () => {
  it('maps each field to its stage', () => {
    expect(stageOfField('firstName')).toBe(0);
    expect(stageOfField('lastName')).toBe(0);
    expect(stageOfField('email')).toBe(1);
    expect(stageOfField('password')).toBe(2);
  });

  it('finds the earliest stage that has an error', () => {
    expect(earliestErrorStage({ password: 'x', lastName: 'y' })).toBe(0);
    expect(earliestErrorStage({ password: 'x' })).toBe(2);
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
