import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PacmanGame } from './pacman-game';
import { LIVES, STEP_MS } from './pacman-game.logic';

describe('PacmanGame', () => {
  let fixture: ComponentFixture<PacmanGame>;
  let game: PacmanGame;
  let emitted: boolean[];

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    fixture = TestBed.createComponent(PacmanGame);
    fixture.componentRef.setInput('username', 'jane_d');
    game = fixture.componentInstance;
    emitted = [];
    game.locked.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  });

  const canvas = () => fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
  const key = (target: EventTarget, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  /** One pellet, right next to Pac-Man in the direction he is facing. */
  function leaveOnePelletAhead(): void {
    game.state.update((s) => ({
      ...s,
      dir: 'right',
      pellets: [{ x: s.x + 1, y: s.y, letter: 'd' }],
    }));
  }

  it('turns Pac-Man with the arrow keys when the canvas has the key event', () => {
    key(canvas(), 'ArrowUp');
    expect(game.state().dir).toBe('up');
    key(canvas(), 'ArrowLeft');
    expect(game.state().dir).toBe('left');
  });

  it('ignores arrow keys typed anywhere else, such as in a text input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    key(input, 'ArrowUp');
    key(document.body, 'ArrowLeft');
    expect(game.state().dir).toBeNull();
    input.remove();
  });

  it('moves one tile per STEP_MS, not per frame', () => {
    key(canvas(), 'ArrowRight');
    const x = game.state().x;
    game.advance(STEP_MS / 2);
    expect(game.state().x).toBe(x);
    game.advance(STEP_MS / 2);
    expect(game.state().x).toBe(x + 1);
  });

  it('emits locked(true) exactly once when the last pellet is eaten', () => {
    leaveOnePelletAhead();
    game.advance(STEP_MS);
    game.advance(STEP_MS);
    expect(emitted).toEqual([true]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ROOT ACCESS GRANTED');
  });

  it('counts the letters as cracked and invites an ssh before the first move', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('CRACKED 0/6');
    expect(text).toContain('ssh');
  });

  it('resets and emits locked(false) when the username changes after a lock', () => {
    leaveOnePelletAhead();
    game.advance(STEP_MS);
    fixture.componentRef.setInput('username', 'new_name');
    fixture.detectChanges();
    expect(game.state().status).toBe('playing');
    expect(game.state().eaten).toBe(0);
    expect(emitted).toEqual([true, false]);
  });

  it('does not emit when the username changes before a lock', () => {
    fixture.componentRef.setInput('username', 'new_name');
    fixture.detectChanges();
    expect(emitted).toEqual([]);
  });

  /** Puts a ghost on the tile Pac-Man is about to step onto, with one life left. */
  function aboutToBeCaughtOnLastLife(): void {
    game.state.update((s) => ({
      ...s,
      dir: 'right',
      lives: 1,
      ghosts: [{ x: s.x + 1, y: s.y }],
      pellets: [{ x: 1, y: 1, letter: 'j' }],
    }));
  }

  it('shows the lives left', () => {
    expect(fixture.nativeElement.textContent).toContain(`ATTEMPTS ${LIVES}`);
  });

  it('shows ACCESS DENIED with a TRY AGAIN button when the last life is lost, without locking', () => {
    aboutToBeCaughtOnLastLife();
    game.advance(STEP_MS);
    fixture.detectChanges();
    expect(game.state().status).toBe('over');
    expect(fixture.nativeElement.textContent).toContain('ACCESS DENIED');
    expect(fixture.nativeElement.querySelector('#try-again')).not.toBeNull();
    expect(emitted).toEqual([]);
  });

  it('starts a fresh game when TRY AGAIN is pressed', () => {
    aboutToBeCaughtOnLastLife();
    game.advance(STEP_MS);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#try-again') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(game.state().status).toBe('playing');
    expect(game.state().lives).toBe(LIVES);
    expect(fixture.nativeElement.querySelector('#try-again')).toBeNull();
  });

  it('also restarts when Enter is pressed on the canvas after game over', () => {
    aboutToBeCaughtOnLastLife();
    game.advance(STEP_MS);
    key(canvas(), 'Enter');
    expect(game.state().status).toBe('playing');
  });

  it('does not restart on Enter while still playing', () => {
    key(canvas(), 'ArrowRight');
    game.advance(STEP_MS);
    const x = game.state().x;
    key(canvas(), 'Enter');
    expect(game.state().x).toBe(x);
  });

  it('asks for an arrow key before the game starts and hides the hint once playing', () => {
    expect(fixture.nativeElement.textContent).toContain('PRESS AN ARROW KEY');
    key(canvas(), 'ArrowRight');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('PRESS AN ARROW KEY');
  });
});
