import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { CharacterLook, HAIR_STYLES, STARTING_LOOK } from '@shared/character-look';

import { CHARACTERS } from '../../../core/data/characters.data';
import { CharacterSprite } from './character-sprite';

type Run = { x: number; y: number; w: number; fill: string };

function runsOf(inputs: { character: unknown; look?: CharacterLook | null }): Run[] {
  const fixture = TestBed.createComponent(CharacterSprite);
  fixture.componentRef.setInput('character', inputs.character);
  if (inputs.look !== undefined) fixture.componentRef.setInput('look', inputs.look);
  return fixture.componentInstance.runs() as Run[];
}

const tinkerer = CHARACTERS.find((c) => c.id === 'tinkerer')!;

describe('CharacterSprite', () => {
  it('draws a character as designed when it has no look', () => {
    expect(runsOf({ character: tinkerer, look: null })).toEqual(runsOf({ character: tinkerer }));
    const fills = new Set(runsOf({ character: tinkerer }).map((r) => r.fill));
    expect(fills.has(tinkerer.palette.outfit)).toBe(true);
    expect(fills.has(tinkerer.palette.skin)).toBe(true);
  });

  it('keeps every run inside the 16 by 16 grid, whatever the hat, hair and gadget', () => {
    const hats = [null, 'hood', 'goggles', 'headset', 'bandana', 'cap', 'helmet'];
    const held = [null, 'rook', 'screwdriver', 'shield', 'clipboard', 'coffee', 'megaphone'];
    for (const hairStyle of HAIR_STYLES) {
      for (const hat of hats) {
        for (const h of held) {
          const look = { ...STARTING_LOOK, hairStyle, hat, held: h };
          for (const r of runsOf({ character: tinkerer, look })) {
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.x + r.w).toBeLessThanOrEqual(16);
            expect(r.y).toBeLessThan(16);
          }
        }
      }
    }
  });

  it('uses the look’s colours, and draws a held gadget', () => {
    const look = { ...STARTING_LOOK, skin: '#5c3a21', held: 'shield' };
    const plain = runsOf({ character: tinkerer, look: { ...look, held: null } });
    const shield = runsOf({ character: tinkerer, look });
    expect(shield.some((r) => r.fill === '#5c3a21')).toBe(true);
    expect(shield.some((r) => r.fill === '#3b82f6')).toBe(true);
    expect(plain.some((r) => r.fill === '#3b82f6')).toBe(false);
  });

  it('colours the eyes under any hat that shows them', () => {
    for (const hat of [null, 'hood', 'helmet', 'headset', 'cap', 'bandana']) {
      const look = { ...STARTING_LOOK, hat, eyes: '#2b6cb0' };
      expect(runsOf({ character: tinkerer, look }).some((r) => r.fill === '#2b6cb0')).toBe(true);
    }
  });

  it('hides the eyes behind goggles', () => {
    const look = { ...STARTING_LOOK, hat: 'goggles', eyes: '#2b6cb0' };
    expect(runsOf({ character: tinkerer, look }).some((r) => r.fill === '#2b6cb0')).toBe(false);
  });
});
