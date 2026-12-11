import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { deniedRequest, latestRequest } from '../../../../core/utils/course-action.util';
import { courseOverview } from '../../../../core/utils/course-overview.util';
import { formatRand } from '../../../../core/utils/format.util';
import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { tierClass, tierFor } from '../../../../core/utils/tier.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CommunityStore } from '../../../community/state/community.store';
import { EnrolForm } from '../enrol-form/enrol-form';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';
import { MyAvatar } from '../../../../shared/components/my-avatar/my-avatar';

/**
 * The overview of one approved course, opened from the catalogue: what it is, what it earns,
 * a button to request it, who is taking it and what people who finished it said. The course
 * itself lives on the provider's site; this is only an outline of it.
 */
@Component({
  selector: 'app-course-drawer',
  imports: [MyAvatar, DatePipe, RouterLink, Icon, Avatar, EnrolForm],
  templateUrl: './course-drawer.html',
  styleUrl: './course-drawer.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDrawer {
  constructor() {
    lockScrollWhile(() => !!this.course());
  }

  private readonly paths = inject(CareerPathsService);
  private readonly catalogue = inject(CourseCatalogueService);
  private readonly community = inject(CommunityStore);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);

  readonly courseId = input.required<string>();
  readonly closed = output<void>();

  readonly entry = computed(() => this.catalogue.byId(this.courseId()));
  readonly course = computed(() =>
    this.paths.course(this.courseId(), this.session.courseRecords(), this.session.pathId())
  );
  readonly overview = computed(() => {
    const e = this.entry();
    return e ? courseOverview(e, this.catalogue.categoryName(e.categoryId)) : null;
  });

  readonly tierCls = computed(() => tierClass(this.course()?.weight ?? 1));
  readonly tierName = computed(() => tierFor(this.course()?.weight ?? 1).name);
  readonly status = computed(() => PROGRESS_LABEL[this.course()?.status ?? 'open']);
  readonly price = computed(() => formatRand(this.overview()?.price ?? 0));

  private readonly latest = computed(() =>
    latestRequest(this.session.enrolmentRequests(), this.courseId())
  );
  readonly pending = computed(() => this.latest()?.status === 'pending');
  readonly denied = computed(() => deniedRequest(this.course()?.status ?? 'open', this.latest()));

  /** The request form is open; it closes when another course opens. */
  readonly requesting = linkedSignal({ source: this.courseId, computation: () => false });
  readonly cancelling = linkedSignal({ source: this.courseId, computation: () => false });

  /** Reviews people posted once their certificate was verified, newest first. */
  readonly reviews = computed(() =>
    this.community
      .posts()
      .filter((p) => p.kind === 'review' && p.courseId === this.courseId())
      .sort((a, b) => b.createdAt - a.createdAt)
  );
  readonly rating = computed(() => {
    const rated = this.reviews().flatMap((r) => r.rating ?? []);
    return rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
  });

  /**
   * Who is taking it: people who said they're starting it and haven't posted finishing it, plus
   * the learner if they've started. Placeholder until the API can list learners per course.
   */
  readonly doing = computed(() => {
    const posts = this.community.posts().filter((p) => p.courseId === this.courseId());
    const finished = new Set(posts.filter((p) => p.kind === 'completed').map((p) => p.author.id));
    const me = this.community.meId();
    const seen = new Map<string, { id: string; name: string; initials: string }>();
    for (const p of posts) {
      if (p.kind === 'starting' && !finished.has(p.author.id) && p.author.id !== me) {
        seen.set(p.author.id, p.author);
      }
    }
    return [...seen.values()];
  });
  readonly imDoing = computed(() => this.course()?.status === 'progress');

  stars(n: number | null): string {
    const full = Math.round(n ?? 0);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }

  onEscape(): void {
    if (!this.requesting()) this.closed.emit();
  }

  async cancelRequest(): Promise<void> {
    this.cancelling.set(true);
    const failed = await this.session.cancelEnrolment(this.courseId());
    this.cancelling.set(false);
    this.toast.show(failed ?? 'Request cancelled', 'info');
  }
}
