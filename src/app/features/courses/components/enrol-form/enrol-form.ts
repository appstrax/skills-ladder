import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { SessionStore } from '../../../../core/state/session.store';
import { formatRand } from '../../../../core/utils/format.util';
import { ToastService } from '../../../../shared/components/toast/toast.service';

/** Asks an admin for a paid course, with a reason and a preferred start. */
@Component({
  selector: 'app-enrol-form',
  templateUrl: './enrol-form.html',
  styleUrl: './enrol-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnrolForm {
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly courseId = input.required<string>();
  readonly title = input.required<string>();
  readonly price = input.required<number>();

  /** The request was sent. */
  readonly sent = output<void>();
  readonly cancelled = output<void>();

  readonly startOptions = ['As soon as possible', 'Next week', 'Next month', 'Next quarter'];
  readonly reason = signal('');
  readonly start = signal(this.startOptions[0]);
  readonly error = signal('');
  readonly sending = signal(false);
  readonly priceLabel = computed(() => formatRand(this.price()));

  private readonly reasonBox = viewChild.required<ElementRef<HTMLTextAreaElement>>('reasonBox');

  constructor() {
    // Opened below the fold in the drawer: focusing the reason brings the form into view.
    afterNextRender(() => this.reasonBox().nativeElement.focus());
  }

  async send(): Promise<void> {
    const reason = this.reason().trim();
    if (reason.length < 10) {
      this.error.set('Say in a sentence why you want this course, so your manager can approve it.');
      return;
    }
    if (this.sending()) return;
    this.sending.set(true);
    const failed = await this.session.requestEnrolment({
      courseId: this.courseId(),
      reason,
      start: this.start(),
    });
    this.sending.set(false);
    if (failed) {
      this.error.set(failed);
      return;
    }
    this.error.set('');
    // Shown here, so the learner hears about it even if the form has closed meanwhile.
    this.toast.show('Enrolment request sent to your manager');
    this.sent.emit();
  }
}
