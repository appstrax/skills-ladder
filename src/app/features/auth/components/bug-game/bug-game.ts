import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ArcadeGame, ArcadeTheme } from '../arcade/arcade-game';
import { BugState, Level, createBugGame, fire, movePlayer, restart, start, tick } from './bug-game.logic';

const WIDTH = 400;
const HEIGHT = 240;
const BUG_NAMES = [
  'NullPointer',
  'off-by-one',
  'race condition',
  'memory leak',
  'infinite loop',
  'segfault',
  'stack overflow',
  'undefined',
  'deadlock',
  'heisenbug',
];

/**
 * Lock-in ritual for the password: squash one bug per character before they reach production.
 * It is given only the password's length and strength level, never the password itself, and it
 * only reports `locked`. A stronger password earns more uptime (lives) and a faster weapon.
 */
@Component({
  selector: 'app-bug-game',
  template: `
    <canvas
      #canvas
      class="canvas"
      tabindex="0"
      [attr.width]="width"
      [attr.height]="height"
      aria-label="Password lock-in game. Press the space bar to start, use the left and right arrow keys to move and the space bar to squash bugs. Do not let bugs reach production."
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
export class BugGame extends ArcadeGame<BugState> {
  /** How many characters the password has (one bug each). Never the password itself. */
  readonly length = input.required<number>();
  /** Password strength, 0 to 4. */
  readonly level = input.required<Level>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly state = signal<BugState>(createBugGame(1, 0));

  /** The status line. A computed, so the page only re-renders when this text changes. */
  readonly hud = computed(() => {
    const s = this.state();
    if (s.status === 'locked') return 'BUILD PASSING';
    if (s.status === 'over') return 'PRODUCTION IS DOWN';
    const perks = `UPTIME ${s.lives} · WEAPON LV ${s.level}`;
    return s.status === 'ready'
      ? `PRESS SPACE TO START · ${perks}`
      : `SQUASHED ${s.squashed}/${s.total} · ${perks}`;
  });

  protected create(): BugState {
    return createBugGame(this.length(), this.level());
  }

  protected step(state: BugState, dtMs: number): BugState {
    return tick(state, dtMs);
  }

  protected restart(state: BugState): BugState {
    return restart(state);
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === ' ') {
      event.preventDefault();
      this.state.update((s) => {
        if (s.status === 'over') return restart(s);
        return s.status === 'ready' ? start(s) : fire(s);
      });
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.state.update((s) => movePlayer(s, event.key === 'ArrowLeft' ? -1 : 1));
  }

  protected draw(ctx: CanvasRenderingContext2D, s: BugState, theme: ArcadeTheme): void {
    const px = (v: number) => (v / 100) * WIDTH;
    const py = (v: number) => (v / 100) * HEIGHT;

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = 'center';
    ctx.font = '18px monospace';
    ctx.fillStyle = '#7dff7d';
    for (const b of s.bugs) ctx.fillText('🐛', px(b.x), py(b.y) + 14);
    ctx.font = '9px monospace';
    ctx.fillStyle = theme.coin;
    for (const b of s.bugs) ctx.fillText(BUG_NAMES[b.id % BUG_NAMES.length], px(b.x), py(b.y) + 26);
    ctx.fillStyle = theme.coin;
    for (const bullet of s.bullets) ctx.fillRect(px(bullet.x) - 2, py(bullet.y), 4, 10);
    ctx.fillStyle = theme.brand;
    ctx.fillRect(px(s.playerX) - 16, HEIGHT - 14, 32, 8);
    ctx.fillRect(px(s.playerX) - 3, HEIGHT - 20, 6, 8);
  }
}
