import { describe, expect, it } from 'vitest';

import { passwordLevel } from './password-level';

describe('passwordLevel', () => {
  it('is 0 for an empty password', () => {
    expect(passwordLevel('')).toBe(0);
  });

  it('is at least 1 for any text', () => {
    expect(passwordLevel('a')).toBe(1);
  });

  it('grows with length and variety', () => {
    expect(passwordLevel('abcdefgh')).toBeLessThan(passwordLevel('abcdefghijkl'));
    expect(passwordLevel('abcdefghijkl')).toBeLessThan(passwordLevel('x7#Qm2!vLp9zAbCdEf12'));
  });

  it('reaches 4 for a long mixed password', () => {
    expect(passwordLevel('x7#Qm2!vLp9zAbCdEf12')).toBe(4);
  });
});
