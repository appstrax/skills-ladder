import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import type { LearnerSnapshot, OnboardingClaim } from '@shared/learner-api';

import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  onboardingStatus,
  OnboardingStatus,
} from '../../../company-onboarding/utils/onboarding-tree.util';
import { AdminApiService } from '../../services/admin-api.service';
import { ReviewStore } from '../../state/review.store';

/** One onboarding course as the admin sees it on a learner's profile. */
interface Row {
  id: string;
  title: string;
  status: OnboardingStatus;
  claim: OnboardingClaim | null;
}

const STATUS_LABEL: Record<OnboardingStatus, string> = {
  todo: 'Not sent',
  waiting: 'Waiting for review',
  'sent-back': 'Sent back',
  verified: 'Verified',
};

/**
 * A learner's company onboarding on their profile: each course, the proof they sent beside what
 * each step asks for, and Verify or Send back for proof waiting for review.
 */
@Component({
  selector: 'app-onboarding-proof',
  imports: [DatePipe],
  templateUrl: './onboarding-proof.html',
  styleUrl: './onboarding-proof.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingProof {
  private readonly catalogue = inject(CourseCatalogueService);
  private readonly review = inject(ReviewStore);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly snapshot = input.required<LearnerSnapshot>();
  readonly learnerName = input.required<string>();
  /** A decision was recorded; the profile reloads to show it. */
  readonly decided = output<void>();

  readonly statusLabel = STATUS_LABEL;

  /** The active courses in order, then archived ones the learner sent proof for. */
  readonly rows = computed<Row[]>(() => {
    const s = this.snapshot();
    const courses = this.catalogue
      .onboarding()
      .filter((c) => !c.archived || s.onboarding[c.id] || s.companyDone.includes(c.id));
    return courses.map((c) => ({
      id: c.id,
      title: c.title,
      status: onboardingStatus(c.id, s.companyDone, s.onboarding),
      claim: s.onboarding[c.id] ?? null,
    }));
  });
  readonly waiting = computed(() => this.rows().filter((r) => r.status === 'waiting').length);

  /** The submission being decided, and how, while the note is typed. */
  readonly deciding = signal<{ id: number; decision: 'verify' | 'reject' } | null>(null);
  readonly note = signal('');
  readonly error = signal('');
  readonly busy = signal(false);

  screenshotUrl(submissionId: number, stepId: string): string {
    return this.api.screenshotUrl(submissionId, stepId);
  }

  start(id: number, decision: 'verify' | 'reject'): void {
    this.deciding.set({ id, decision });
    this.note.set('');
    this.error.set('');
  }

  async confirm(row: Row): Promise<void> {
    const deciding = this.deciding();
    if (!deciding || this.busy()) return;
    if (deciding.decision === 'reject' && !this.note().trim()) {
      this.error.set('Say what needs fixing, so they know what to send instead.');
      return;
    }
    this.busy.set(true);
    const failed = await this.review.decide(
      deciding.id,
      { kind: 'onboarding', action: deciding.decision },
      this.note()
    );
    this.busy.set(false);
    if (failed) return this.error.set(failed);
    this.deciding.set(null);
    this.toast.show(
      deciding.decision === 'verify'
        ? `Verified ${row.title} for ${this.learnerName()}. Its XP now counts.`
        : `Sent ${row.title} back to ${this.learnerName()}`,
      deciding.decision === 'verify' ? 'success' : 'info'
    );
    this.decided.emit();
  }
}
