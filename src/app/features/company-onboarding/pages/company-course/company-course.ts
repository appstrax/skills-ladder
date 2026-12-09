import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import type { OnboardingStep } from '@shared/catalogue';
import type { NewStepProof, OnboardingClaim, SubmittedStep } from '@shared/learner-api';

import { LearnerApiService } from '../../../../core/services/learner-api.service';
import { SessionStore } from '../../../../core/state/session.store';
import {
  proofLinkError,
  readFileAsBase64,
  screenshotError,
} from '../../../../core/utils/completion-proof.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { onboardingStatus, PROOF_LABEL } from '../../utils/onboarding-tree.util';

/** What the learner has filled in for one step so far. */
interface Draft {
  confirmed: boolean;
  url: string;
  file: File | null;
  /** Object URL previewing `file`. */
  preview: string | null;
}

const EMPTY: Draft = { confirmed: false, url: '', file: null, preview: null };

/**
 * One onboarding course: its steps, what each should show, and the proof the learner sends for
 * them, all at once, for an admin to review. Once sent it shows what was sent and how the review
 * went; proof sent back can be fixed and sent again.
 */
@Component({
  selector: 'app-company-course',
  imports: [DatePipe, RouterLink, Icon],
  templateUrl: './company-course.html',
  styleUrl: './company-course.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyCoursePage {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly api = inject(LearnerApiService);
  protected readonly session = inject(SessionStore);

  /** Route param `:id`. */
  readonly id = input.required<string>();

  readonly proofLabel = PROOF_LABEL;

  readonly course = computed(
    () => this.session.companyCourses().find((c) => c.id === this.id()) ?? null
  );
  /** The latest proof sent; null when none was (or the course was done before proof was asked for). */
  readonly claim = computed<OnboardingClaim | null>(
    () => this.session.onboardingProof()[this.id()] ?? null
  );
  readonly status = computed(() =>
    onboardingStatus(this.id(), this.session.companyDone(), this.session.onboardingProof())
  );
  /** Proof can be sent: never sent, or sent back. */
  readonly editing = computed(() => this.status() === 'todo' || this.status() === 'sent-back');

  /**
   * Each step's proof as filled in. Proof sent back starts from what was sent, so a learner only
   * fixes what's wrong; screenshots are chosen again.
   */
  readonly drafts = linkedSignal<string, Record<string, Draft>>({
    source: () => `${this.id()}:${this.claim()?.id ?? ''}`,
    // Untracked: a reload brings a fresh copy of the same course and claim (the window regains
    // focus after the file picker), which mustn't throw away what's been chosen.
    computation: () => untracked(() => this.initialDrafts()),
  });

  /** Empty proof for each step, or what was sent when it came back. */
  private initialDrafts(): Record<string, Draft> {
    const sent = new Map((this.claim()?.steps ?? []).map((s) => [s.stepId, s]));
    return Object.fromEntries(
      (this.course()?.steps ?? []).map((step) => {
        const proof = sent.get(step.id)?.proof;
        return [
          step.id,
          {
            ...EMPTY,
            confirmed: proof?.kind === 'confirm',
            url: proof?.kind === 'link' ? proof.url : '',
          },
        ];
      })
    );
  }
  /** Problems with a step's proof, shown once the learner tries to send. */
  readonly showErrors = signal(false);
  readonly sending = signal(false);
  readonly sendError = signal<string | null>(null);

  readonly stepErrors = computed(() => {
    const drafts = this.drafts();
    return Object.fromEntries(
      (this.course()?.steps ?? []).map((step) => [
        step.id,
        stepError(step, drafts[step.id] ?? EMPTY),
      ])
    );
  });
  readonly readyCount = computed(
    () => Object.values(this.stepErrors()).filter((e) => e === null).length
  );

  constructor() {
    inject(DestroyRef).onDestroy(() =>
      Object.values(this.drafts()).forEach((d) => d.preview && URL.revokeObjectURL(d.preview))
    );
  }

  draft(stepId: string): Draft {
    return this.drafts()[stepId] ?? EMPTY;
  }

  /** What was sent for a step, for a course waiting for review or verified. */
  sentFor(stepId: string): SubmittedStep | null {
    return this.claim()?.steps.find((s) => s.stepId === stepId) ?? null;
  }

  screenshotUrl(stepId: string): string | null {
    const claim = this.claim();
    return claim ? this.api.screenshotUrl(claim.id, stepId) : null;
  }

  update(stepId: string, change: Partial<Draft>): void {
    this.drafts.update((all) => ({ ...all, [stepId]: { ...(all[stepId] ?? EMPTY), ...change } }));
  }

  pickScreenshot(stepId: string, input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    const old = this.draft(stepId).preview;
    if (old) URL.revokeObjectURL(old);
    this.update(stepId, { file, preview: file ? URL.createObjectURL(file) : null });
  }

  async send(): Promise<void> {
    const course = this.course();
    if (!course || this.sending()) return;
    this.showErrors.set(true);
    this.sendError.set(null);
    if (this.readyCount() < course.steps.length) return;
    this.sending.set(true);
    try {
      const steps = await Promise.all(course.steps.map((step) => this.proofFor(step)));
      const wasUnlocked = this.session.careerUnlocked();
      const failed = await this.session.submitOnboarding(course.id, { steps });
      if (failed) return this.sendError.set(failed);
      this.toast.show(
        !wasUnlocked && this.session.careerUnlocked()
          ? 'Sent for review. Every course is sent, so your career paths are unlocked.'
          : `Sent ${course.title} for review`
      );
      void this.router.navigateByUrl('/company-onboarding');
    } catch {
      this.sendError.set('A screenshot could not be read. Choose it again.');
    } finally {
      this.sending.set(false);
    }
  }

  private async proofFor(step: OnboardingStep): Promise<NewStepProof> {
    const d = this.draft(step.id);
    if (step.proof === 'link') return { stepId: step.id, kind: 'link', url: d.url.trim() };
    if (step.proof === 'screenshot') {
      return { stepId: step.id, kind: 'screenshot', ...(await readFileAsBase64(d.file!)) };
    }
    return { stepId: step.id, kind: 'confirm' };
  }
}

/** Why a step's proof can't be sent yet, or null when it's ready. */
function stepError(step: OnboardingStep, d: Draft): string | null {
  if (step.proof === 'confirm') return d.confirmed ? null : 'Tick this once it’s done.';
  if (step.proof === 'link') {
    return d.url.trim() ? proofLinkError(d.url) : 'Paste the link.';
  }
  return d.file ? screenshotError(d.file) : 'Choose a screenshot.';
}
