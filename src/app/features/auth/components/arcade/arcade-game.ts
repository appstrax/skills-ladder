import {
  DestroyRef,
  Directive,
  ElementRef,
  WritableSignal,
  computed,
  afterNextRender,
  effect,
  inject,
  output,
  untracked,
  viewChild,
} from '@angular/core';

export interface ArcadeTheme {
  coin: string;
  brand: string;
}

/**
 * What every lock-in game shares: the animation loop, resetting when its inputs change, and
 * reporting `locked`. A game supplies its inputs, its rules (`create`, `step`, `restart`) and its
 * drawing. It must have a `<canvas #canvas>` in its template.
 */
@Directive()
export abstract class ArcadeGame<S extends { status: string }> {
  readonly locked = output<boolean>();

  abstract readonly state: WritableSignal<S>;

  /** True once the game is over. Its own computed, so templates only update when this flips. */
  readonly over = computed(() => this.state().status === 'over');

  protected readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  /** A fresh game from the current inputs. Read the inputs here: a change resets the game. */
  protected abstract create(): S;
  /** Moves the game on by `dtMs`. */
  protected abstract step(state: S, dtMs: number): S;
  /** A fresh game for the same inputs, after game over. */
  protected abstract restart(state: S): S;
  protected abstract draw(ctx: CanvasRenderingContext2D, state: S, theme: ArcadeTheme): void;

  private frame = 0;
  private lastTime = 0;
  private lastDrawn: S | undefined;
  private theme: ArcadeTheme | undefined;
  private seeded = false;

  constructor() {
    effect(() => {
      const fresh = this.create();
      untracked(() => {
        const wasLocked = this.state().status === 'locked';
        this.state.set(fresh);
        if (this.seeded && wasLocked) this.locked.emit(false);
        this.seeded = true;
      });
    });

    afterNextRender(() => {
      const loop = (time: number) => {
        this.advance(this.lastTime ? Math.min(time - this.lastTime, 100) : 0);
        this.lastTime = time;
        this.paint();
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  advance(dtMs: number): void {
    const before = this.state();
    const after = this.step(before, dtMs);
    this.state.set(after);
    if (before.status === 'playing' && after.status === 'locked') this.locked.emit(true);
  }

  tryAgain(): void {
    this.state.update((s) => this.restart(s));
  }

  /** Redraws while playing, and once more whenever the state changes (so a finished game is drawn once). */
  private paint(): void {
    const state = this.state();
    if (state.status !== 'playing' && state === this.lastDrawn) return;
    const el = this.canvas()?.nativeElement;
    const ctx = el?.getContext?.('2d');
    if (!el || !ctx) return;
    this.theme ??= {
      coin: getComputedStyle(el).getPropertyValue('--px-coin').trim() || 'gold',
      brand: getComputedStyle(el).getPropertyValue('--brand').trim() || 'orange',
    };
    this.draw(ctx, state, this.theme);
    this.lastDrawn = state;
  }
}
