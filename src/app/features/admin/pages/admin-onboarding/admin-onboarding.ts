import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import type { OnboardingCourse } from '@shared/catalogue';

import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { PROOF_LABEL } from '../../../company-onboarding/utils/onboarding-tree.util';
import { OnboardingCourseForm } from '../../components/onboarding-course-form/onboarding-course-form';

/**
 * The company onboarding courses (FDE Foundation) everyone does before choosing a path. Admins
 * add, edit and archive them; learners keep what they earned from an archived one.
 */
@Component({
  selector: 'app-admin-onboarding',
  imports: [NgTemplateOutlet, Icon, OnboardingCourseForm],
  templateUrl: './admin-onboarding.html',
  styleUrl: './admin-onboarding.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminOnboarding {
  private readonly catalogue = inject(CourseCatalogueService);
  private readonly toast = inject(ToastService);

  readonly active = computed(() => this.catalogue.onboarding().filter((c) => !c.archived));
  readonly archived = computed(() => this.catalogue.onboarding().filter((c) => c.archived));

  /** The open form: a course to edit, 'new' to add one, or null when closed. */
  readonly editing = signal<OnboardingCourse | 'new' | null>(null);
  readonly editingCourse = computed(() => {
    const e = this.editing();
    return e === 'new' ? null : e;
  });
  /** The course being archived or restored; its buttons wait meanwhile. */
  readonly busy = signal<string | null>(null);

  async setArchived(course: OnboardingCourse, archived: boolean): Promise<void> {
    if (this.busy()) return;
    this.busy.set(course.id);
    const failed = await this.catalogue.setOnboardingArchived(course.id, archived);
    this.busy.set(null);
    if (failed) return void this.toast.show(failed, 'info');
    this.toast.show(
      archived
        ? `Archived ${course.title}. Learners keep the XP they earned from it.`
        : `Restored ${course.title} to onboarding`
    );
  }

  /** The kinds of proof a course asks for, e.g. "screenshot, link". */
  proofSummary(course: OnboardingCourse): string {
    return [...new Set(course.steps.map((s) => PROOF_LABEL[s.proof].toLowerCase()))].join(', ');
  }

  saved(id: string): void {
    const adding = this.editing() === 'new';
    this.editing.set(null);
    const title = this.catalogue.onboarding().find((c) => c.id === id)?.title ?? 'the course';
    this.toast.show(adding ? `Added ${title} to onboarding` : `Saved ${title}`);
  }
}
