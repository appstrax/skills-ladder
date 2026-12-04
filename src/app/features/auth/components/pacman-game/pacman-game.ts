import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ArcadeGame } from '../arcade/arcade-game';
import {
  COLS,
  Direction,
  GHOST_NAMES,
  MAZE,
  PacmanState,
  ROWS,
  advance,
  createPacmanGame,
  restart,
  setDirection,
} from './pacman-game.logic';

const TILE = 28;
const WIDTH = COLS * TILE;
const HEIGHT = ROWS * TILE;

/** The maze never changes, so its wall tiles are listed once. */
const WALLS = MAZE.flatMap((row, y) =>
  Array.from(row, (c, x) => ({ c, x, y })).filter((t) => t.c === '#'),
);

const labelWidths = new Map<string, number>();
/** Width of a ghost's name label, measured once per name (the font is fixed). */
function labelWidth(ctx: CanvasRenderingContext2D, name: string): number {
  let width = labelWidths.get(name);
  if (width === undefined) {
    width = ctx.measureText(name).width + 6;
    labelWidths.set(name, width);
  }
  return width;
}

const KEYS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/**
 * Lock-in ritual for the typed username: a hacker breaks into the system, cracking the letters
 * while the Firewall and Antivirus chase him.
 * It never reads or writes the signup form; it only reports `locked`.
 */
@Component({
  selector: 'app-pacman-game',
  template: `
    <canvas
      #canvas
      class="canvas"
      tabindex="0"
      [attr.width]="width"
      [attr.height]="height"
      aria-label="Username lock-in game. Use the arrow keys to steer the hacker and crack the letters while the Firewall and Antivirus chase you."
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
  styles: `
    :host {
      --arcade-border: #1f8f5f;
      --arcade-bg: #020b08;
      --arcade-max: 420px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PacmanGame extends ArcadeGame<PacmanState> {
  readonly username = input.required<string>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly state = signal<PacmanState>(createPacmanGame(''));

  /** The status line. A computed, so the page only re-renders when this text changes. */
  readonly hud = computed(() => {
    const s = this.state();
    if (s.status === 'locked') return 'ROOT ACCESS GRANTED';
    if (s.status === 'over') return 'ACCESS DENIED';
    const hint = s.dir ? '' : ' · PRESS AN ARROW KEY TO ssh';
    return `CRACKED ${s.eaten}/${s.letters.length} · ATTEMPTS ${s.lives}${hint}`;
  });

  protected create(): PacmanState {
    return createPacmanGame(this.username());
  }

  /** Moves the game on: Pac-Man every STEP_MS, the ghosts at their (speeding up) interval. */
  protected step(state: PacmanState, dtMs: number): PacmanState {
    return advance(state, dtMs);
  }

  protected restart(state: PacmanState): PacmanState {
    return restart(state);
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.state().status === 'over') {
      event.preventDefault();
      this.tryAgain();
      return;
    }
    const dir = KEYS[event.key];
    if (!dir) return;
    event.preventDefault();
    this.state.update((s) => setDirection(s, dir));
  }

  protected draw(ctx: CanvasRenderingContext2D, s: PacmanState): void {
    const now = performance.now();
    const cx = (tile: number) => tile * TILE + TILE / 2;

    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    // The system: solid walls with a bright edge, so the corridors are easy to see.
    ctx.fillStyle = '#0a2a4a';
    for (const { x, y } of WALLS) ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = '#2f8bff';
    ctx.lineWidth = 2;
    for (const { x, y } of WALLS) ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);

    // The letters to crack: big, bright characters on a dark chip.
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of s.pellets) {
      ctx.fillStyle = '#0d3b2a';
      ctx.fillRect(p.x * TILE + 4, p.y * TILE + 4, TILE - 8, TILE - 8);
      ctx.fillStyle = '#eafff2';
      ctx.fillText(p.letter, cx(p.x), cx(p.y) + 1);
    }

    // The defences: a ghost shape with eyes, and its name on a dark label.
    const ghostColors = ['#ff3b3b', '#ff5fd2'];
    s.ghosts.forEach((g, i) => {
      const left = g.x * TILE + 3;
      const right = g.x * TILE + TILE - 3;
      const bottom = g.y * TILE + TILE - 3;
      const mid = cx(g.x);
      ctx.fillStyle = ghostColors[i % ghostColors.length];
      ctx.beginPath();
      ctx.arc(mid, g.y * TILE + TILE / 2 - 1, (right - left) / 2, Math.PI, 0);
      ctx.lineTo(right, bottom);
      ctx.lineTo(left + (right - left) * 0.75, bottom - 4);
      ctx.lineTo(mid, bottom);
      ctx.lineTo(left + (right - left) * 0.25, bottom - 4);
      ctx.lineTo(left, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mid - 6, g.y * TILE + 8, 4, 6);
      ctx.fillRect(mid + 2, g.y * TILE + 8, 4, 6);
      const name = GHOST_NAMES[i % GHOST_NAMES.length];
      ctx.font = 'bold 9px monospace';
      const w = labelWidth(ctx, name);
      const lx = Math.min(WIDTH - w, Math.max(0, mid - w / 2));
      ctx.fillStyle = '#000000cc';
      ctx.fillRect(lx, g.y * TILE - 8, w, 11);
      ctx.fillStyle = ghostColors[i % ghostColors.length];
      ctx.textAlign = 'left';
      ctx.fillText(name, lx + 3, g.y * TILE - 2);
      ctx.textAlign = 'center';
    });

    // The hacker: a neon green chomper facing the way he is heading.
    const angle = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[s.dir ?? 'right'];
    const mouth = 0.15 + 0.3 * Math.abs(Math.sin(now / 120));
    const r = TILE / 2 - 2;
    ctx.fillStyle = '#39ff14';
    ctx.beginPath();
    ctx.moveTo(cx(s.x), cx(s.y));
    ctx.arc(cx(s.x), cx(s.y), r, angle + mouth * Math.PI, angle + (2 - mouth) * Math.PI);
    ctx.closePath();
    ctx.fill();
  }
}
