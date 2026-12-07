import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { DatePipe, Location } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { LearnerApiService } from '../../../../core/services/learner-api.service';
import { SessionStore } from '../../../../core/state/session.store';
import {
  PROOF_TYPES,
  proofFileError,
  proofLinkError,
  readProofFile,
} from '../../../../core/utils/completion-proof.util';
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
  imports: [DatePipe, RouterLink, Icon, ProgressBar, WeightPips, CourseForm],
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
  private readonly learnerApi = inject(LearnerApiService);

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

  /** The latest enrolment request for this course, whatever its outcome. */
  private readonly latestRequest = computed(
    () => this.session.enrolmentRequests().find((r) => r.courseId === this.id()) ?? null
  );
  /** A request still waiting for an admin. */
  readonly request = computed(() => {
    const r = this.latestRequest();
    return r?.status === 'pending' ? r : null;
  });
  /** A denied request, while the course is still not started. */
  readonly denied = computed(() => {
    const r = this.latestRequest();
    return r?.status === 'denied' && this.course()?.status === 'open' ? r : null;
  });

  /** The learner's claim to have finished, once sent. */
  readonly completion = computed(() => this.session.courseRecords()[this.id()]?.completion ?? null);
  readonly proofTypes = PROOF_TYPES.join(',');
  readonly proofKind = linkedSignal<string, 'link' | 'file'>({
    source: this.id,
    computation: () => 'link',
  });
  // The completion form starts afresh on each course.
  readonly finishOpen = linkedSignal({ source: this.id, computation: () => false });
  readonly proofLink = linkedSignal({ source: this.id, computation: () => '' });
  readonly proofFile = linkedSignal<string, File | null>({
    source: this.id,
    computation: () => null,
  });
  readonly finishError = linkedSignal({ source: this.id, computation: () => '' });
  readonly sending = signal(false);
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

  /** Opens the completion form, where the learner adds proof for an admin to verify. */
  openFinish(): void {
    this.finishOpen.set(true);
    this.finishError.set('');
    setTimeout(() => document.getElementById('finish')?.scrollIntoView({ behavior: 'smooth' }));
  }

  /** A file picked earlier is dropped when switching to a link, so it can't be sent unseen. */
  setProofKind(kind: 'link' | 'file'): void {
    this.proofKind.set(kind);
    this.proofFile.set(null);
    this.finishError.set('');
  }

  pickFile(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    this.proofFile.set(file);
    this.finishError.set(file ? (proofFileError(file) ?? '') : '');
  }

  async sendCompletion(): Promise<void> {
    if (this.sending()) return;
    // Reading a file takes a moment; the claim must go to the course it was made on.
    const courseId = this.id();
    const file = this.proofFile();
    const error =
      this.proofKind() === 'link'
        ? proofLinkError(this.proofLink())
        : file
          ? proofFileError(file)
          : 'Choose your certificate file.';
    if (error) {
      this.finishError.set(error);
      return;
    }
    this.sending.set(true);
    try {
      const proof =
        this.proofKind() === 'link'
          ? { kind: 'link' as const, url: this.proofLink().trim() }
          : await readProofFile(file!);
      const failed = await this.session.submitCompletion(courseId, proof);
      if (courseId !== this.id()) return;
      if (failed) {
        this.finishError.set(failed);
        return;
      }
      this.finishOpen.set(false);
      this.finishError.set('');
      this.proofLink.set('');
      this.proofFile.set(null);
      this.toast.show('Sent for verification. Your XP counts once an admin verifies it.');
    } catch {
      this.finishError.set('That file couldn’t be read. Try again, or send a link instead.');
    } finally {
      this.sending.set(false);
    }
  }

  openRequest(): void {
    this.formOpen.set(true);
    // Let the form render, then bring it into view.
    setTimeout(() => document.getElementById('enrol')?.scrollIntoView({ behavior: 'smooth' }));
  }

  async sendRequest(): Promise<void> {
    const reason = this.reason().trim();
    if (reason.length < 10) {
      this.formError.set(
        'Say in a sentence why you want this course, so your manager can approve it.'
      );
      return;
    }
    if (this.sending()) return;
    this.sending.set(true);
    const failed = await this.session.requestEnrolment({
      courseId: this.id(),
      reason,
      start: this.start(),
    });
    this.sending.set(false);
    if (failed) {
      this.formError.set(failed);
      return;
    }
    this.formOpen.set(false);
    this.formError.set('');
    this.toast.show('Enrolment request sent to your manager');
  }

  /** Archived courses leave the catalogue and the path picker, but stay on paths using them. */
  async setArchived(archived: boolean): Promise<void> {
    if (!this.session.isAdmin()) return;
    const failed = await this.catalogue.setArchived(this.id(), archived);
    this.confirmingArchive.set(false);
    this.toast.show(failed ?? (archived ? 'Course archived' : 'Course restored'), 'info');
  }

  async cancelRequest(): Promise<void> {
    const failed = await this.session.cancelEnrolment(this.id());
    if (failed) {
      this.toast.show(failed, 'info');
      return;
    }
    this.reason.set('');
    this.toast.show('Enrolment request cancelled', 'info');
  }

  /** Where the learner opens a certificate they uploaded. */
  certificateUrl(completionId: number): string {
    return this.learnerApi.certificateUrl(completionId);
  }
}
