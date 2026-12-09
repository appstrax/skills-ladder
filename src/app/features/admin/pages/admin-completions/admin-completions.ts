import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { CompletionReview, LearnerRef } from '@shared/learner-api';

import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminApiService } from '../../services/admin-api.service';
import { ReviewStore } from '../../state/review.store';
import { OUTCOME_LABEL } from '../../utils/admin-review.util';

type Decision = 'verify' | 'reject';

/** Every learner's finished courses waiting for their proof to be checked, and past reviews. */
@Component({
  selector: 'app-admin-completions',
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-completions.html',
  styleUrl: '../admin-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCompletions {
  protected readonly review = inject(ReviewStore);
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly outcomeLabel = OUTCOME_LABEL;

  /** Learners with onboarding proof waiting, and for which courses, oldest first. */
  readonly onboardingWaiting = computed(() => {
    const byLearner = new Map<number, { learner: LearnerRef; courses: string[] }>();
    for (const o of this.review.queue().onboarding) {
      const entry = byLearner.get(o.learner.id) ?? { learner: o.learner, courses: [] };
      entry.courses.push(o.courseTitle);
      byLearner.set(o.learner.id, entry);
    }
    return [...byLearner.values()];
  });

  /** The completion being decided, and how, while the note is typed. */
  readonly deciding = signal<{ id: number; decision: Decision } | null>(null);
  readonly note = signal('');
  readonly error = signal('');
  readonly busy = signal(false);

  certificateUrl(id: number): string {
    return this.api.certificateUrl(id);
  }

  start(id: number, decision: Decision): void {
    this.deciding.set({ id, decision });
    this.note.set('');
    this.error.set('');
  }

  async confirm(c: CompletionReview): Promise<void> {
    const decision = this.deciding()?.decision;
    if (!decision || this.busy()) return;
    if (decision === 'reject' && !this.note().trim()) {
      this.error.set('Say what’s wrong, so the learner knows what to send instead.');
      return;
    }
    this.busy.set(true);
    const message = await this.review.decide(
      c.id,
      { kind: 'completions', action: decision },
      this.note()
    );
    this.busy.set(false);
    if (message) {
      this.error.set(message);
      return;
    }
    this.deciding.set(null);
    this.toast.show(
      decision === 'verify'
        ? `Verified ${c.courseTitle} for ${c.learner.name}. Its XP now counts.`
        : `Rejected ${c.courseTitle} for ${c.learner.name}`,
      decision === 'verify' ? 'success' : 'info'
    );
  }
}
