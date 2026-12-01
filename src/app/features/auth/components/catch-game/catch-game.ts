import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { CatchState, createCatchGame, movePlayer, tick } from './catch-game.logic';

const WIDTH = 400;
const HEIGHT = 200;

/**
 * Lock-in ritual for the typed email: catch its letters as they fall.
 * It never reads or writes the signup form; it only reports `locked`.
 */
@Component({
  selector: 'app-catch-game',
  template: `
    <canvas
      #canvas
      class="canvas"
      tabindex="0"
      [attr.width]="width"
      [attr.height]="height"
      aria-label="Email lock-in game. Use the left and right arrow keys to catch the falling letters."
      (keydown)="onKey($event)"></canvas>
    <p
      class="status"
      aria-live="polite">
      @if (state().status === 'locked') { LOCKED } @else { CATCH {{ state().next }}/{{
        state().letters.length
      }} }
    </p>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .canvas {
      width: 100%;
      max-width: 400px;
      border: 4px solid var(--px-ink, var(--border));
      background: var(--px-ink, #111);
      image-rendering: pixelated;
    }
    .canvas:focus-visible {
      outline: 3px solid var(--brand);
      outline-offset: 2px;
    }
    .status {
      font-family: var(--font-display);
      font-size: 10px;
      color: var(--muted-foreground);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatchGame {
  readonly email = input.required<string>();
  readonly locked = output<boolean>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly state = signal<CatchState>(createCatchGame(''));

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;
  private lastTime = 0;
  private seeded = false;

  constructor() {
    effect(() => {
      const email = this.email();
      untracked(() => {
        const wasLocked = this.state().status === 'locked';
        this.state.set(createCatchGame(email));
        if (this.seeded && wasLocked) this.locked.emit(false);
        this.seeded = true;
      });
    });

    afterNextRender(() => {
      const loop = (time: number) => {
        this.advance(this.lastTime ? Math.min(time - this.lastTime, 100) : 0);
        this.lastTime = time;
        this.draw();
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  advance(dtMs: number): void {
    const before = this.state();
    const after = tick(before, dtMs);
    this.state.set(after);
    if (before.status === 'playing' && after.status === 'locked') this.locked.emit(true);
  }

  onKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.state.update((s) => movePlayer(s, event.key === 'ArrowLeft' ? -1 : 1));
  }

  private draw(): void {
    const el = this.canvas()?.nativeElement;
    const ctx = el?.getContext?.('2d');
    if (!el || !ctx) return;
    const css = getComputedStyle(el);
    const coin = css.getPropertyValue('--px-coin').trim() || 'gold';
    const brand = css.getPropertyValue('--brand').trim() || 'orange';
    const s = this.state();

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.font = '20px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = coin;
    ctx.fillText(s.letters[s.next] ?? '', (s.letterX / 100) * WIDTH, (s.letterY / 100) * HEIGHT);
    ctx.fillStyle = brand;
    ctx.fillRect((s.playerX / 100) * WIDTH - 20, HEIGHT - 12, 40, 8);
  }
}
