/** One of the four personality scales, written as the letter pair it scores. */
export type PersonalityLetter = 'E' | 'I' | 'S' | 'N' | 'T' | 'F' | 'J' | 'P';

/** Head piece drawn on top of a character's sprite. */
export type Headgear =
  | 'hair'
  | 'long'
  | 'spiky'
  | 'hood'
  | 'helmet'
  | 'wizard'
  | 'cap'
  | 'headset'
  | 'crown'
  | 'goggles'
  | 'bandana';

export interface SpritePalette {
  skin: string;
  hair: string;
  outfit: string;
  accent: string;
}

export interface Character {
  id: string;
  /** Four-letter personality type, e.g. INTJ. */
  code: string;
  name: string;
  /** One line on how this character plays. */
  tagline: string;
  strengths: [string, string, string];
  /** Career path ids this character's strengths suit best. */
  suits: string[];
  headgear: Headgear;
  palette: SpritePalette;
}

export interface QuizOption {
  label: string;
  /** Letters this answer scores, with weights. */
  scores: Partial<Record<PersonalityLetter, number>>;
}

export interface QuizQuestion {
  prompt: string;
  options: QuizOption[];
}
