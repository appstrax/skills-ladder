import { initialFolded, readFolded, writeFolded } from './rung-fold.util';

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

describe('readFolded and writeFolded', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('round-trips a path’s folded rungs', () => {
    writeFolded('p', new Set([3, 1]));
    expect(readFolded('p')).toEqual([3, 1]);
    expect(readFolded('other')).toBeNull();
  });

  it('reads nothing when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readFolded('p')).toBeNull();
  });

  it('ignores a stored value that is not a list of rung indexes', () => {
    localStorage.setItem('skills-ladder.folded.p', '{"a":1}');
    expect(readFolded('p')).toBeNull();
    localStorage.setItem('skills-ladder.folded.p', '["x"]');
    expect(readFolded('p')).toBeNull();
  });

  it('does not throw when storage refuses a write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => writeFolded('p', [1])).not.toThrow();
  });
});
