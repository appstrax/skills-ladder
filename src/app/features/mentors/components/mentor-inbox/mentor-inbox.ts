import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import type { MentorInbox as Inbox, MentorRequest, Question } from '@shared/mentor-api';
import { QUESTION_MAX, QUESTION_MIN } from '@shared/mentor-rules';

import { Avatar } from '../../../../shared/components/avatar/avatar';

export interface AnswerSubmit {
  question: Question;
  answer: string;
}

/** Requests and questions sent to me (as a mentor), and the questions I asked. */
@Component({
  selector: 'app-mentor-inbox',
  imports: [Avatar],
  templateUrl: './mentor-inbox.html',
  styleUrl: './mentor-inbox.scss',
  host: { class: 'stack' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MentorInbox {
  readonly inbox = input.required<Inbox>();
  readonly areaName = input.required<(r: MentorRequest) => string>();
  readonly busy = input(false);

  readonly respond = output<{ request: MentorRequest; accept: boolean }>();
  readonly answer = output<AnswerSubmit>();

  readonly drafts = signal<Record<number, string>>({});
  readonly min = QUESTION_MIN;
  readonly max = QUESTION_MAX;

  draft(id: number): string {
    return this.drafts()[id] ?? '';
  }

  setDraft(id: number, text: string): void {
    this.drafts.update((d) => ({ ...d, [id]: text }));
  }

  sendAnswer(event: Event, question: Question): void {
    event.preventDefault();
    const answer = this.draft(question.id).trim();
    if (answer.length < this.min) return;
    this.answer.emit({ question, answer });
  }

  when(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
}
