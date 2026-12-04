import { passwordScore } from '@shared/password-strength';

export type Level = 0 | 1 | 2 | 3 | 4;

/**
 * Password "power" from 0 (empty) to 4, taken from the same strength score that
 * `validatePassword` uses, so the bar and the form agree: level 3 or more is accepted. Display and
 * game perks only. `userInputs` are the person's own details, which make a password weaker.
 */
export function passwordLevel(password: string, userInputs: string[] = []): Level {
  if (password.length === 0) return 0;
  return Math.max(1, passwordScore(password, userInputs)) as Level;
}
