import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Character, Headgear } from '../../../core/models';

// 16×16 pixel sprite. Each row is 16 cells:
// . clear  K outline/eyes  S skin  H hair  O outfit  A accent  W white  G gold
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

const FIXED: Record<string, string> = { K: '#05020c', W: '#ffffff', G: '#ffcc33' };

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
  readonly size = input(64);

  /** Horizontal runs of same-coloured pixels, so each row is a few rects, not 16. */
  readonly runs = computed<PixelRun[]>(() => {
    const c = this.character();
    const colours: Record<string, string> = {
      ...FIXED,
      S: c.palette.skin,
      H: c.palette.hair,
      O: c.palette.outfit,
      A: c.palette.accent,
    };
    const overrides = HEADGEAR[c.headgear];
    const runs: PixelRun[] = [];
    BASE.forEach((baseRow, y) => {
      const row = overrides[y] ?? baseRow;
      let x = 0;
      while (x < row.length) {
        const cell = row[x];
        let w = 1;
        while (row[x + w] === cell) w++;
        if (cell !== '.') runs.push({ x, y, w, fill: colours[cell] });
        x += w;
      }
    });
    return runs;
  });
}
