import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { TIERS, tierFor } from '../../../../core/utils/tier.util';
import { CourseCard } from '../../../../shared/components/course-card/course-card';
import {
  FilterChipOption,
  FilterChips,
} from '../../../../shared/components/filter-chips/filter-chips';
import { Icon } from '../../../../shared/components/icon/icon';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { DifficultyScale } from '../../components/difficulty-scale/difficulty-scale';

/** Course catalogue. Filters live in the URL (?path=&tier=&q=) so Back keeps them. */
@Component({
  selector: 'app-courses',
  imports: [PageHeader, DifficultyScale, FilterChips, CourseCard, Icon],
  templateUrl: './courses.html',
  styleUrl: './courses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Courses {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly paths = inject(CareerPathsService);

  // Query params (bound via withComponentInputBinding)
  readonly path = input<string>();
  readonly tier = input<string>();
  readonly q = input<string>();

  readonly pathId = computed(() => this.paths.byId(this.path())?.id ?? this.session.pathId());
  readonly pathName = computed(() => this.paths.byId(this.pathId())!.name);
  readonly isMine = computed(() => this.pathId() === this.session.pathId());
  readonly tierValue = computed(() => Number(this.tier() ?? 0));
  readonly query = computed(() => (this.q() ?? '').trim().toLowerCase());

  readonly tierOptions: FilterChipOption<number>[] = [
    { value: 0, label: 'All courses', dot: 'var(--brand)' },
    ...TIERS.map((t) => ({ value: t.level, label: t.name, dot: `var(--tier-${t.level}-accent)` })),
  ];

  /** Every course on the selected path, before filtering. */
  readonly all = computed(() => this.paths.coursesFor(this.pathId(), this.session.courseRecords()));

  readonly courses = computed(() => {
    const q = this.query();
    return this.all()
      .filter((c) => !this.tierValue() || tierFor(c.weight).level === this.tierValue())
      .filter(
        (c) => !q || c.title.toLowerCase().includes(q) || c.rungName.toLowerCase().includes(q)
      );
  });

  readonly doneCount = computed(() => this.all().filter((c) => c.status === 'done').length);

  setParams(params: { path?: string | null; tier?: number | null; q?: string | null }): void {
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
    this.setParams({ path: id === this.session.pathId() ? null : id });
  }

  onSearch(value: string): void {
    this.setParams({ q: value || null });
  }

  clear(): void {
    this.setParams({ tier: null, q: null });
  }
}
