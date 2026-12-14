import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { StageReview } from '@shared/learner-api';

import { ToastService } from '../../../../shared/components/toast/toast.service';
import { ReviewStore } from '../../state/review.store';
import { OUTCOME_LABEL } from '../../utils/admin-review.util';

/** Every learner's career stages waiting for sign-off: approve or decline each, with history. */
@Component({
  selector: 'app-admin-stages',
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-stages.html',
  styleUrls: ['../admin-review.scss', './admin-stages.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminStages {
  protected readonly review = inject(ReviewStore);
  private readonly toast = inject(ToastService);

  readonly outcomeLabel = OUTCOME_LABEL;

  /** The request being declined, while its note is typed. */
  readonly declining = signal<number | null>(null);
  readonly note = signal('');
  /** The request whose decision failed, and why. */
  readonly failed = signal<{ id: number; message: string } | null>(null);
  readonly busy = signal(false);

  startDecline(id: number): void {
    this.declining.set(id);
    this.note.set('');
    this.failed.set(null);
  }

  async approve(s: StageReview): Promise<void> {
    await this.decide(s, 'approve', '');
  }

  async decline(s: StageReview): Promise<void> {
    if (!this.note().trim()) {
      this.failed.set({
        id: s.id,
        message: 'Say what’s missing, so the learner knows what to do before asking again.',
      });
      return;
    }
    await this.decide(s, 'decline', this.note());
  }

  private async decide(s: StageReview, action: 'approve' | 'decline', note: string) {
    if (this.busy()) return;
    this.busy.set(true);
    const message = await this.review.decide(s.id, { kind: 'stages', action }, note);
    this.busy.set(false);
    if (message) {
      this.failed.set({ id: s.id, message });
      return;
    }
    this.declining.set(null);
    this.toast.show(
      action === 'approve'
        ? `Approved ${s.stageTitle} for ${s.learner.name}. Its ${s.xp} XP now counts.`
        : `Declined ${s.stageTitle} for ${s.learner.name}`,
      action === 'approve' ? 'success' : 'info'
    );
  }
}
