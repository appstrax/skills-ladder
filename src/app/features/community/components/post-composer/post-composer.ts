import { Router } from '@angular/router';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { ComposedKind } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import {
  bodyMaxFor,
  KIND_LABEL,
  labelKey,
  MAX_TAGS,
  NOTE_MAX,
  parseTags,
  TITLE_MAX,
  TOPIC_LABELS,
} from '../../utils/community.util';
import { MyAvatar } from '../../../../shared/components/my-avatar/my-avatar';

interface KindOption {
  kind: ComposedKind;
  icon: IconName;
  /** On the button under "Start a post". */
  action: string;
  placeholder: string;
}

/** "Start a post": a bar at the top of the feed that opens into the full form. */
@Component({
  selector: 'app-post-composer',
  imports: [MyAvatar, Icon],
  templateUrl: './post-composer.html',
  styleUrl: './post-composer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostComposer {
  private readonly store = inject(CommunityStore);
  private readonly catalogue = inject(CourseCatalogueService);
  private readonly paths = inject(CareerPathsService);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);

  /** Blogs are written on their own page, so they are not a type in the quick form. */
  readonly formOptions = computed(() => this.options.filter((o) => o.kind !== 'blog'));

  readonly options: KindOption[] = [
    { kind: 'completed', icon: 'trophy', action: 'Completed a course', placeholder: 'How did it go? What did you learn?' },
    { kind: 'starting', icon: 'play', action: 'Starting a course', placeholder: 'Why this one? Want company?' },
    { kind: 'question', icon: 'help', action: 'Ask a question', placeholder: 'Give some detail so people can help' },
    { kind: 'discussion', icon: 'message', action: 'Start a discussion', placeholder: 'What would you like to talk about?' },
    { kind: 'blog', icon: 'edit', action: 'Write a blog', placeholder: 'Share what you learned, built or figured out' },
  ];
  readonly label = KIND_LABEL;
  readonly titleMax = TITLE_MAX;
  readonly bodyMax = computed(() => bodyMaxFor(this.kind()));
  readonly noteMax = NOTE_MAX;

  readonly open = signal(false);
  readonly kind = signal<ComposedKind>('discussion');
  readonly title = signal('');
  readonly body = signal('');
  readonly labels = signal<string[]>([]);
  readonly labelText = signal('');
  readonly courseId = signal('');
  readonly certificateUrl = signal('');
  readonly targetDate = signal('');
  readonly error = signal('');

  readonly current = computed(() => this.options.find((o) => o.kind === this.kind())!);
  readonly withCourse = computed(() => this.kind() === 'completed' || this.kind() === 'starting');

  /** Courses the learner has finished, offered first when they say they completed one. */
  readonly finished = computed(() => {
    const records = this.session.courseRecords();
    return this.catalogue.active().filter((c) => records[c.id]?.progress === 100);
  });
  readonly allCourses = computed(() => this.catalogue.active());

  /** Labels to pick from: the learner's own path first, then the other paths, then topics. */
  readonly suggestions = computed(() => {
    const mine = this.session.myPathId() ? this.session.path().name : null;
    const others = this.paths.paths().map((p) => p.name).filter((n) => n !== mine);
    const taken = new Set(this.labels().map(labelKey));
    const seen = new Set<string>();
    return [...(mine ? [mine] : []), ...others, ...TOPIC_LABELS].filter((l) => {
      const key = labelKey(l);
      if (taken.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  readonly labelsFull = computed(() => this.labels().length >= MAX_TAGS);

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** Opens the form on a type, with the first field ready to type in. */
  start(kind: ComposedKind): void {
    if (kind === 'blog') {
      void this.router.navigateByUrl('/community/write');
      return;
    }
    this.kind.set(kind);
    this.error.set('');
    this.open.set(true);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[data-first]')?.focus(),
      { injector: this.injector }
    );
  }

  close(): void {
    this.open.set(false);
    this.error.set('');
  }

  setKind(kind: ComposedKind): void {
    this.kind.set(kind);
    this.error.set('');
  }

  /** Picking a course suggests its category as a label, when none is chosen yet. */
  pickCourse(id: string): void {
    this.courseId.set(id);
    const course = this.catalogue.byId(id);
    if (course && !this.labels().length) this.addLabels(this.catalogue.categoryName(course.categoryId));
  }

  addLabels(text: string): void {
    const next = parseTags([...this.labels(), text].join(','));
    this.labels.set(next);
    this.labelText.set('');
  }

  toggleLabel(label: string): void {
    this.addLabels(label);
  }

  removeLabel(label: string): void {
    this.labels.set(this.labels().filter((l) => l !== label));
  }

  /** Enter or a comma adds what was typed as a label. */
  labelKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addLabels(this.labelText());
    } else if (event.key === 'Backspace' && !this.labelText() && this.labels().length) {
      this.labels.set(this.labels().slice(0, -1));
    }
  }

  submit(): void {
    // Whatever is still typed in the label box counts.
    if (this.labelText().trim()) this.addLabels(this.labelText());
    const error = this.store.createPost({
      kind: this.kind(),
      title: this.title(),
      body: this.body(),
      tags: this.labels().join(','),
      courseId: this.courseId(),
      certificateUrl: this.certificateUrl(),
      targetDate: this.targetDate(),
    });
    this.error.set(error ?? '');
    if (error) return;
    this.title.set('');
    this.body.set('');
    this.labels.set([]);
    this.courseId.set('');
    this.certificateUrl.set('');
    this.targetDate.set('');
    this.open.set(false);
    this.toast.show('Posted to the community');
  }
}
