import {
  barrelDelayMs,
  cardLook,
  CELEBRATION_GAP_MS,
  CELEBRATIONS,
  nextStartDelay,
  pickCelebration,
  previewTargetId,
  rungKey,
  rungSceneMs,
} from './celebration.util';

describe('pickCelebration', () => {
  it('maps the random number across all three animations', () => {
    expect(pickCelebration(() => 0)).toBe('pacman');
    expect(pickCelebration(() => 0.5)).toBe('lumberjack');
    expect(pickCelebration(() => 0.99)).toBe('brawl');
  });

  it('only ever picks a known animation', () => {
    for (let i = 0; i < 50; i++) expect(CELEBRATIONS).toContain(pickCelebration());
  });
});

describe('nextStartDelay', () => {
  it('starts straight away when nothing has played yet', () => {
    expect(nextStartDelay(null, 1000)).toBe(0);
  });

  it('waits out the gap after the last start', () => {
    expect(nextStartDelay(1000, 1200)).toBe(CELEBRATION_GAP_MS - 200);
  });

  it('starts straight away once the gap has passed', () => {
    expect(nextStartDelay(1000, 1000 + CELEBRATION_GAP_MS + 1)).toBe(0);
  });

  it('queues behind a start that is still scheduled', () => {
    // Last start is booked for the future: wait for it, then the gap.
    expect(nextStartDelay(1500, 1000)).toBe(500 + CELEBRATION_GAP_MS);
  });
});

describe('cardLook', () => {
  it('shows a card in its real state when nothing is happening to it', () => {
    expect(cardLook('done', null, false)).toBe('done');
    expect(cardLook('open', null, false)).toBe('open');
  });

  it('keeps a finished course in its old look until its scene reveals gold', () => {
    expect(cardLook('done', null, true)).toBe('progress');
    expect(cardLook('done', 'scene', true)).toBe('progress');
    expect(cardLook('done', 'reveal', true)).toBe('done');
  });

  it('shows gold on any card at a preview reveal', () => {
    expect(cardLook('open', 'scene', false)).toBe('open');
    expect(cardLook('open', 'reveal', false)).toBe('done');
  });
});

describe('previewTargetId', () => {
  const card = (id: string, state: 'open' | 'progress' | 'done', next = false) => ({
    id,
    state,
    next,
  });

  it('prefers the recommended next course', () => {
    expect(previewTargetId([card('a', 'open'), card('b', 'open', true)])).toBe('b');
  });

  it('falls back to the first unfinished course', () => {
    expect(previewTargetId([card('a', 'done'), card('b', 'progress')])).toBe('b');
  });

  it('uses the first course when every course is finished', () => {
    expect(previewTargetId([card('a', 'done'), card('b', 'done')])).toBe('a');
  });

  it('returns null when there are no courses', () => {
    expect(previewTargetId([])).toBeNull();
  });
});

describe('rung scene timing', () => {
  it('runs until the last barrel has landed and Kong has left', () => {
    expect(rungSceneMs(1)).toBe(2300);
    expect(rungSceneMs(3)).toBe(3500);
  });

  it('throws barrels 600ms apart after the drop in', () => {
    expect(barrelDelayMs(0)).toBe(500);
    expect(barrelDelayMs(2)).toBe(1700);
  });

  it('keys a rung by path and index', () => {
    expect(rungKey('p', 3)).toBe('p:3');
  });
});
