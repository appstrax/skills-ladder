import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { courseOverview } from '../../../../core/utils/course-overview.util';
import { formatRand } from '../../../../core/utils/format.util';
import { AHEAD_LABEL, isAhead, PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { padWeight, tierClass, tierFor } from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { WeightPips } from '../../../../shared/components/weight-pips/weight-pips';
import { CourseForm } from '../../components/course-form/course-form';

/**
 * A catalogue course: overview, enrolment request, outline and the other courses on its rung.
 * Placed on the learner's own path when it's there. Admins can edit or archive it.
 */
@Component({
  selector: 'app-course-details',
  imports: [RouterLink, Icon, ProgressBar, WeightPips, CourseForm],
  templateUrl: './course-details.html',
  styleUrl: './course-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDetails {
  private readonly paths = inject(CareerPathsService);
  private readonly catalogue = inject(CourseCatalogueService);
  protected readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly location = inject(Location);

  /** Route param `:id` — a catalogue course id. */
  readonly id = input.required<string>();

  /** The catalogue entry itself. */
  readonly entry = computed(() => this.catalogue.byId(this.id()));
  /** The course with the learner's progress, placed on their own path when it's there. */
  readonly course = computed(() =>
    this.paths.course(this.id(), this.session.courseRecords(), this.session.pathId())
  );
  readonly isMine = computed(() => this.course()?.pathId === this.session.myPathId());
  /** Above the learner's current rung: they can start it, they're just skipping ahead. */
  readonly ahead = computed(() => {
    const c = this.course();
    return (
      !!c &&
      c.rungIndex !== null &&
      this.isMine() &&
      isAhead(this.session.currentRungIndex(), c.rungIndex, c.status)
    );
  });
  readonly aheadLabel = AHEAD_LABEL;

  /** The other courses on the same rung, when the course is on a path. */
  readonly siblings = computed(() => {
    const c = this.course();
    if (!c?.pathId || c.rungIndex === null) return [];
    return this.paths
      .coursesFor(c.pathId, this.session.courseRecords())
      .filter((s) => s.rungIndex === c.rungIndex);
  });

  // Admin
  readonly editing = signal(false);
  readonly confirmingArchive = signal(false);

  readonly tier = computed(() => tierFor(this.course()?.weight ?? 1));
  readonly tierCls = computed(() => tierClass(this.course()?.weight ?? 1));
  readonly weightPad = computed(() => padWeight(this.course()?.weight ?? 1));
  readonly statusLabel = computed(() => PROGRESS_LABEL[this.course()?.status ?? 'open']);
  /** The course on its path tree, with its details open. */
  readonly treeLink = computed(() => {
    const c = this.course();
    return c?.pathId ? { path: ['/my-path', c.pathId], query: { course: c.id } } : null;
  });

  readonly overview = computed(() => {
    const e = this.entry();
    return e ? courseOverview(e, this.catalogue.categoryName(e.categoryId)) : null;
  });
  readonly priceLabel = computed(() => formatRand(this.overview()?.price ?? 0));

  /** Pending enrolment request for this course, if any. */
  readonly request = computed(
    () => this.session.enrolmentRequests().find((r) => r.courseId === this.id()) ?? null
  );
  /**
   * Paid courses need manager approval before they start; free ones start straight away.
   * Either way the learner's rung never blocks a course.
   */
  readonly needsEnrolment = computed(
    () => this.course()?.status === 'open' && (this.overview()?.price ?? 0) > 0
  );

  readonly startOptions = ['As soon as possible', 'Next week', 'Next month', 'Next quarter'];
  readonly formOpen = signal(false);
  readonly reason = signal('');
  readonly start = signal(this.startOptions[0]);
  readonly formError = signal('');

  readonly cta = computed(() => {
    switch (this.course()?.status) {
      case 'done':
        return 'Review this course';
      case 'progress':
        return 'Continue course';
      default:
        return this.needsEnrolment() ? 'Request enrolment' : 'Start course';
    }
  });

  readonly outline = computed(() =>
    Array.from({ length: this.course()?.lessons ?? 0 }, (_, i) => {
      const c = this.course()!;
      const doneLessons = Math.round((c.progress / 100) * c.lessons);
      return {
        n: i + 1,
        done: i < doneLessons,
        current: i === doneLessons && c.status === 'progress',
      };
    })
  );

  readonly tierClassOf = tierClass;

  back(): void {
    this.location.back();
  }

  primary(): void {
    const c = this.course();
    if (!c || this.session.treeLocked()) return;
    if (this.needsEnrolment()) {
      this.openRequest();
    } else if (c.status === 'open') {
      this.session.startCourse(this.entry()!);
      this.toast.show(`Started ${c.title}`);
    } else if (c.status === 'done') {
      this.toast.show('Head to the team feed on your dashboard to review it', 'info');
    } else {
      // Placeholder: the course player will open here.
      this.toast.show('Course player coming soon', 'info');
    }
  }

  /** Placeholder for the course player reporting completion. */
  finish(): void {
    const c = this.course();
    if (c && !this.session.treeLocked() && this.session.finishCourse(this.entry()!)) {
      this.toast.show(`Course finished · +${c.xp} XP`);
    }
  }

  openRequest(): void {
    this.formOpen.set(true);
    // Let the form render, then bring it into view.
    setTimeout(() => document.getElementById('enrol')?.scrollIntoView({ behavior: 'smooth' }));
  }

  sendRequest(): void {
    const reason = this.reason().trim();
    if (reason.length < 10) {
      this.formError.set(
        'Say in a sentence why you want this course, so your manager can approve it.'
      );
      return;
    }
    this.session.requestEnrolment({ courseId: this.id(), reason, start: this.start() });
    this.formOpen.set(false);
    this.formError.set('');
    this.toast.show('Enrolment request sent to your manager');
  }

  /** Placeholder for a manager approving the request: the course starts. */
  approveRequest(): void {
    const c = this.course();
    if (!c || !this.session.isAdmin()) return;
    this.session.cancelEnrolment(c.id);
    this.session.startCourse(this.entry()!);
    this.toast.show(`Enrolment approved · ${c.title} started`);
  }

  /** Archived courses leave the catalogue and the path picker, but stay on paths using them. */
  setArchived(archived: boolean): void {
    if (!this.session.isAdmin()) return;
    this.catalogue.setArchived(this.id(), archived);
    this.confirmingArchive.set(false);
    this.toast.show(archived ? 'Course archived' : 'Course restored', 'info');
  }

  cancelRequest(): void {
    this.session.cancelEnrolment(this.id());
    this.reason.set('');
    this.toast.show('Enrolment request cancelled', 'info');
  }
}
