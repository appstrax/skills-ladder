import { MIN_PASSWORD_SCORE } from '@shared/password-strength';
import { describe, expect, it } from 'vitest';

import { passwordLevel } from './password-level';

describe('passwordLevel', () => {
  it('is 0 for an empty password', () => {
    expect(passwordLevel('')).toBe(0);
  });

  it('is at least 1 for any text', () => {
    expect(passwordLevel('a')).toBe(1);
  });

  it('is low for long but predictable passwords, so length alone does not fill the bar', () => {
    expect(passwordLevel('aaaaaaaaaaaaaaaaaaaaaaaa')).toBeLessThan(MIN_PASSWORD_SCORE);
    expect(passwordLevel('passwordpassword')).toBeLessThan(MIN_PASSWORD_SCORE);
  });

  it('is high for a short random password', () => {
    expect(passwordLevel('x7#Qm2!vLp9z')).toBeGreaterThanOrEqual(MIN_PASSWORD_SCORE);
  });

  it('reaches 4 for a long random password', () => {
    expect(passwordLevel('x7#Qm2!vLp9zAbCdEf12')).toBe(4);
  });

  it('drops when the password is built from the person\'s own details', () => {
    const password = 'janedoe1990!';
    expect(passwordLevel(password, ['jane', 'doe'])).toBeLessThan(passwordLevel(password));
  });
});
