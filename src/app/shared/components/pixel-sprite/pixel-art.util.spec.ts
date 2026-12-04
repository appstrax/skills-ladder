import { toPixelRuns } from './pixel-art.util';

describe('toPixelRuns', () => {
  it('merges same-coloured neighbours on a row and skips clear cells', () => {
    expect(toPixelRuns(['.KK.', 'AAK.'])).toEqual([
      { x: 1, y: 0, w: 2, cell: 'K' },
      { x: 0, y: 1, w: 2, cell: 'A' },
      { x: 2, y: 1, w: 1, cell: 'K' },
    ]);
  });

  it('returns nothing for a blank sprite', () => {
    expect(toPixelRuns(['....'])).toEqual([]);
  });
});
