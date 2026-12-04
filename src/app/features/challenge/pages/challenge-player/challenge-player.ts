import { LowerCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { WEEKLY_CHALLENGE } from '../../data/weekly-challenge.data';
import { ChallengeFix, StageState } from '../../models/challenge.model';

type Phase = 'running' | 'fault' | 'won' | 'lost';

/** How long each stage "runs" before it passes or fails. */
const STAGE_MS = 650;

@Component({
  selector: 'app-challenge-player',
  imports: [LowerCasePipe, RouterLink, Icon],
  templateUrl: './challenge-player.html',
  styleUrl: './challenge-player.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengePlayer implements OnInit {
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly challenge = WEEKLY_CHALLENGE;
  readonly hearts = Array.from({ length: WEEKLY_CHALLENGE.lives }, (_, i) => i);

  readonly phase = signal<Phase>('running');
  readonly stages = signal<StageState[]>(this.challenge.stages.map(() => 'idle'));
  readonly faultIndex = signal(0);
  readonly lives = signal(this.challenge.lives);
  readonly secondsLeft = signal(this.challenge.minutes * 60);
  /** Fix indexes tried on the current fault. */
  readonly tried = signal<number[]>([]);
  readonly fixed = signal(false);
  readonly lastPick = signal<ChallengeFix | null>(null);
  /** Whether finishing awarded XP (false when this week's challenge was already done). */
  readonly awarded = signal(false);
  readonly timedOut = signal(false);

  readonly fault = computed(() => this.challenge.faults[this.faultIndex()]);
  readonly faultStage = computed(() => this.challenge.stages.indexOf(this.fault().stage));
  readonly clock = computed(() => {
    const s = this.secondsLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  readonly passedCount = computed(() => this.stages().filter((s) => s === 'passed').length);

  private timers: ReturnType<typeof setTimeout>[] = [];
  private tick?: ReturnType<typeof setInterval>;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopAll());
  }

  ngOnInit(): void {
    this.start();
  }

  /** Highlights the lines that explain the failure. */
  isError(line: string): boolean {
    return /ERR|Error|FAIL|Received/.test(line);
  }

  pick(index: number): void {
    if (this.fixed() || this.tried().includes(index) || this.phase() !== 'fault') return;
    const fix = this.fault().fixes[index];
    this.tried.update((t) => [...t, index]);
    this.lastPick.set(fix);

    if (fix.correct) {
      this.fixed.set(true);
      return;
    }
    this.lives.update((n) => n - 1);
    if (this.lives() === 0) this.end('lost');
  }

  rerun(): void {
    const from = this.faultStage();
    this.faultIndex.update((i) => i + 1);
    this.tried.set([]);
    this.fixed.set(false);
    this.lastPick.set(null);
    this.runFrom(from);
  }

  start(): void {
    this.stopAll();
    this.phase.set('running');
    this.stages.set(this.challenge.stages.map(() => 'idle'));
    this.faultIndex.set(0);
    this.lives.set(this.challenge.lives);
    this.secondsLeft.set(this.challenge.minutes * 60);
    this.tried.set([]);
    this.fixed.set(false);
    this.lastPick.set(null);
    this.timedOut.set(false);

    this.tick = setInterval(() => {
      this.secondsLeft.update((s) => s - 1);
      if (this.secondsLeft() <= 0) {
        this.timedOut.set(true);
        this.end('lost');
      }
    }, 1000);
    this.runFrom(0);
  }

  /** Runs stages one after another until one has an unfixed fault or all pass. */
  private runFrom(index: number): void {
    this.phase.set('running');
    this.setStages(index, 'running', 'idle');

    this.later(() => {
      const fault = this.challenge.faults[this.faultIndex()];
      if (fault && this.challenge.stages[index] === fault.stage) {
        this.setStages(index, 'failed', 'blocked');
        this.phase.set('fault');
        return;
      }
      this.updateStage(index, 'passed');
      if (index + 1 < this.challenge.stages.length) {
        this.runFrom(index + 1);
      } else {
        this.end('won');
      }
    });
  }

  private end(result: 'won' | 'lost'): void {
    this.stopAll();
    this.phase.set(result);
    if (result === 'won') {
      const awarded = this.session.completeWeeklyChallenge(this.challenge.xp);
      this.awarded.set(awarded);
      if (awarded) this.toast.show(`Pipeline green. +${this.challenge.xp} XP`);
    }
  }

  /** Sets one stage's state and every later stage to `rest`. */
  private setStages(index: number, state: StageState, rest: StageState): void {
    this.stages.update((all) =>
      all.map((s, i) => (i < index ? s : i === index ? state : rest))
    );
  }

  private updateStage(index: number, state: StageState): void {
    this.stages.update((all) => all.map((s, i) => (i === index ? state : s)));
  }

  private later(fn: () => void): void {
    this.timers.push(setTimeout(fn, STAGE_MS));
  }

  private stopAll(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    clearInterval(this.tick);
  }
}
