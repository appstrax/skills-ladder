import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CatchGame } from './catch-game';
import { CATCH_RADIUS, FALL_MS, LIVES } from './catch-game.logic';

describe('CatchGame', () => {
  let fixture: ComponentFixture<CatchGame>;
  let game: CatchGame;
  let emitted: boolean[];

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    fixture = TestBed.createComponent(CatchGame);
    fixture.componentRef.setInput('email', 'ab@appstrax.tech');
    game = fixture.componentInstance;
    emitted = [];
    game.locked.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const canvas = () => el().querySelector('canvas') as HTMLCanvasElement;
  const key = (target: EventTarget, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  /** Catches (or deliberately misses) the falling letter. */
  function drop(catchIt: boolean): void {
    game.state.update((s) => ({
      ...s,
      playerX: catchIt ? s.letterX : s.letterX + CATCH_RADIUS + 40,
    }));
    game.advance(FALL_MS);
  }

  it('waits for the space bar before anything falls', () => {
    expect(el().textContent).toContain('PRESS SPACE TO RUN');
    game.advance(FALL_MS * 3);
    expect(game.state().status).toBe('ready');
    expect(game.state().letterY).toBe(0);
    key(canvas(), ' ');
    fixture.detectChanges();
    expect(game.state().status).toBe('playing');
    expect(el().textContent).not.toContain('PRESS SPACE TO RUN');
  });

  it('only listens to the space bar on the canvas', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    key(input, ' ');
    key(document.body, ' ');
    expect(game.state().status).toBe('ready');
    input.remove();
  });

  it('plays only the letters before the @ and shows the lives', () => {
    expect(game.state().letters).toEqual(['a', 'b']);
    expect(el().textContent).toContain(`RETRIES ${LIVES}`);
  });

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
    key(canvas(), ' ');
    drop(true);
    drop(true);
    game.advance(FALL_MS);
    expect(emitted).toEqual([true]);
    fixture.detectChanges();
    expect(el().textContent).toContain('COMMIT PUSHED');
  });

  it('counts the letters as committed and the misses as retries', () => {
    expect(el().textContent).toContain('PRESS SPACE TO RUN');
    key(canvas(), ' ');
    drop(true);
    drop(false);
    fixture.detectChanges();
    expect(el().textContent).toContain('COMMITTED 1/2');
    expect(el().textContent).toContain(`RETRIES ${LIVES - 1}`);
  });

  it('is game over after three misses, with a TRY AGAIN button, and never locks', () => {
    key(canvas(), ' ');
    for (let i = 0; i < LIVES; i++) drop(false);
    fixture.detectChanges();
    expect(game.state().status).toBe('over');
    expect(el().textContent).toContain('FATAL: 500 INTERNAL SERVER ERROR');
    expect(el().querySelector('#try-again')).not.toBeNull();
    expect(emitted).toEqual([]);
  });

  it('can still lock on the last life', () => {
    key(canvas(), ' ');
    drop(false);
    drop(false);
    drop(true);
    drop(true);
    expect(emitted).toEqual([true]);
  });

  it('starts over, waiting for space, when TRY AGAIN is pressed', () => {
    key(canvas(), ' ');
    for (let i = 0; i < LIVES; i++) drop(false);
    fixture.detectChanges();
    (el().querySelector('#try-again') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(game.state().status).toBe('ready');
    expect(game.state().lives).toBe(LIVES);
    expect(el().querySelector('#try-again')).toBeNull();
  });

  it('also starts over when the space bar is pressed after game over', () => {
    key(canvas(), ' ');
    for (let i = 0; i < LIVES; i++) drop(false);
    key(canvas(), ' ');
    expect(game.state().status).toBe('ready');
  });

  it('resets and emits locked(false) when the email changes after a lock', () => {
    key(canvas(), ' ');
    drop(true);
    drop(true);
    fixture.componentRef.setInput('email', 'new@appstrax.tech');
    fixture.detectChanges();
    expect(game.state().status).toBe('ready');
    expect(game.state().next).toBe(0);
    expect(emitted).toEqual([true, false]);
  });

  it('does not emit when the email changes before a lock', () => {
    fixture.componentRef.setInput('email', 'new@appstrax.tech');
    fixture.detectChanges();
    expect(emitted).toEqual([]);
  });
});
