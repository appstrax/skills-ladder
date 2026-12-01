import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FALL_MS } from './catch-game.logic';
import { CatchGame } from './catch-game';

describe('CatchGame', () => {
  let fixture: ComponentFixture<CatchGame>;
  let game: CatchGame;
  let emitted: boolean[];

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    fixture = TestBed.createComponent(CatchGame);
    fixture.componentRef.setInput('email', 'a@b.co');
    game = fixture.componentInstance;
    emitted = [];
    game.locked.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  });

  const canvas = () => fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
  const key = (target: EventTarget, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  function playToLock(): void {
    for (let i = 0; i < 6; i++) {
      game.state.update((s) => ({ ...s, playerX: s.letterX }));
      game.advance(FALL_MS);
    }
  }

  it('moves the player with the arrow keys when the canvas has the key event', () => {
    const before = game.state().playerX;
    key(canvas(), 'ArrowRight');
    expect(game.state().playerX).toBeGreaterThan(before);
  });

  it('ignores arrow keys typed anywhere else, such as in a text input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    const before = game.state().playerX;
    key(input, 'ArrowRight');
    key(document.body, 'ArrowLeft');
    expect(game.state().playerX).toBe(before);
    input.remove();
  });

  it('emits locked(true) exactly once when every letter is caught', () => {
    playToLock();
    game.advance(FALL_MS);
    expect(emitted).toEqual([true]);
  });

  it('resets and emits locked(false) when the email changes after a lock', () => {
    playToLock();
    fixture.componentRef.setInput('email', 'new@b.co');
    fixture.detectChanges();
    expect(game.state().status).toBe('playing');
    expect(game.state().next).toBe(0);
    expect(emitted).toEqual([true, false]);
  });

  it('does not emit when the email changes before a lock', () => {
    fixture.componentRef.setInput('email', 'new@b.co');
    fixture.detectChanges();
    expect(emitted).toEqual([]);
  });
});
