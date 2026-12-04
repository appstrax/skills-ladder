import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as common from '@zxcvbn-ts/language-common';
import * as english from '@zxcvbn-ts/language-en';

/** zxcvbn scores 0 (guessable in a handful of tries) to 4 (very unguessable). 3 is "strong". */
export type PasswordScore = 0 | 1 | 2 | 3 | 4;

/** The lowest score a password may have to be accepted. */
export const MIN_PASSWORD_SCORE: PasswordScore = 3;

// Built on first use so that merely importing this file adds nothing to startup.
let checker: ZxcvbnFactory | undefined;
const getChecker = (): ZxcvbnFactory =>
  (checker ??= new ZxcvbnFactory({
    translations: english.translations,
    graphs: common.adjacencyGraphs,
    dictionary: { ...common.dictionary, ...english.dictionary },
  }));

/** zxcvbn gets slow on very long input and gains nothing from it, so only the start is scored. */
const SCORED_CHARACTERS = 100;

/**
 * How hard the password is to guess, from the patterns attackers actually try: common passwords,
 * names, words, keyboard walks, repeats, sequences, dates and l33t substitutions. `userInputs`
 * (the person's own name, email and so on) count as guessable words. Length alone does not make
 * a password strong: "passwordpassword" scores low, a short random one scores high.
 */
export function passwordScore(password: string, userInputs: string[] = []): PasswordScore {
  if (password.length === 0) return 0;
  const inputs = userInputs.filter((value) => value.length >= 3);
  return getChecker().check(password.slice(0, SCORED_CHARACTERS), inputs).score;
}
