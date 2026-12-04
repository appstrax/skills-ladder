import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import type {
  Build,
  Mentor,
  MentorChoice,
  MentorRequest,
  MyMentorProfile,
} from '@shared/mentor-api';
import {
  areaLabel,
  MAX_TOPIC_MENTORS,
  type MentorKind,
  type MentorProfileInput,
} from '@shared/mentor-rules';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import {
  FilterChips,
  type FilterChipOption,
} from '../../../../shared/components/filter-chips/filter-chips';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { AskDialog, type AskSubmit, type AskTarget } from '../../components/ask-dialog/ask-dialog';
import { BecomeMentorForm } from '../../components/become-mentor-form/become-mentor-form';
import { MentorCard } from '../../components/mentor-card/mentor-card';
import { MentorInbox, type AnswerSubmit } from '../../components/mentor-inbox/mentor-inbox';
import {
  RecommendDialog,
  type AreaOption,
  type RecommendSubmit,
} from '../../components/recommend-dialog/recommend-dialog';
import { MentorsStore, type MentorFilter } from '../../state/mentors.store';

const SECTION_IDS: Record<string, string> = { inbox: 'inbox', asked: 'asked', become: 'become' };

@Component({
  selector: 'app-mentors',
  imports: [
    Avatar,
    FilterChips,
    PageHeader,
    AskDialog,
    BecomeMentorForm,
    MentorCard,
    MentorInbox,
    RecommendDialog,
  ],
  templateUrl: './mentors.html',
  styleUrl: './mentors.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Mentors {
  protected readonly store = inject(MentorsStore);
  protected readonly session = inject(SessionStore);
  private readonly paths = inject(CareerPathsService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  readonly maxTopics = MAX_TOPIC_MENTORS;
  readonly busy = signal(false);
  readonly askTarget = signal<AskTarget | null>(null);
  readonly askError = signal<string | null>(null);
  readonly recommendOpen = signal(false);
  readonly recommendError = signal<string | null>(null);
  readonly becomeErrors = signal<Record<string, string>>({});

  private readonly becomeForm = viewChild(BecomeMentorForm);

  readonly pathOptions = computed<AreaOption[]>(() =>
    this.paths.paths().map((p) => ({ id: p.id, name: p.name }))
  );
  readonly myPathName = computed(() => {
    const id = this.session.myPathId();
    return id ? this.areaName('path', id) : null;
  });
  readonly filterOptions = computed<FilterChipOption<MentorFilter>[]>(() => {
    const c = this.store.counts();
    return [
      { value: 'all', label: `All ${c.all}` },
      { value: 'path', label: `Path mentors ${c.path}` },
      { value: 'topic', label: `Topic mentors ${c.topic}` },
    ];
  });
  readonly prefill = computed(() => {
    const q = this.query();
    return q?.get('tab') === 'become' ? { kind: q.get('kind'), area: q.get('area') } : null;
  });

  /** Display name for an area: a path's name, or the topic itself. */
  readonly areaName = (kind: MentorKind, area: string): string =>
    kind === 'path' ? (this.paths.byId(area)?.name ?? areaLabel(kind, area)) : area;
  readonly requestArea = (r: MentorRequest): string => this.areaName(r.kind, r.area);

  constructor() {
    this.store.load();

    // Notification links carry ?tab=inbox|asked|become: scroll there once the data is in.
    effect(() => {
      const tab = this.query()?.get('tab');
      if (!tab || !this.store.loaded()) return;
      untracked(() => {
        const id = SECTION_IDS[tab];
        setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }));
      });
    });
  }

  setFilter(filter: MentorFilter): void {
    this.store.setFilter(filter);
  }

  async choose(mentor: Mentor): Promise<void> {
    await this.run(() => this.store.choose(mentor));
  }

  async drop(choice: MentorChoice): Promise<void> {
    await this.run(() => this.store.drop(choice.id, choice.mentor.firstName));
  }

  askMentor(mentor: Mentor): void {
    this.openAsk({ person: mentor, subject: 'General question', buildId: null });
  }

  askBuild(build: Build): void {
    this.openAsk({ person: build.by, subject: build.title, buildId: build.id });
  }

  private openAsk(target: AskTarget): void {
    this.askError.set(null);
    this.askTarget.set(target);
  }

  async sendQuestion({ target, body }: AskSubmit): Promise<void> {
    const res = await this.run(() =>
      this.store.ask(
        {
          toUserId: target.person.id,
          buildId: target.buildId,
          subject: target.buildId ? null : target.subject,
          body,
        },
        target.person
      )
    );
    if (res.ok) this.askTarget.set(null);
    else this.askError.set(res.errors['body'] ?? res.errors['form'] ?? 'Could not send that.');
  }

  async respond({ request, accept }: { request: MentorRequest; accept: boolean }): Promise<void> {
    await this.run(() => this.store.respond(request.id, accept, request.mentee));
  }

  async answer({ question, answer }: AnswerSubmit): Promise<void> {
    await this.run(() => this.store.answer(question.id, answer, question.from));
  }

  async saveProfile(input: MentorProfileInput): Promise<void> {
    const res = await this.run(() => this.store.saveProfile(input));
    this.becomeErrors.set(res.ok ? {} : res.errors);
    if (res.ok) this.becomeForm()?.reset();
  }

  async removeProfile(profile: MyMentorProfile): Promise<void> {
    await this.run(() => this.store.removeProfile(profile.id));
  }

  openRecommend(): void {
    this.recommendError.set(null);
    this.recommendOpen.set(true);
  }

  async sendRecommendation(r: RecommendSubmit): Promise<void> {
    const res = await this.run(() =>
      this.store.recommend(
        { toUserId: r.person.id, kind: r.kind, area: r.area, note: r.note },
        r.person
      )
    );
    if (res.ok) this.recommendOpen.set(false);
    else this.recommendError.set(Object.values(res.errors)[0] ?? 'Could not send that.');
  }

  scrollToBecome(): void {
    document.getElementById('become')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** One change at a time: buttons disable while it runs. */
  private async run<T extends { ok: boolean }>(work: () => Promise<T>): Promise<T> {
    this.busy.set(true);
    try {
      return await work();
    } finally {
      this.busy.set(false);
    }
  }
}
