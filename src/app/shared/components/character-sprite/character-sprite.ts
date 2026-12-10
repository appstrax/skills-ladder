import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { type CharacterLook, gearOption, PLAIN, temperamentOf } from '@shared/character-look';

import { Character, Headgear } from '../../../core/models';
import { toPixelRuns } from '../pixel-sprite/pixel-art.util';

// 16×16 pixel sprite. Each row is 16 cells:
// . clear  K outline  S skin  H hair  O outfit  A accent  W white  G gold  E eyes
// P pants  F shoes  C screen  M metal  N green  B brown  R red  V violet  U blue
const BASE: string[] = [
  '................',
  '................',
  '....KKKKKKKK....',
  '...KHHHHHHHHK...',
  '...KHHHHHHHHK...',
  '...KHSSSSSSHK...',
  '...KSSKSSKSSK...',
  '...KSSSSSSSSK...',
  '....KSSKKSSK....',
  '.....KKSSKK.....',
  '...KKOOOOOOKK...',
  '..KOOOAAAAOOOK..',
  '..KSKOOAAOOKSK..',
  '..KSKOOOOOOKSK..',
  '....KOOKKOOK....',
  '....KKKK.KKKK...',
];

// Rows each head piece replaces, keyed by row index.
const HEADGEAR: Record<Headgear, Record<number, string>> = {
  hair: {},
  long: {
    6: '...KHSKSSKSHK...',
    7: '...KHSSSSSSHK...',
    8: '...KHKSKKSKHK...',
  },
  spiky: {
    1: '....K.K..K.K....',
    2: '...KHKHKKHKHK...',
  },
  hood: {
    1: '.....KKKKKK.....',
    2: '....KOOOOOOK....',
    3: '...KOOOOOOOOK...',
    4: '..KOOHHHHHHOOK..',
    5: '..KOHSSSSSSHOK..',
    6: '..KOSSKSSKSSOK..',
    7: '..KOSSSSSSSSOK..',
    8: '..KOOKSKKSKOOK..',
  },
  helmet: {
    1: '....KKKKKKKK....',
    2: '...KAAAAAAAAK...',
    3: '..KAAAAAAAAAAK..',
    4: '..KAAKKKKKKAAK..',
    5: '..KAKSSSSSSKAK..',
    6: '..KAKSKSSKSKAK..',
    7: '..KAKSSSSSSKAK..',
  },
  wizard: {
    0: '.......KK.......',
    1: '......KAAK......',
    2: '.....KAAAAK.....',
    3: '....KAAWAAAK....',
    4: '..KKKKKKKKKKKK..',
  },
  cap: {
    2: '....KKKKKKKK....',
    3: '...KAAAAAAAAK...',
    4: '...KAAAAAAAAKKK.',
  },
  headset: {
    4: '..KKHHHHHHHHKK..',
    5: '..KAHSSSSSSHAK..',
    6: '..KASSKSSKSSAK..',
  },
  crown: {
    0: '...K.K.KK.K.K...',
    1: '...KGKGKKGKGK...',
    2: '...KGGGGGGGGK...',
  },
  goggles: {
    5: '...KHAAAAAAHK...',
    6: '...KAWKAAWKAK...',
  },
  bandana: {
    3: '...KAAAAAAAAK...',
    4: '...KAAWAAAAAKAK.',
    5: '...KHSSSSSSHKA..',
  },
};

// A custom look draws legs and feet; the original sprites keep the base's.
const LEGS: Record<number, string> = {
  14: '....KPPKKPPK....',
  15: '...KFFFK.KFFFK..',
};

// What a character can hold: rows from HELD_TOP down, three cells wide from the right hand's
// outline (column 13) unless listed in HELD_WIDE. A space leaves the sprite as it was.
const HELD_TOP = 9;
const HELD: Record<string, string[]> = {
  // each personality's own
  rook: ['W W', 'WWW', ' W ', ' W ', 'WWW', 'WWW'],
  screwdriver: [' M ', ' M ', ' M ', 'GGG', 'RRR', 'RRR'],
  banner: ['BRR', 'BRR', 'BR ', 'B  ', 'B  ', 'B  '],
  key: ['GGG', 'G G', 'GGG', ' G ', ' GG', ' G '],
  'crystal-ball': [' V ', 'VWV', 'VVV', ' V ', 'BBB', 'BBB'],
  'water-bottle': [' U ', ' C ', 'CWC', 'CCC', 'UUU', 'CCC'],
  lightbulb: [' G ', 'GWG', 'GGG', ' G ', ' M ', ' M '],
  lantern: [' M ', 'KGK', 'KGK', 'KGK', 'KKK'],
  medkit: [' M ', 'WWW', 'WRW', 'RRR', 'WRW', 'WWW'],
  wrench: ['MMM', 'M M', 'MMM', ' M ', ' M ', ' M '],
  paintbrush: [' V ', 'VVV', ' M ', ' B ', ' B ', ' B '],
  extinguisher: [' KK', ' M ', 'RRR', 'RWR', 'RRR', 'RRR'],
  microphone: [' M ', 'MMM', 'MMM', ' B ', ' B ', ' B '],
  // shared by everyone
  laptop: ['', '', 'CCC', 'CCC', 'MMM'],
  chip: ['', '', 'MNM', 'NNN', 'MNM'],
  tablet: ['', 'MMM', 'MCM', 'MCM', 'MMM'],
  usb: ['', 'MKM', 'MMM', 'UUU', 'UUU', 'UUU'],
  phone: ['', ' MM', ' CM', ' CM', ' CM', ' MM'],
};

// Four cells wide, from column 12, so the gadget sits in front of the hand.
const HELD_WIDE: Record<string, string[]> = {
  megaphone: ['  RW', ' RRW', 'MRRW', 'MRRW', ' RRW', '  RW'],
  shield: ['', 'WWWW', 'UGGU', 'UGGU', 'UUUU', ' UU '],
  clipboard: [' MM ', 'BBBB', 'BNKB', 'BWWB', 'BNKB', 'BBBB'],
  coffee: ['  W ', 'BBB ', 'WWWW', 'WWW ', 'WWWW', 'MMM '],
};

const FIXED: Record<string, string> = {
  K: '#05020c',
  W: '#ffffff',
  G: '#ffcc33',
  C: '#3ee8ff',
  M: '#9aa3b2',
  N: '#5bea7a',
  B: '#8b5a2b',
  R: '#ff3e78',
  V: '#8b5cf6',
  U: '#3b82f6',
};

interface PixelRun {
  x: number;
  y: number;
  w: number;
  fill: string;
}

/** Pixel-art portrait for a playable character. */
@Component({
  selector: 'app-character-sprite',
  template: `
    <svg
      viewBox="0 0 16 16"
      shape-rendering="crispEdges"
      [attr.width]="size()"
      [attr.height]="size()">
      @for (r of runs(); track $index) {
        <rect
          [attr.x]="r.x"
          [attr.y]="r.y"
          [attr.width]="r.w"
          height="1"
          [attr.fill]="r.fill" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      line-height: 0;
    }
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'character().name',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CharacterSprite {
  readonly character = input.required<Character>();
  /** How it is dressed. Without one, the character is drawn as designed. */
  readonly look = input<CharacterLook | null>(null);
  readonly size = input(64);

  /** Horizontal runs of same-coloured pixels, so each row is a few rects, not 16. */
  readonly runs = computed<PixelRun[]>(() => {
    const c = this.character();
    const look = this.look();
    const colours: Record<string, string> = { ...FIXED };
    let rows: string[];
    if (look) {
      const t = temperamentOf(c.code);
      const shirt = gearOption(t, 'shirt', look.shirt);
      colours['S'] = look.skin;
      colours['H'] = look.hair;
      colours['E'] = look.eyes;
      colours['O'] = shirt?.colour ?? PLAIN.shirt.colour;
      colours['A'] = shirt?.accent ?? PLAIN.shirt.accent;
      colours['P'] = gearOption(t, 'pants', look.pants)?.colour ?? PLAIN.pants;
      colours['F'] = gearOption(t, 'shoes', look.shoes)?.colour ?? PLAIN.shoes;
      const hair = HEADGEAR[look.hairStyle === 'short' ? 'hair' : look.hairStyle];
      const hat = look.hat && look.hat in HEADGEAR ? HEADGEAR[look.hat as Headgear] : {};
      rows = BASE.map((row, y) => LEGS[y] ?? hat[y] ?? hair[y] ?? row);
      // The hat decides the whole row it draws, so keep the eyes coloured there too.
      if (rows[6][5] === 'S') {
        rows[6] = rows[6].replace(/K/g, (k, i) => (i === 6 || i === 9 ? 'E' : k));
      }
      const wide = HELD_WIDE[look.held ?? ''];
      const left = wide ? 12 : 13;
      (wide ?? HELD[look.held ?? ''] ?? []).forEach((cells, i) => {
        const row = rows[HELD_TOP + i].split('');
        [...cells].forEach((cell, j) => cell !== ' ' && (row[left + j] = cell));
        rows[HELD_TOP + i] = row.join('');
      });
    } else {
      colours['S'] = c.palette.skin;
      colours['H'] = c.palette.hair;
      colours['O'] = c.palette.outfit;
      colours['A'] = c.palette.accent;
      const overrides = HEADGEAR[c.headgear];
      rows = BASE.map((row, y) => overrides[y] ?? row);
    }
    return toPixelRuns(rows).map(({ cell, ...run }) => ({ ...run, fill: colours[cell] }));
  });
}
