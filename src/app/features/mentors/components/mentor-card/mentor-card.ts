import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { Mentor } from '@shared/mentor-api';

import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { BLOCKED_LABELS, type MentorCardState } from '../../utils/mentor-card-state';

/** One mentor: who, what they mentor, a short bio, and the choose / ask buttons. */
@Component({
  selector: 'app-mentor-card',
  imports: [Avatar, Icon],
  templateUrl: './mentor-card.html',
  styleUrl: './mentor-card.scss',
  host: {
    class: 'card stack',
    '[class.is-chosen]': "state() === 'chosen'",
    '[attr.data-kind]': 'mentor().kind',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MentorCard {
  readonly mentor = input.required<Mentor>();
  readonly state = input.required<MentorCardState>();
  /** Display name of the area (a path's name, or the topic). */
  readonly areaName = input.required<string>();
  readonly busy = input(false);

  readonly choose = output<void>();
  readonly ask = output<void>();

  readonly name = computed(() => `${this.mentor().firstName} ${this.mentor().lastName}`);
  readonly kindLabel = computed(() => (this.mentor().kind === 'path' ? 'Path' : 'Topic'));
  readonly chooseLabel = computed(() =>
    this.mentor().kind === 'path' ? 'Choose as path mentor' : 'Add topic mentor'
  );
  readonly chosenLabel = computed(() =>
    this.mentor().kind === 'path' ? 'Your path mentor' : 'Your topic mentor'
  );
  readonly blockedLabel = computed(() => {
    const s = this.state();
    return s === 'choose' || s === 'chosen' ? '' : BLOCKED_LABELS[s];
  });
  readonly meta = computed(() => {
    const m = this.mentor();
    const mentees = `${m.mentees} ${m.mentees === 1 ? 'mentee' : 'mentees'}`;
    const answered = `${m.answered} ${m.answered === 1 ? 'question' : 'questions'} answered`;
    return m.kind === 'path' ? `${mentees} · ${answered}` : answered;
  });
}
