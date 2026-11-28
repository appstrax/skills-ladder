import { QuizQuestion } from '../models';

// Five-question starter test. Questions 1–4 each decide one scale (weight 2);
// question 5 nudges two scales (weight 1), which picks the close match.
export const PERSONALITY_QUIZ: QuizQuestion[] = [
  {
    prompt: 'A new project kicks off. You would rather…',
    options: [
      { label: 'Get everyone on a call and talk it through', scores: { E: 2 } },
      { label: 'Read the brief alone and come back with ideas', scores: { I: 2 } },
    ],
  },
  {
    prompt: 'When you pick up a new tool, you…',
    options: [
      { label: 'Follow the docs step by step', scores: { S: 2 } },
      { label: 'Skim, then experiment to see what it can do', scores: { N: 2 } },
    ],
  },
  {
    prompt: 'Two teammates disagree on an approach. You…',
    options: [
      { label: 'Compare the options on the facts', scores: { T: 2 } },
      { label: 'Find the option both of them can get behind', scores: { F: 2 } },
    ],
  },
  {
    prompt: 'Your ideal week is…',
    options: [
      { label: 'Planned out, with a checklist to tick off', scores: { J: 2 } },
      { label: 'Open, so you can chase whatever comes up', scores: { P: 2 } },
    ],
  },
  {
    prompt: 'In a co-op game, you are the one who…',
    options: [
      { label: 'Leads the raid', scores: { E: 1, J: 1 } },
      { label: 'Solves the puzzle', scores: { I: 1, N: 1 } },
      { label: 'Protects the party', scores: { S: 1, F: 1 } },
      { label: 'Scouts ahead', scores: { T: 1, P: 1 } },
    ],
  },
];
