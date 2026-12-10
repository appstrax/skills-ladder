/** A longer read on each of the sixteen types, written for this app. */
export interface PersonalityProfile {
  about: string;
  /** How this type tends to work. */
  atWork: string[];
  /** What to keep an eye on. */
  watchFor: string[];
}

export const PERSONALITY_PROFILES: Record<string, PersonalityProfile> = {
  INTJ: {
    about:
      'You think in systems and long timelines. You like to understand how everything fits together, then build a plan that holds up.',
    atWork: [
      'Set a direction and work backwards from it',
      'Spot weak points in a plan early',
      'Prefer deep, uninterrupted focus to constant meetings',
    ],
    watchFor: [
      'You can seem distant or blunt when you are focused',
      'You may find it hard to wait for others to catch up to your plan',
    ],
  },
  INTP: {
    about:
      'You are driven to understand how things really work. You enjoy taking a problem apart and following an idea wherever it leads.',
    atWork: [
      'Dig for the root cause, not the quick patch',
      'Enjoy puzzles that need original thinking',
      'Question assumptions, including your own',
    ],
    watchFor: [
      'You can stay in analysis after the answer is good enough',
      'Deadlines and follow-up can slip',
    ],
  },
  ENTJ: {
    about:
      'You like to take charge, set clear goals and get people moving toward them. You are comfortable making the hard call.',
    atWork: [
      'Turn a vague goal into a plan with owners',
      'Make decisions quickly and stand behind them',
      'Push for efficiency',
    ],
    watchFor: [
      'You can talk over quieter voices',
      'You may undervalue how people feel about a change',
    ],
  },
  ENTP: {
    about:
      'You love ideas and a good debate. You spot possibilities other people miss and enjoy testing them.',
    atWork: [
      'Find unexpected angles on a problem',
      'Think well out loud with others',
      'Enjoy variety and new challenges',
    ],
    watchFor: [
      'You can lose interest once the exciting part is done',
      'Arguing for the fun of it can wear on a team',
    ],
  },
  INFJ: {
    about:
      'You read people and patterns, and you want your work to mean something. You are quietly determined.',
    atWork: [
      'Sense what a teammate needs before they say it',
      'Hold a long-term vision for a team or product',
      'Build a few deep working relationships',
    ],
    watchFor: [
      'You can take on too much without saying so',
      'Disagreements may build up before you voice them',
    ],
  },
  INFP: {
    about:
      'You are guided by your values and curious about people’s stories. You do your best work when it matters to you.',
    atWork: [
      'Bring care and honesty to a team',
      'Notice when something feels off ethically',
      'Do well on creative, open-ended tasks',
    ],
    watchFor: ['Criticism can feel personal', 'Tasks that feel meaningless can pile up'],
  },
  ENFJ: {
    about: 'You bring people together. You see potential in others and enjoy helping it grow.',
    atWork: [
      'Keep a room organised and everyone included',
      'Give feedback that encourages',
      'Connect each person’s goals to the team’s',
    ],
    watchFor: [
      'You can put other people’s needs ahead of your own',
      'You may avoid conflict to keep the peace',
    ],
  },
  ENFP: {
    about: 'You are enthusiastic and curious, and you bring energy to new ideas and new people.',
    atWork: [
      'Spark ideas and rally people around them',
      'Connect easily with all kinds of people',
      'Adapt fast when plans change',
    ],
    watchFor: ['You may start more than you finish', 'Routine admin work can drain you'],
  },
  ISTJ: {
    about:
      'You are dependable and thorough. You value facts, clear rules and doing what you said you would do.',
    atWork: [
      'Keep work accurate and on schedule',
      'Follow a process and improve it carefully',
      'Remember the details others forget',
    ],
    watchFor: [
      'You can resist change without a clear reason',
      'You may not say when you are overloaded',
    ],
  },
  ISFJ: {
    about:
      'You are warm, observant and steady. You notice what people need and quietly make sure it gets done.',
    atWork: [
      'Remember what matters to each person',
      'Keep things running smoothly in the background',
      'Stay patient and loyal under pressure',
    ],
    watchFor: ['You may not ask for credit or for help', 'Sudden change can feel stressful'],
  },
  ESTJ: {
    about:
      'You organise people and work so things get done properly and on time. You respect clear standards.',
    atWork: [
      'Set up structure, roles and schedules',
      'Hold yourself and others to commitments',
      'Make practical decisions fast',
    ],
    watchFor: [
      'You can be rigid when a new approach would help',
      'You may come across as too direct',
    ],
  },
  ESFJ: {
    about:
      'You are sociable and caring, and you pay close attention to how a group is doing. You like people to feel supported.',
    atWork: [
      'Notice who is struggling and step in',
      'Build a friendly, cooperative team',
      'Follow through on what you promise',
    ],
    watchFor: [
      'Conflict and criticism can sting',
      'You may put the group’s approval ahead of your own view',
    ],
  },
  ISTP: {
    about:
      'You are calm, practical and hands-on. You like to work out how things function by trying them.',
    atWork: [
      'Stay cool in a crisis and fix the problem',
      'Learn by doing and experimenting',
      'Prefer action to long discussions',
    ],
    watchFor: [
      'You can be hard to read or slow to share your plans',
      'Long-term planning may get less of your attention',
    ],
  },
  ISFP: {
    about:
      'You are gentle, observant and creative. You care about craft and about living by your own values.',
    atWork: [
      'Make things that look and feel good to use',
      'Adapt quietly to what is needed',
      'Work well one-on-one',
    ],
    watchFor: ['You may avoid conflict until it is big', 'You can undersell your own work'],
  },
  ESTP: {
    about:
      'You are energetic and action-first. You read a situation fast and enjoy being in the thick of it.',
    atWork: [
      'Act quickly when something breaks',
      'Negotiate and persuade on the spot',
      'Stay practical and realistic',
    ],
    watchFor: ['You can skip planning and long-term effects', 'Slow, repetitive work may bore you'],
  },
  ESFP: {
    about:
      'You are lively and generous, and you make things fun. You enjoy people and the present moment.',
    atWork: [
      'Bring energy to a team or a demo',
      'Read the room and put people at ease',
      'Learn by trying and sharing',
    ],
    watchFor: [
      'You may avoid dry planning and deadlines',
      'Difficult conversations can get put off',
    ],
  },
};

/** A longer, separate take on a type, on a site that is not part of this app. */
export function furtherReadingUrl(code: string): string {
  return `https://www.16personalities.com/${code.toLowerCase()}-personality`;
}
