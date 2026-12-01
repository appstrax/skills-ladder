import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { DEFAULT_EMAIL_DOMAINS, validateSignup } from '@shared/auth-rules';

import { AuthService } from '../../../../core/services/auth.service';
import { AuthStore } from '../../../../core/state/auth.store';
import { CatchGame } from '../../components/catch-game/catch-game';
import { InitialsPicker } from '../../components/initials-picker/initials-picker';
import { PowerBar } from '../../components/power-bar/power-bar';
import {
  Field,
  FieldErrors,
  STAGE_FIELDS,
  STAGE_TITLES,
  Stage,
  earliestErrorStage,
  stageHasErrors,
} from './signup-stages';

type Values = Record<Field, string>;

const READY_MS = 1200;
const GAME_QUERY = '(min-width: 768px) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

@Component({
  selector: 'app-signup',
  imports: [RouterLink, PowerBar, CatchGame, InitialsPicker],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Signup {
  private readonly auth = inject(AuthService);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly titles = STAGE_TITLES;
  readonly values = signal<Values>({ firstName: '', lastName: '', email: '', password: '' });
  readonly touched = signal<Partial<Record<Field, boolean>>>({});
  readonly submitted = signal(false);
  readonly serverErrors = signal<FieldErrors>({});
  readonly duplicateEmail = signal(false);
  readonly formError = signal('');
  readonly showPassword = signal(false);
  readonly status = signal<'idle' | 'loading' | 'ready'>('idle');
  /** The account that was just created; shown on the ready screen. */
  readonly account = this.authStore.user;

  readonly stage = signal<Stage>(0);
  /** Highest stage the player has reached; the indicator can jump back to any of these. */
  readonly reached = signal<Stage>(0);
  readonly emailLocked = signal(false);
  readonly skipGame = signal(false);
  /** Games only run on desktop-class pointers with motion allowed; otherwise plain stages. */
  readonly gamesEnabled =
    typeof window !== 'undefined' && window.matchMedia?.(GAME_QUERY)?.matches === true;

  readonly reachedStages = computed(() =>
    ([0, 1, 2, 3] as Stage[]).filter((s) => s <= this.reached()),
  );
  readonly initials = computed(
    () => (this.values().firstName[0] ?? '') + (this.values().lastName[0] ?? ''),
  );

  private readonly clientErrors = computed<FieldErrors>(() => {
    const result = validateSignup(this.values(), DEFAULT_EMAIL_DOMAINS);
    return result.ok ? {} : (result.errors as FieldErrors);
  });

  /** Message to show for a field: server message first, then local validation once touched. */
  error(field: Field): string {
    const server = this.serverErrors()[field];
    if (server) return server;
    return this.touched()[field] || this.submitted() ? (this.clientErrors()[field] ?? '') : '';
  }

  set(field: Field, value: string): void {
    this.values.update((v) => ({ ...v, [field]: value }));
    if (field === 'email') this.emailLocked.set(false);
    if (this.serverErrors()[field]) {
      this.serverErrors.update(({ [field]: _removed, ...rest }) => rest);
      if (field === 'email') this.duplicateEmail.set(false);
    }
  }

  touch(field: Field): void {
    this.touched.update((t) => ({ ...t, [field]: true }));
  }

  next(): void {
    const current = this.stage();
    this.touched.update((t) => ({
      ...t,
      ...Object.fromEntries(STAGE_FIELDS[current].map((f) => [f, true])),
    }));
    if (stageHasErrors(current, { ...this.clientErrors(), ...this.serverErrors() })) return;
    this.goTo(Math.min(current + 1, 3) as Stage, true);
  }

  back(): void {
    this.setStage(Math.max(this.stage() - 1, 0) as Stage);
  }

  goTo(stage: Stage, advancing = false): void {
    if (!advancing && stage > this.reached()) return;
    this.setStage(stage);
    if (stage > this.reached()) this.reached.set(stage);
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.status() !== 'idle') return;
    if (this.stage() < 3) {
      this.next();
      return;
    }

    this.submitted.set(true);
    this.formError.set('');
    const early = earliestErrorStage(this.clientErrors());
    if (early !== null) {
      this.setStage(early);
      return;
    }

    this.status.set('loading');
    const result = await this.auth.signup(this.values());

    if (result.ok) {
      this.authStore.setUser(result.user);
      this.status.set('ready');
      setTimeout(() => void this.router.navigateByUrl('/onboarding/test'), READY_MS);
      return;
    }

    const { form, ...fields } = result.errors;
    this.serverErrors.set(fields as FieldErrors);
    this.duplicateEmail.set(result.kind === 'duplicate');
    this.formError.set(form ?? '');
    this.setStage(earliestErrorStage(fields as FieldErrors) ?? 3);
    this.status.set('idle');
  }

  /** Changes stage and puts keyboard focus on the new stage's first field. */
  private setStage(stage: Stage): void {
    this.stage.set(stage);
    // The game is recreated whenever the email stage reopens, so a lock never carries over.
    if (stage !== 1) this.emailLocked.set(false);
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        root.querySelector<HTMLElement>('input, #start')?.focus();
      },
      { injector: this.injector },
    );
  }
}
