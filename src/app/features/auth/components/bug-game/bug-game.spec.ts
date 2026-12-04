import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BugGame } from './bug-game';
import { perksFor } from './bug-game.logic';

describe('BugGame', () => {
  let fixture: ComponentFixture<BugGame>;
  let game: BugGame;
  let emitted: boolean[];

  function create(length: number, level: 0 | 1 | 2 | 3 | 4): void {
    fixture = TestBed.createComponent(BugGame);
    fixture.componentRef.setInput('length', length);
    fixture.componentRef.setInput('level', level);
    game = fixture.componentInstance;
    emitted = [];
    game.locked.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    create(1, 2);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const canvas = () => el().querySelector('canvas') as HTMLCanvasElement;
  const key = (target: EventTarget, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += 50) game.advance(50);
  };

  /** One bug about to reach the bottom, with the given lives left. */
  function bugAtBottom(lives: number): void {
    game.state.update((s) => ({
      ...s,
      lives,
      spawned: s.total,
      bugs: [{ id: 0, x: 50, y: 99 }],
    }));
  }

  it('waits for the space bar before any bug appears', () => {
    expect(el().textContent).toContain('PRESS SPACE TO START');
    run(3000);
    expect(game.state().status).toBe('ready');
    expect(game.state().bugs).toHaveLength(0);
    key(canvas(), ' ');
    fixture.detectChanges();
    expect(game.state().status).toBe('playing');
    expect(el().textContent).not.toContain('PRESS SPACE TO START');
  });

  it('only listens to keys on the canvas, not in a text input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    const x = game.state().playerX;
    key(input, ' ');
    key(input, 'ArrowRight');
    key(document.body, 'ArrowLeft');
    expect(game.state().status).toBe('ready');
    expect(game.state().playerX).toBe(x);
    input.remove();
  });

  it('moves with the arrow keys and fires with the space bar once playing', () => {
    key(canvas(), ' ');
    const x = game.state().playerX;
    key(canvas(), 'ArrowRight');
    expect(game.state().playerX).toBeGreaterThan(x);
    key(canvas(), ' ');
    expect(game.state().bullets).toHaveLength(1);
  });

  it('shows uptime and weapon level, and a stronger password earns more uptime', () => {
    expect(el().textContent).toContain(`UPTIME ${perksFor(2).lives}`);
    expect(el().textContent).toContain('WEAPON LV 2');
    create(8, 4);
    expect(el().textContent).toContain(`UPTIME ${perksFor(4).lives}`);
    expect(perksFor(4).lives).toBeGreaterThan(perksFor(1).lives);
    expect(el().textContent).toContain('WEAPON LV 4');
  });

  it('has one bug per password character', () => {
    create(7, 2);
    expect(game.state().total).toBe(7);
  });

  it('emits locked(true) exactly once and shows BUILD PASSING when every bug is squashed', () => {
    key(canvas(), ' ');
    game.advance(50);
    const bug = game.state().bugs[0];
    game.state.update((s) => ({ ...s, playerX: bug.x }));
    key(canvas(), ' ');
    run(1500);
    fixture.detectChanges();
    expect(game.state().status).toBe('locked');
    expect(emitted).toEqual([true]);
    expect(el().textContent).toContain('BUILD PASSING');
  });

  it('shows PRODUCTION IS DOWN with TRY AGAIN when the last life is lost, and never locks', () => {
    key(canvas(), ' ');
    bugAtBottom(1);
    run(500);
    fixture.detectChanges();
    expect(game.state().status).toBe('over');
    expect(el().textContent).toContain('PRODUCTION IS DOWN');
    expect(el().querySelector('#try-again')).not.toBeNull();
    expect(emitted).toEqual([]);
  });

  it('starts over, waiting for space, when TRY AGAIN is pressed or space is hit after game over', () => {
    key(canvas(), ' ');
    bugAtBottom(1);
    run(500);
    fixture.detectChanges();
    (el().querySelector('#try-again') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(game.state().status).toBe('ready');
    expect(el().querySelector('#try-again')).toBeNull();

    key(canvas(), ' ');
    bugAtBottom(1);
    run(500);
    key(canvas(), ' ');
    expect(game.state().status).toBe('ready');
  });

  it('resets and emits locked(false) when the password changes after a lock', () => {
    key(canvas(), ' ');
    game.advance(50);
    game.state.update((s) => ({ ...s, playerX: s.bugs[0].x }));
    key(canvas(), ' ');
    run(1500);
    expect(emitted).toEqual([true]);
    fixture.componentRef.setInput('length', 3);
    fixture.detectChanges();
    expect(game.state().status).toBe('ready');
    expect(emitted).toEqual([true, false]);
  });

  it('does not emit when the password changes before a lock', () => {
    fixture.componentRef.setInput('length', 9);
    fixture.detectChanges();
    expect(game.state().total).toBe(9);
    expect(emitted).toEqual([]);
  });
});
