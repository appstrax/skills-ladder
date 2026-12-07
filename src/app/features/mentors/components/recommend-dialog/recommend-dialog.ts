import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import type { Person } from '@shared/mentor-api';
import { MENTOR_TOPICS, NOTE_MAX, type MentorKind } from '@shared/mentor-rules';

import { Avatar } from '../../../../shared/components/avatar/avatar';
import { MentorsStore } from '../../state/mentors.store';

export interface AreaOption {
  id: string;
  name: string;
}

export interface RecommendSubmit {
  person: Person;
  kind: MentorKind;
  area: string;
  note: string;
}

/** Modal: find a colleague and suggest they mentor a path or topic. */
@Component({
  selector: 'app-recommend-dialog',
  imports: [Avatar],
  templateUrl: './recommend-dialog.html',
  styleUrl: '../ask-dialog/ask-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecommendDialog {
  private readonly store = inject(MentorsStore);

  readonly open = input(false);
  readonly paths = input.required<AreaOption[]>();
  readonly error = input<string | null>(null);
  readonly busy = input(false);

  readonly send = output<RecommendSubmit>();
  readonly closed = output<void>();

  readonly query = signal('');
  readonly results = signal<Person[]>([]);
  readonly person = signal<Person | null>(null);
  readonly kind = signal<MentorKind>('topic');
  readonly area = signal<string>(MENTOR_TOPICS[0]);
  readonly note = signal('');
  readonly noteMax = NOTE_MAX;
  readonly topics = MENTOR_TOPICS;

  readonly areas = computed<AreaOption[]>(() =>
    this.kind() === 'path' ? this.paths() : this.topics.map((t) => ({ id: t, name: t }))
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private searchSeq = 0;

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      // A search left running from the last time the dialog was open must not fill this one.
      untracked(() => this.cancelSearch());
      if (this.open()) {
        this.query.set('');
        this.results.set([]);
        this.person.set(null);
        this.note.set('');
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

  onQuery(value: string): void {
    this.query.set(value);
    this.person.set(null);
    this.cancelSearch();
    const q = value.trim();
    if (q.length < 2) {
      this.results.set([]);
      return;
    }
    // Debounced, and only the newest answer wins.
    const seq = ++this.searchSeq;
    this.searchTimer = setTimeout(async () => {
      const people = await this.store.searchPeople(q);
      if (seq === this.searchSeq) this.results.set(people);
    }, 250);
  }

  /** Drops a pending search, so its late reply can't refill the list. */
  private cancelSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchSeq++;
  }

  pick(p: Person): void {
    this.cancelSearch();
    this.person.set(p);
    this.query.set(`${p.firstName} ${p.lastName}`);
    this.results.set([]);
  }

  setKind(kind: MentorKind): void {
    this.kind.set(kind);
    this.area.set(this.areas()[0]?.id ?? '');
  }

  submit(event: Event): void {
    event.preventDefault();
    const person = this.person();
    if (!person || !this.area()) return;
    this.send.emit({ person, kind: this.kind(), area: this.area(), note: this.note().trim() });
  }
}
