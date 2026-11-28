import { PersonalityLetter, QuizQuestion } from '../models';

const SCALES: [PersonalityLetter, PersonalityLetter][] = [
  ['E', 'I'],
  ['S', 'N'],
  ['T', 'F'],
  ['J', 'P'],
];

export interface PersonalityResult {
  /** Four-letter type, e.g. INTJ. */
  code: string;
  /** Type with the closest-run scale flipped, or null when no scale was close. */
  closeCode: string | null;
}

/** Scores quiz answers (option index per question) into a personality type. */
export function scorePersonality(questions: QuizQuestion[], answers: number[]): PersonalityResult {
  const totals: Partial<Record<PersonalityLetter, number>> = {};
  questions.forEach((q, qi) => {
    const option = q.options[answers[qi]];
    if (!option) return;
    for (const [letter, weight] of Object.entries(option.scores)) {
      const key = letter as PersonalityLetter;
      totals[key] = (totals[key] ?? 0) + (weight ?? 0);
    }
  });

  let code = '';
  let closeIndex = -1;
  for (const [i, [a, b]] of SCALES.entries()) {
    const sa = totals[a] ?? 0;
    const sb = totals[b] ?? 0;
    code += sa >= sb ? a : b;
    // A margin of 1 means question 5 pulled against the main answer.
    if (closeIndex < 0 && Math.abs(sa - sb) <= 1) closeIndex = i;
  }

  if (closeIndex < 0) return { code, closeCode: null };
  const [a, b] = SCALES[closeIndex];
  const flipped = code[closeIndex] === a ? b : a;
  return {
    code,
    closeCode: code.slice(0, closeIndex) + flipped + code.slice(closeIndex + 1),
  };
}
