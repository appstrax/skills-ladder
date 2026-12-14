import { STORE_ITEMS, STORE_PALETTE } from './store-items.data';

describe('STORE_ITEMS', () => {
  it('gives every item a unique id', () => {
    const ids = STORE_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('draws every sprite on a 16×16 grid', () => {
    for (const item of STORE_ITEMS) {
      expect(item.sprite.length, item.id).toBe(16);
      for (const row of item.sprite) expect(row.length, `${item.id}: ${row}`).toBe(16);
    }
  });

  it('only uses colours the store palette defines', () => {
    const allowed = new Set(['.', ...STORE_PALETTE]);
    for (const item of STORE_ITEMS) {
      const unknown = [...item.sprite.join('')].filter((cell) => !allowed.has(cell));
      expect(unknown, item.id).toEqual([]);
    }
  });

  it('prices every item in whole, positive coins', () => {
    for (const item of STORE_ITEMS) {
      expect(Number.isInteger(item.price) && item.price > 0, item.id).toBe(true);
    }
  });
});
