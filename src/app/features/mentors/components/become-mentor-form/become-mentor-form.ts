import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import type { MyMentorProfile } from '@shared/mentor-api';
import {
  BIO_MAX,
  BIO_MIN,
  MENTOR_TOPICS,
  isMentorKind,
  type MentorKind,
  type MentorProfileInput,
} from '@shared/mentor-rules';

import type { AreaOption } from '../recommend-dialog/recommend-dialog';

/** Opt in as a mentor for a path or topic, and see or stop the areas you already mentor. */
@Component({
  selector: 'app-become-mentor-form',
  templateUrl: './become-mentor-form.html',
  styleUrl: './become-mentor-form.scss',
  host: { class: 'card stack', id: 'become' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BecomeMentorForm {
  readonly paths = input.required<AreaOption[]>();
  readonly profiles = input.required<MyMentorProfile[]>();
  /** Values from a recommendation link (?kind=topic&area=Kubernetes). */
  readonly prefill = input<{ kind: string | null; area: string | null } | null>(null);
  readonly errors = input<Record<string, string>>({});
  readonly busy = input(false);
  readonly areaName = input.required<(kind: MentorKind, area: string) => string>();

  readonly save = output<MentorProfileInput>();
  readonly remove = output<MyMentorProfile>();

  readonly kind = signal<MentorKind>('path');
  readonly area = signal('');
  readonly bio = signal('');
  readonly bioMin = BIO_MIN;
  readonly bioMax = BIO_MAX;

  readonly areas = computed<AreaOption[]>(() =>
    this.kind() === 'path' ? this.paths() : MENTOR_TOPICS.map((t) => ({ id: t, name: t }))
  );
  readonly valid = computed(
    () =>
      !!this.area() && this.bio().trim().length >= BIO_MIN && this.bio().trim().length <= BIO_MAX
  );

  constructor() {
    // Only a new prefill (or a change to the path list) moves the selects; the user's own picks
    // are read untracked so they are never overwritten.
    effect(() => {
      const p = this.prefill();
      const paths = this.paths();
      untracked(() => {
        if (p && isMentorKind(p.kind)) this.kind.set(p.kind);
        const options =
          this.kind() === 'path' ? paths : MENTOR_TOPICS.map((t) => ({ id: t, name: t }));
        const wanted = p?.area && options.some((o) => o.id === p.area) ? p.area : null;
        if (wanted) this.area.set(wanted);
        else if (!options.some((o) => o.id === this.area())) this.area.set(options[0]?.id ?? '');
      });
    });
  }

  setKind(kind: MentorKind): void {
    this.kind.set(kind);
    this.area.set(this.areas()[0]?.id ?? '');
  }

  submit(event: Event): void {
    event.preventDefault();
    if (!this.valid()) return;
    this.save.emit({ kind: this.kind(), area: this.area(), bio: this.bio().trim() });
  }

  /** Called by the page after a successful save. */
  reset(): void {
    this.bio.set('');
  }
}
