import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { TIERS, tierFor } from '../../../../core/utils/tier.util';
import { CourseCard } from '../../../../shared/components/course-card/course-card';
import {
  FilterChipOption,
  FilterChips,
} from '../../../../shared/components/filter-chips/filter-chips';
import { Icon } from '../../../../shared/components/icon/icon';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CourseForm, Placement } from '../../components/course-form/course-form';
import { DifficultyScale } from '../../components/difficulty-scale/difficulty-scale';

/**
 * The company course catalogue. Filters live in the URL (?category=&path=&tier=&q=) so Back
 * keeps them. Admins add courses here; paths then pick from them.
 */
@Component({
  selector: 'app-courses',
  imports: [PageHeader, DifficultyScale, FilterChips, CourseCard, CourseForm, Icon],
  templateUrl: './courses.html',
  styleUrl: './courses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Courses {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);
  protected readonly paths = inject(CareerPathsService);
  protected readonly catalogue = inject(CourseCatalogueService);

  // Query params (bound via withComponentInputBinding)
  readonly category = input<string>();
  readonly path = input<string>();
  readonly tier = input<string>();
  readonly q = input<string>();

  /** A path to narrow to; null shows the whole catalogue. */
  readonly pathId = computed(() => this.paths.byId(this.path())?.id ?? null);
  readonly tierValue = computed(() => Number(this.tier() ?? 0));
  readonly query = computed(() => (this.q() ?? '').trim().toLowerCase());

  readonly tierOptions: FilterChipOption<number>[] = [
    { value: 0, label: 'All courses', dot: 'var(--brand)' },
    ...TIERS.map((t) => ({ value: t.level, label: t.name, dot: `var(--tier-${t.level}-accent)` })),
  ];

  /** Catalogue courses (or one path's), with the learner's progress, before filtering. */
  readonly all = computed(() => {
    const records = this.session.courseRecords();
    const pathId = this.pathId();
    if (pathId) return this.paths.coursesFor(pathId, records);
    return this.catalogue
      .active()
      .flatMap((c) => this.paths.course(c.id, records, this.session.pathId()) ?? []);
  });

  /** Filtered, easiest first: by points, then title. */
  readonly courses = computed(() => {
    const q = this.query();
    const category = this.category();
    return this.all()
      .filter((c) => !category || c.categoryId === category)
      .filter((c) => !this.tierValue() || tierFor(c.weight).level === this.tierValue())
      .filter(
        (c) => !q || c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
      )
      .sort((a, b) => a.weight - b.weight || a.title.localeCompare(b.title));
  });

  readonly doneCount = computed(() => this.all().filter((c) => c.status === 'done').length);

  /** Admin: the new-course panel is open. */
  readonly adding = signal(false);
  /** Where the new course was put, if anywhere; sent just before it's saved. */
  placement: Placement | null = null;

  setParams(params: Record<string, string | number | null>): void {
    this.router.navigate([], {
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onTier(level: number): void {
    this.setParams({ tier: level || null });
  }

  onPath(id: string): void {
    this.setParams({ path: id || null });
  }

  onCategory(id: string): void {
    this.setParams({ category: id || null });
  }

  onSearch(value: string): void {
    this.setParams({ q: value || null });
  }

  clear(): void {
    this.setParams({ tier: null, q: null, category: null, path: null });
  }

  added(id: string): void {
    this.adding.set(false);
    const placement = this.placement;
    this.placement = null;
    // A refused placement stays up longer: the admin has a step left to do.
    if (placement) {
      return placement.ok
        ? this.toast.show(placement.message)
        : this.toast.show(placement.message, 'info', 8000);
    }
    this.toast.show(`Added ${this.catalogue.byId(id)?.title ?? 'the course'} to the catalogue`);
  }
}
