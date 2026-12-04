import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { COMPANY_COURSES } from '../../../../core/data/company-courses.data';
import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';

/** Placeholder course player: tick off each lesson, then complete the course. */
@Component({
  selector: 'app-company-course',
  imports: [RouterLink, Icon, ProgressBar],
  templateUrl: './company-course.html',
  styleUrl: './company-course.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyCoursePage {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);

  /** Route param `:id`. */
  readonly id = input.required<string>();

  readonly course = computed(() => COMPANY_COURSES.find((c) => c.id === this.id()) ?? null);
  readonly done = computed(() => this.session.companyDone().includes(this.id()));
  /** Lesson indexes ticked off on this visit. */
  readonly ticked = signal<number[]>([]);
  readonly lessonsDone = computed(() =>
    this.done() ? (this.course()?.lessons.length ?? 0) : this.ticked().length
  );
  readonly allTicked = computed(() => this.lessonsDone() === (this.course()?.lessons.length ?? 0));

  isTicked(i: number): boolean {
    return this.done() || this.ticked().includes(i);
  }

  toggle(i: number): void {
    if (this.done()) return;
    this.ticked.update((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]));
  }

  complete(): void {
    const course = this.course();
    if (!course || !this.allTicked()) return;
    const xp = this.session.completeCompanyCourse(course.id) ? ` · +${course.xp} XP` : '';
    if (this.session.careerUnlocked()) {
      this.toast.show(`Onboarding done. Career paths are unlocked.${xp}`);
    } else {
      this.toast.show(`${course.title} completed${xp}`);
    }
    this.router.navigateByUrl('/company-onboarding');
  }
}
