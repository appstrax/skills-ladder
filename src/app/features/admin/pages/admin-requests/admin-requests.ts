import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { RequestReview } from '@shared/learner-api';

import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { formatRand } from '../../../../core/utils/format.util';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { ReviewStore } from '../../state/review.store';
import { OUTCOME_LABEL } from '../../utils/admin-review.util';

/** Every learner's course requests: approve or deny each, and see past decisions. */
@Component({
  selector: 'app-admin-requests',
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-requests.html',
  styleUrl: '../admin-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminRequests {
  protected readonly review = inject(ReviewStore);
  protected readonly catalogue = inject(CourseCatalogueService);
  private readonly toast = inject(ToastService);

  readonly outcomeLabel = OUTCOME_LABEL;
  readonly formatRand = formatRand;

  /** The request being denied, while its reason is typed. */
  readonly denying = signal<number | null>(null);
  readonly reason = signal('');
  /** The request whose decision failed, and why. */
  readonly failed = signal<{ id: number; message: string } | null>(null);
  readonly busy = signal(false);

  startDeny(id: number): void {
    this.denying.set(id);
    this.reason.set('');
    this.failed.set(null);
  }

  async approve(r: RequestReview): Promise<void> {
    await this.decide(r, 'approve', '');
  }

  async deny(r: RequestReview): Promise<void> {
    await this.decide(r, 'deny', this.reason());
  }

  private async decide(r: RequestReview, action: 'approve' | 'deny', note: string) {
    if (this.busy()) return;
    this.busy.set(true);
    const message = await this.review.decide(r.id, { kind: 'requests', action }, note);
    this.busy.set(false);
    if (message) {
      this.failed.set({ id: r.id, message });
      return;
    }
    this.denying.set(null);
    this.toast.show(
      action === 'approve'
        ? `Approved ${r.courseTitle} for ${r.learner.name}. They can start it now.`
        : `Denied ${r.courseTitle} for ${r.learner.name}`,
      action === 'approve' ? 'success' : 'info'
    );
  }
}
