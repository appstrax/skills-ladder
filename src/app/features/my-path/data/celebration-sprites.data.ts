// Pixel art for the finished-course scenes. One letter per pixel, `.` clear:
// K outline  Y Pac-Man  W white/dust  S skin  B beard  R red  D denim  A axe steel  H handle
// G gold  F fur  T face. Colours come from the --sprite-* tokens (see completion-celebration.scss and
// rung-celebration.scss).

export const SPRITE_PALETTE = 'KYWSBRDAHGFT';

export const PACMAN_OPEN = [
  '....KKKKK....',
  '..KKYYYYYKK..',
  '.KYYYYYYYYYK.',
  '.KYYYYYKYYK..',
  'KYYYYYYYYK...',
  'KYYYYYYYK....',
  'KYYYYYYK.....',
  'KYYYYYYYK....',
  'KYYYYYYYYK...',
  '.KYYYYYYYYK..',
  '.KYYYYYYYYYK.',
  '..KKYYYYYKK..',
  '....KKKKK....',
];

export const PACMAN_SHUT = [
  '....KKKKK....',
  '..KKYYYYYKK..',
  '.KYYYYYYYYYK.',
  '.KYYYYYKYYYK.',
  'KYYYYYYYYYYYK',
  'KYYYYYYYYYYYK',
  'KYYYYYYYYYKKK',
  'KYYYYYYYYYYYK',
  'KYYYYYYYYYYYK',
  '.KYYYYYYYYYK.',
  '.KYYYYYYYYYK.',
  '..KKYYYYYKK..',
  '....KKKKK....',
];

/** Axe up behind the head: walking in, and winding up between chops. */
export const LUMBERJACK_UP = [
  '..........KKK...',
  '....KKKK.KAAAK..',
  '...KRRRRKKAAAK..',
  '...KRRRRK.KHKK..',
  '...KSSSSK.KHK...',
  '...KSSKSK.KHK...',
  '...KBBBBK.KHK...',
  '...KBBBBKKSK....',
  '..KRRDRRRSSK....',
  '.KSRRDRRRKK.....',
  '.KSKRDRRK.......',
  '..KKRDRRK.......',
  '...KDDDDK.......',
  '...KDKKDK.......',
  '...KDK.KDK......',
  '...KKK.KKK......',
];

/** Axe swung down into the card. */
export const LUMBERJACK_DOWN = [
  '................',
  '....KKKK........',
  '...KRRRRK.......',
  '...KRRRRK.......',
  '...KSSSSK.......',
  '...KSSKSK.......',
  '...KBBBBK.......',
  '...KBBBBK..KKK..',
  '..KRRDRRRKKAAAK.',
  '.KSRRDRRSSHHAAAK',
  '.KSKRDRRKKKKAAK.',
  '..KKRDRRK...KK..',
  '...KDDDDK.......',
  '...KDKKDK.......',
  '...KDK.KDK......',
  '...KKK.KKK......',
];

export const DUST_CLOUD = [
  '......KKKK..........',
  '....KKWWWWKK.KKK....',
  '...KWWWWWWWWKWWWK...',
  '.KKWWWWWWWWWWWWWWK..',
  'KWWWWWWWWWWWWWWWWWKK',
  'KWWWWWWWWWWWWWWWWWWK',
  'KWWWWWWWWWWWWWWWWWWK',
  '.KWWWWWWWWWWWWWWWWK.',
  '..KKWWWWWKKWWWWWKK..',
  '....KKKKK..KKKKK....',
];

// prettier-ignore
export const STAR = [
  '...K...',
  '..KGK..',
  'KKGGGKK',
  'KGGGGGK',
  '.KGGGK.',
  '.KGKGK.',
  '.KK.KK.',
];

export const FIST = [
  '.KKKKK..',
  'KRRRRRK.',
  'KRWRRRRK',
  'KRRRRRRK',
  'KRRRRRRK',
  '.KRRRRK.',
  '..KKKK..',
];

// prettier-ignore
export const BOOT = [
  '.KKKK...',
  '.KDDK...',
  '.KDDK...',
  '.KDDKKK.',
  'KDDDDDDK',
  'KKKKKKKK',
];

// prettier-ignore
export const SPARKLE = [
  '..G..',
  '..G..',
  'GGWGG',
  '..G..',
  '..G..',
];

// Kong, for a finished rung: stands on the rung in his red tie, then throws with his arms up.
// prettier-ignore
export const KONG_IDLE = [
  '.....KKKKKK.....',
  '....KFFFFFFK....',
  '...KFFFFFFFFK...',
  '...KFTTFFTTFK...',
  '...KFTKTTKTFK...',
  '...KFTTTTTTFK...',
  '..KKFFTKKTFFKK..',
  '.KFFFFFFFFFFFFK.',
  'KFFFFFKRRKFFFFFK',
  'KFFKFFFRRFFFKFFK',
  'KFFKFFRGGRFFKFFK',
  'KTTKFFRRRRFFKTTK',
  '.KK.KFFRRFFK.KK.',
  '...KTTK..KTTK...',
];

// prettier-ignore
export const KONG_THROW = [
  'KTTK........KTTK',
  'KFFK.KKKKKK.KFFK',
  '.KFFKFFFFFFKFFK.',
  '..KFFFFFFFFFFK..',
  '...KFTTFFTTFK...',
  '...KFTKTTKTFK...',
  '...KFTTTTTTFK...',
  '....KFTKKTFK....',
  '...KFFFFFFFFK...',
  '..KFFFKRRKFFFK..',
  '..KFFFFRRFFFFK..',
  '..KFFFRGGRFFFK..',
  '...KFFKRRKFFK...',
  '...KTTK..KTTK...',
];

// A barrel seen end on, so turning reads as rolling; the notch at the top shows it turn.
// prettier-ignore
export const BARREL = [
  '...KKKK...',
  '.KKHKHHKK.',
  '.KHHBBHHK.',
  'KHHBHHBHHK',
  'KHBHHHHBHK',
  'KHBHHHHBHK',
  'KHHBHHBHHK',
  '.KHHBBHHK.',
  '.KKHHHHKK.',
  '...KKKK...',
];

// prettier-ignore
export const BONK = [
  'G...W...G',
  '.G..W..G.',
  '..GGWGG..',
  '..GWWWG..',
  'WWWWRWWWW',
  '..GWWWG..',
  '..GGWGG..',
  '.G..W..G.',
  'G...W...G',
];

export const ALL_SPRITES: Record<string, readonly string[]> = {
  PACMAN_OPEN,
  PACMAN_SHUT,
  LUMBERJACK_UP,
  LUMBERJACK_DOWN,
  DUST_CLOUD,
  STAR,
  FIST,
  BOOT,
  SPARKLE,
  KONG_IDLE,
  KONG_THROW,
  BARREL,
  BONK,
};
