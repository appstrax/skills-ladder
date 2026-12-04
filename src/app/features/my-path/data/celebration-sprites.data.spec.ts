import { ALL_SPRITES, SPRITE_PALETTE } from './celebration-sprites.data';

describe('celebration sprites', () => {
  for (const [name, rows] of Object.entries(ALL_SPRITES)) {
    it(`${name} is a rectangle drawn only in palette colours`, () => {
      const width = rows[0].length;
      for (const row of rows) {
        expect(row.length).toBe(width);
        for (const cell of row) expect('.' + SPRITE_PALETTE).toContain(cell);
      }
    });
  }
});
