import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import type { Person } from '@shared/mentor-api';
import { QUESTION_MAX, QUESTION_MIN } from '@shared/mentor-rules';

export interface AskTarget {
  person: Person;
  /** What the question is about: a build title, or "General question". */
  subject: string;
  buildId: number | null;
}

export interface AskSubmit {
  target: AskTarget;
  body: string;
}

/** Modal for sending a question. Uses the native <dialog> for focus trapping and Esc to close. */
@Component({
  selector: 'app-ask-dialog',
  templateUrl: './ask-dialog.html',
  styleUrl: './ask-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AskDialog {
  /** Who to ask; null keeps the dialog closed. */
  readonly target = input<AskTarget | null>(null);
  /** An error from the last send, shown under the field. */
  readonly error = input<string | null>(null);
  readonly busy = input(false);

  readonly send = output<AskSubmit>();
  readonly closed = output<void>();

  readonly text = signal('');
  readonly min = QUESTION_MIN;
  readonly max = QUESTION_MAX;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.target()) {
        this.text.set('');
        // jsdom has no showModal; the open attribute is enough there.
        if (!el.open) {
          el.showModal ? el.showModal() : el.setAttribute('open', '');
          // The fields render after the dialog opens, so its own autofocus finds nothing yet.
          setTimeout(() => el.querySelector<HTMLElement>('[autofocus]')?.focus());
        }
      } else if (el.open) {
        el.close();
      }
    });
  }

  submit(event: Event): void {
    event.preventDefault();
    const target = this.target();
    const body = this.text().trim();
    if (!target || body.length < this.min) return;
    this.send.emit({ target, body });
  }
}
