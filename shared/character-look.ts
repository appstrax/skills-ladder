// How a learner dresses their character. Shared so the browser draws it and the API validates it
// from the same list. Hair, eyes and skin are free for everyone; the five gear slots start with
// two options each, picked to suit the character's temperament. Everything is tech-flavoured.

export const SKIN_TONES = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
export const HAIR_COLOURS = ['#140c08', '#2b1a10', '#7a4a1e', '#c9a15a', '#a3321e', '#d9d4f0'];
export const EYE_COLOURS = ['#05020c', '#5a3a1e', '#2b6cb0', '#2f855a', '#6b7280'];
/** What each colour is called, for people who cannot see the swatch. */
export const COLOUR_NAMES: Record<string, string> = {
  '#ffdbac': 'Light',
  '#f1c27d': 'Fair',
  '#e0ac69': 'Tan',
  '#c68642': 'Brown',
  '#8d5524': 'Deep brown',
  '#5c3a21': 'Dark',
  '#140c08': 'Black',
  '#2b1a10': 'Dark brown',
  '#7a4a1e': 'Chestnut',
  '#c9a15a': 'Blonde',
  '#a3321e': 'Red',
  '#d9d4f0': 'Silver',
  '#05020c': 'Black',
  '#5a3a1e': 'Brown',
  '#2b6cb0': 'Blue',
  '#2f855a': 'Green',
  '#6b7280': 'Grey',
};

export const HAIR_STYLES = ['short', 'long', 'spiky'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export const GEAR_SLOTS = ['hat', 'held', 'shirt', 'pants', 'shoes'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

export interface GearOption {
  id: string;
  name: string;
  /** Pants and shoes are drawn in `colour`; shirts use `colour` and `accent`. */
  colour?: string;
  accent?: string;
}

/** A learner's look. A gear slot is null when they have left it plain. */
export interface CharacterLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  hat: string | null;
  held: string | null;
  shirt: string | null;
  pants: string | null;
  shoes: string | null;
}

export type Temperament = 'analyst' | 'diplomat' | 'sentinel' | 'explorer';

/** Analysts are NT, diplomats NF, sentinels SJ and explorers SP. */
export function temperamentOf(code: string): Temperament {
  const [, sn, tf, jp] = code.toUpperCase();
  if (sn === 'N') return tf === 'T' ? 'analyst' : 'diplomat';
  return jp === 'J' ? 'sentinel' : 'explorer';
}

// Two options per slot for each temperament (the held gadget follows the personality instead).
/** The slots that follow the temperament; the held gadget follows the character instead. */
type TemperamentSlot = Exclude<GearSlot, 'held'>;

export const GEAR: Record<Temperament, Record<TemperamentSlot, [GearOption, GearOption]>> = {
  analyst: {
    hat: [
      { id: 'hood', name: 'Terminal hood' },
      { id: 'goggles', name: 'Debug goggles' },
    ],
    shirt: [
      { id: 'midnight-hoodie', name: 'Midnight hoodie', colour: '#3b2f8f', accent: '#ff3e78' },
      { id: 'terminal-tee', name: 'Terminal tee', colour: '#1c2a24', accent: '#5bea7a' },
    ],
    pants: [
      { id: 'black-jeans', name: 'Black jeans', colour: '#1a1a24' },
      { id: 'cargo', name: 'Cargo pants', colour: '#4a5240' },
    ],
    shoes: [
      { id: 'black-runners', name: 'Black runners', colour: '#1a1a24' },
      { id: 'pink-runners', name: 'Pink runners', colour: '#ff3e78' },
    ],
  },
  diplomat: {
    hat: [
      { id: 'headset', name: 'Call headset' },
      { id: 'bandana', name: 'Bandana' },
    ],
    shirt: [
      { id: 'sunset-tee', name: 'Sunset tee', colour: '#c0507a', accent: '#ffd166' },
      { id: 'forest-hoodie', name: 'Forest hoodie', colour: '#2f6f5a', accent: '#b8f0c8' },
    ],
    pants: [
      { id: 'denim', name: 'Denim', colour: '#3d5a99' },
      { id: 'plum', name: 'Plum trousers', colour: '#5a2f6b' },
    ],
    shoes: [
      { id: 'white-sneakers', name: 'White sneakers', colour: '#f2f2f2' },
      { id: 'sunny-sneakers', name: 'Sunny sneakers', colour: '#ffd166' },
    ],
  },
  sentinel: {
    hat: [
      { id: 'cap', name: 'Team cap' },
      { id: 'helmet', name: 'Safety helmet' },
    ],
    shirt: [
      { id: 'navy-polo', name: 'Navy polo', colour: '#1f3a6e', accent: '#e8eefc' },
      { id: 'grey-crew', name: 'Grey crew', colour: '#5b6270', accent: '#ffcc33' },
    ],
    pants: [
      { id: 'chinos', name: 'Chinos', colour: '#b59a6b' },
      { id: 'charcoal', name: 'Charcoal trousers', colour: '#2e3238' },
    ],
    shoes: [
      { id: 'brown-boots', name: 'Brown boots', colour: '#3a2a1a' },
      { id: 'black-boots', name: 'Black boots', colour: '#1a1a24' },
    ],
  },
  explorer: {
    hat: [
      { id: 'goggles', name: 'Bench goggles' },
      { id: 'cap', name: 'Cap' },
    ],
    shirt: [
      { id: 'orange-jacket', name: 'Orange jacket', colour: '#d9622b', accent: '#ffffff' },
      { id: 'racing-tee', name: 'Racing tee', colour: '#a3162e', accent: '#ffcc33' },
    ],
    pants: [
      { id: 'joggers', name: 'Joggers', colour: '#444b57' },
      { id: 'rust', name: 'Rust trousers', colour: '#c24f1a' },
    ],
    shoes: [
      { id: 'orange-trainers', name: 'Orange trainers', colour: '#ff6b2b' },
      { id: 'cyan-trainers', name: 'Cyan trainers', colour: '#3ee8ff' },
    ],
  },
};

/** Each personality's own gadget, keyed by its four-letter code. Always the first held option. */
export const SIGNATURE_GADGETS: Record<string, GearOption> = {
  INTJ: { id: 'rook', name: 'Chess rook' },
  INTP: { id: 'screwdriver', name: 'Screwdriver' },
  ENTJ: { id: 'banner', name: 'War banner' },
  ENTP: { id: 'key', name: 'Skeleton key' },
  INFJ: { id: 'crystal-ball', name: 'Crystal ball' },
  INFP: { id: 'water-bottle', name: 'Water bottle' },
  ENFJ: { id: 'megaphone', name: 'Megaphone' },
  ENFP: { id: 'lightbulb', name: 'Lightbulb' },
  ISTJ: { id: 'shield', name: 'Shield' },
  ISFJ: { id: 'lantern', name: 'Lantern' },
  ESTJ: { id: 'clipboard', name: 'Checklist' },
  ESFJ: { id: 'medkit', name: 'Med kit' },
  ISTP: { id: 'wrench', name: 'Wrench' },
  ISFP: { id: 'paintbrush', name: 'Paintbrush' },
  ESTP: { id: 'extinguisher', name: 'Fire extinguisher' },
  ESFP: { id: 'microphone', name: 'Microphone' },
};

/** Six gadgets shared between characters. Each personality gets one as its second option. */
export const GENERIC_GADGETS: GearOption[] = [
  { id: 'laptop', name: 'Laptop' },
  { id: 'chip', name: 'Circuit board' },
  { id: 'tablet', name: 'Tablet' },
  { id: 'coffee', name: 'Coffee mug' },
  { id: 'usb', name: 'USB key' },
  { id: 'phone', name: 'Phone' },
];

const CODES = Object.keys(SIGNATURE_GADGETS);

/** What a personality can hold: its own gadget, then a shared one picked by its place in the list. */
export function heldOptions(code: string): GearOption[] {
  const key = code.toUpperCase();
  const own = SIGNATURE_GADGETS[key];
  if (!own) return [];
  return [own, GENERIC_GADGETS[CODES.indexOf(key) % GENERIC_GADGETS.length]];
}

/** The options for a slot: held follows the personality, every other slot its temperament. */
export function gearOptions(code: string, slot: GearSlot): GearOption[] {
  return slot === 'held' ? heldOptions(code) : GEAR[temperamentOf(code)][slot];
}

/** What each slot looks like when left plain. */
export const PLAIN = {
  shirt: { colour: '#6b7280', accent: '#9ca3af' },
  pants: '#3a3f5a',
  shoes: '#e8e8ef',
};

/** The look everyone starts from: no gear at all. */
export const STARTING_LOOK: CharacterLook = {
  skin: SKIN_TONES[2],
  hair: HAIR_COLOURS[1],
  hairStyle: 'short',
  eyes: EYE_COLOURS[0],
  hat: null,
  held: null,
  shirt: null,
  pants: null,
  shoes: null,
};

/** The gear option with this id in a slot for a temperament, if there is one. */
export function gearOption(
  temperament: Temperament,
  slot: TemperamentSlot,
  id: string | null
): GearOption | null {
  return GEAR[temperament][slot].find((o) => o.id === id) ?? null;
}

const SLOT_IDS: Record<GearSlot, Set<string>> = Object.fromEntries(
  GEAR_SLOTS.map((slot) => [
    slot,
    new Set(
      slot === 'held'
        ? [...Object.values(SIGNATURE_GADGETS), ...GENERIC_GADGETS].map((o) => o.id)
        : Object.values(GEAR).flatMap((g) => g[slot].map((o) => o.id))
    ),
  ])
) as Record<GearSlot, Set<string>>;

/** True when `v` is a look made only of known colours, styles and gear. */
export function isCharacterLook(v: unknown): v is CharacterLook {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return (
    SKIN_TONES.includes(l['skin'] as string) &&
    HAIR_COLOURS.includes(l['hair'] as string) &&
    (HAIR_STYLES as readonly string[]).includes(l['hairStyle'] as string) &&
    EYE_COLOURS.includes(l['eyes'] as string) &&
    GEAR_SLOTS.every((slot) => l[slot] === null || SLOT_IDS[slot].has(l[slot] as string))
  );
}
