import { glideOffsets } from './glide.util';

describe('glideOffsets', () => {
  it('gives each moved card the offset back to where it was', () => {
    const before = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 400, y: 80 }],
    ]);
    const after = new Map([
      ['a', { x: 400, y: 80 }],
      ['b', { x: 0, y: 160 }],
    ]);
    expect(glideOffsets(before, after)).toEqual(
      new Map([
        ['a', { dx: -400, dy: -80 }],
        ['b', { dx: 400, dy: -80 }],
      ])
    );
  });

  it('leaves out cards that did not move, or only moved a hair', () => {
    const before = new Map([
      ['a', { x: 10, y: 10 }],
      ['b', { x: 10, y: 90 }],
    ]);
    const after = new Map([
      ['a', { x: 10, y: 10 }],
      ['b', { x: 10.4, y: 90.3 }],
    ]);
    expect(glideOffsets(before, after).size).toBe(0);
  });

  it('ignores cards that are new or gone', () => {
    const before = new Map([['gone', { x: 0, y: 0 }]]);
    const after = new Map([['new', { x: 0, y: 50 }]]);
    expect(glideOffsets(before, after).size).toBe(0);
  });
});
