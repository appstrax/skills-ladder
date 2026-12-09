import { initialFolded } from './rung-fold.util';

const rungs = [
  { index: 0, state: 'done' as const },
  { index: 1, state: 'done' as const },
  { index: 2, state: 'progress' as const },
];

describe('initialFolded', () => {
  it('folds the finished rungs when nothing is stored', () => {
    expect(initialFolded(rungs, null, [])).toEqual(new Set([0, 1]));
  });

  it('uses the stored choice whatever the rungs’ states', () => {
    expect(initialFolded(rungs, [2], [])).toEqual(new Set([2]));
  });

  it('keeps a rung waiting for its scene open', () => {
    expect(initialFolded(rungs, [1, 2], [1])).toEqual(new Set([2]));
    expect(initialFolded(rungs, null, [1])).toEqual(new Set([0]));
  });
});
