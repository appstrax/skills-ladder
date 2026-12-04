import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { DEFAULT_EMAIL_DOMAINS, personalWords, validateSignup } from '@shared/auth-rules';

import { SignupFailure } from '../../../../core/services/auth.service';
import { AuthStore } from '../../../../core/state/auth.store';
import { BugGame } from '../../components/bug-game/bug-game';
import { CatchGame } from '../../components/catch-game/catch-game';
import { PacmanGame } from '../../components/pacman-game/pacman-game';
import { passwordLevel } from '../../components/power-bar/password-level';
import { PowerBar } from '../../components/power-bar/power-bar';
import { TextField } from '../../components/text-field/text-field';
import {
  Field,
  FieldErrors,
  LAST_STAGE,
  STAGES,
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
  imports: [RouterLink, PowerBar, CatchGame, PacmanGame, BugGame, TextField],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Signup {
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly titles = STAGE_TITLES;
  /** Offered next to the "email already registered" message. */
  readonly signInLink = { text: 'Try signing in.', href: '/signin' };
  readonly values = signal<Values>({
    firstName: '',
    lastName: '',
    username: '',
    email: '',
    password: '',
  });
  readonly touched = signal<Partial<Record<Field, boolean>>>({});
  readonly submitted = signal(false);
  readonly serverErrors = signal<FieldErrors>({});
  /** What kind of failure the server reported, so a taken email can offer a sign in link. */
  private readonly serverKind = signal<SignupFailure | null>(null);
  /** True while the server's "email already registered" message is showing. */
  readonly duplicateEmail = computed(
    () => this.serverKind() === 'duplicate' && !!this.serverErrors().email,
  );
  readonly formError = signal('');
  readonly showPassword = signal(false);
  readonly status = signal<'idle' | 'loading' | 'ready'>('idle');
  /** The account that was just created; shown on the ready screen. */
  readonly account = this.authStore.user;

  readonly stage = signal<Stage>(0);
  /** Highest stage the player has reached; the indicator can jump back to any of these. */
  readonly reached = signal<Stage>(0);
  /** The field whose game has been won. A win only holds for the value it was earned on. */
  private readonly lockedField = signal<Field | null>(null);
  /** Bumped on every password edit so a finished bug game resets. */
  readonly passwordVersion = signal(0);
  /** Games only run on desktop-class pointers with motion allowed; otherwise plain stages. */
  readonly gamesEnabled = signal(false);

  /** The person's own details, which a password must not be built from. */
  readonly personal = computed(() => personalWords(this.values()));
  readonly passwordPower = computed(() => passwordLevel(this.values().password, this.personal()));
  readonly reachedStages = computed(() => STAGES.filter((s) => s <= this.reached()));

  readonly clientErrors = computed<FieldErrors>(() => {
    const result = validateSignup(this.values(), DEFAULT_EMAIL_DOMAINS);
    return result.ok ? {} : (result.errors as FieldErrors);
  });

  constructor() {
    const query = typeof window !== 'undefined' ? window.matchMedia?.(GAME_QUERY) : undefined;
    if (!query) return;
    this.gamesEnabled.set(query.matches === true);
    const onChange = (event: { matches: boolean }) => this.gamesEnabled.set(event.matches);
    query.addEventListener?.('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener?.('change', onChange));
  }

  /** Message to show for a field: server message first, then local validation once touched. */
  error(field: Field): string {
    const server = this.serverErrors()[field];
    if (server) return server;
    return this.touched()[field] || this.submitted() ? (this.clientErrors()[field] ?? '') : '';
  }

  set(field: Field, value: string): void {
    this.values.update((v) => ({ ...v, [field]: value }));
    if (this.lockedField() === field) this.lockedField.set(null);
    if (field === 'password') this.passwordVersion.update((v) => v + 1);
    if (this.serverErrors()[field]) {
      this.serverErrors.update(({ [field]: _removed, ...rest }) => rest);
    }
  }

  /** Whether the field's game should be on screen: desktop, and a valid value typed. */
  showGame(field: Field): boolean {
    return (
      this.gamesEnabled() &&
      !this.clientErrors()[field] &&
      this.values()[field] !== ''
    );
  }

  onLocked(field: Field, locked: boolean): void {
    this.lockedField.update((current) => (locked ? field : current === field ? null : current));
  }

  isLocked(field: Field): boolean {
    return this.lockedField() === field;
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
    const to = Math.min(current + 1, LAST_STAGE) as Stage;
    this.reached.update((r) => Math.max(r, to) as Stage);
    this.setStage(to);
  }

  back(): void {
    this.setStage(Math.max(this.stage() - 1, 0) as Stage);
  }

  goTo(stage: Stage): void {
    if (stage <= this.reached()) this.setStage(stage);
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.status() !== 'idle') return;
    if (this.stage() < LAST_STAGE) {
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
    const result = await this.authStore.signup(this.values());

    if (result.ok) {
      this.status.set('ready');
      setTimeout(() => void this.router.navigateByUrl('/onboarding/test'), READY_MS);
      return;
    }

    const { form, ...fields } = result.errors;
    this.serverErrors.set(fields as FieldErrors);
    this.serverKind.set(result.kind);
    this.formError.set(form ?? '');
    this.setStage(earliestErrorStage(fields as FieldErrors) ?? LAST_STAGE);
    this.status.set('idle');
  }

  /** Changes stage and puts keyboard focus on the new stage's first field. */
  private setStage(stage: Stage): void {
    this.stage.set(stage);
    // Games are recreated whenever their stage reopens, so a win never carries over.
    this.lockedField.set(null);
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        root.querySelector<HTMLElement>('input, #start')?.focus();
      },
      { injector: this.injector },
    );
  }
}
