import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ArcadeGame, ArcadeTheme } from '../arcade/arcade-game';
import {
  CATCH_RADIUS,
  CatchState,
  createCatchGame,
  movePlayer,
  restart,
  start,
  tick,
} from './catch-game.logic';

const WIDTH = 400;
const HEIGHT = 200;

/**
 * Lock-in ritual for the typed email, styled as a terminal: catch the keystrokes (the letters
 * before the @) as they fall, with three retries. The player presses space to run.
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
      aria-label="Email lock-in game. Press the space bar to start, then use the left and right arrow keys to catch the falling letters. You have three lives."
      (keydown)="onKey($event)"></canvas>
    <p
      class="status"
      aria-live="polite">
      {{ hud() }}
    </p>
    @if (over()) {
    <button
      id="try-again"
      type="button"
      class="btn-form"
      (click)="tryAgain()">
      TRY AGAIN
    </button>
    }
  `,
  styleUrl: '../arcade/arcade-game.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatchGame extends ArcadeGame<CatchState> {
  readonly email = input.required<string>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly state = signal<CatchState>(createCatchGame(''));

  /** The status line. A computed, so the page only re-renders when this text changes. */
  readonly hud = computed(() => {
    const s = this.state();
    switch (s.status) {
      case 'locked':
        return 'COMMIT PUSHED';
      case 'over':
        return 'FATAL: 500 INTERNAL SERVER ERROR';
      case 'ready':
        return `PRESS SPACE TO RUN · RETRIES ${s.lives}`;
      default:
        return `COMMITTED ${s.next}/${s.letters.length} · RETRIES ${s.lives}`;
    }
  });

  protected create(): CatchState {
    return createCatchGame(this.email());
  }

  protected step(state: CatchState, dtMs: number): CatchState {
    return tick(state, dtMs);
  }

  protected restart(state: CatchState): CatchState {
    return restart(state);
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === ' ') {
      event.preventDefault();
      this.state.update((s) => (s.status === 'over' ? restart(s) : start(s)));
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.state.update((s) => movePlayer(s, event.key === 'ArrowLeft' ? -1 : 1));
  }

  protected draw(ctx: CanvasRenderingContext2D, s: CatchState, theme: ArcadeTheme): void {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    // A terminal: a prompt along the top, falling keystrokes, and a steady keyboard key to catch them.
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7dff7d';
    ctx.fillText(`$ git commit -m "${s.letters.slice(0, s.next).join('')}"`, 8, 14);
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.coin;
    ctx.fillText(s.letters[s.next] ?? '', (s.letterX / 100) * WIDTH, (s.letterY / 100) * HEIGHT);
    // The catcher is a steady keyboard key, as wide as the zone that really catches a letter.
    const keyW = ((CATCH_RADIUS * 2) / 100) * WIDTH;
    const keyX = Math.min(WIDTH - keyW, Math.max(0, (s.playerX / 100) * WIDTH - keyW / 2));
    const keyY = HEIGHT - 26;
    ctx.fillStyle = '#10261b';
    ctx.fillRect(keyX, keyY, keyW, 22);
    ctx.strokeStyle = theme.brand;
    ctx.lineWidth = 2;
    ctx.strokeRect(keyX + 1, keyY + 1, keyW - 2, 20);
    ctx.fillStyle = theme.brand;
    ctx.font = 'bold 10px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('ENTER', keyX + keyW / 2, keyY + 12);
    ctx.textBaseline = 'alphabetic';
  }
}
