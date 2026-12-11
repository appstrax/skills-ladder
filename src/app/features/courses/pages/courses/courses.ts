import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { latestRequest } from '../../../../core/utils/course-action.util';
import { TIERS, tierFor } from '../../../../core/utils/tier.util';
import { FilterChipOption } from '../../../../shared/components/filter-chips/filter-chips';
import {
  SegmentedControl,
  SegmentOption,
} from '../../../../shared/components/segmented-control/segmented-control';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { TreeLock } from '../../../my-path/components/tree-lock/tree-lock';
import { Icon } from '../../../../shared/components/icon/icon';
import { dismissOnOutside } from '../../../../core/utils/dismiss.util';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CourseDrawer } from '../../components/course-drawer/course-drawer';
import { CourseForm, Placement } from '../../components/course-form/course-form';

/** The category chip for courses that aren't part of any path. */
const STANDALONE = 'standalone';

/** XP groups the filter offers, instead of a free range. */
export const XP_BANDS = [
  { key: 'upto-200', label: 'Up to 200 XP', min: 0, max: 200 },
  { key: '300-500', label: '300 – 500 XP', min: 300, max: 500 },
  { key: '600-800', label: '600 – 800 XP', min: 600, max: 800 },
  { key: '900-plus', label: '900+ XP', min: 900, max: Infinity },
] as const;

export const SORTS = [
  { value: 'easy', label: 'Easiest first' },
  { value: 'hard', label: 'Hardest first' },
  { value: 'title', label: 'A to Z' },
] as const;

/** An applied filter, shown as a chip that removes it. */
export interface ActiveFilter {
  key: string;
  label: string;
  remove: () => void;
}

/**
 * The company course catalogue. Filters live in the URL (?path=&standalone=&tier=&xp=&q=&sort=&view=&course=) so Back
 * keeps them. Admins add courses here; paths then pick from them.
 */
/** A query-string value as the router hands it over: a repeated one (`?q=a&q=b`) arrives as a list. */
type QueryValue = string | string[] | undefined;
/** The first value of a query parameter, so a repeated one cannot break the page. */
const firstValue = (value: QueryValue): string | undefined => (Array.isArray(value) ? value[0] : value);

@Component({
  selector: 'app-courses',
  imports: [
    NgTemplateOutlet,
    PageHeader,
    SegmentedControl,
    TreeLock,
    CourseDrawer,
    CourseForm,
    Icon,
  ],
  templateUrl: './courses.html',
  styleUrl: './courses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Courses {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);
  protected readonly paths = inject(CareerPathsService);
  protected readonly catalogue = inject(CourseCatalogueService);

  // Query params (bound via withComponentInputBinding)
  readonly path = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly standalone = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly tier = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly xp = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly sort = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly view = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  readonly q = input<string | undefined, QueryValue>(undefined, { transform: firstValue });
  /** The course whose overview is open. */
  readonly course = input<string | undefined, QueryValue>(undefined, { transform: firstValue });

  /** A path to narrow to; null shows every course. */
  /** Courses wait for company onboarding (admins skip it), the same rule as the lock around the page. */
  readonly locked = computed(() => !this.session.canAdmin() && !this.session.careerUnlocked());
  readonly pathId = computed(() => this.paths.byId(this.path())?.id ?? null);
  /** Only courses that aren't part of any path. */
  readonly onlyStandalone = computed(() => this.standalone() === '1');
  /** The filter popover is open. */
  readonly filtersOpen = signal(false);

  constructor() {
    // A click elsewhere, or Escape, closes the filter panel.
    dismissOnOutside(
      () => this.filtersOpen(),
      () => this.filtersOpen.set(false),
      (el) => !!this.host.nativeElement.querySelector('.filter-wrap')?.contains(el)
    );
  }
  readonly tierValue = computed(() => Number(this.tier() ?? 0));
  readonly query = computed(() => (this.q() ?? '').trim().toLowerCase());

  readonly tierOptions: FilterChipOption<number>[] = [
    { value: 0, label: 'All courses', dot: 'var(--brand)' },
    ...TIERS.map((t) => ({
      value: t.level,
      label: `${t.name} ${t.range}`,
      dot: `var(--tier-${t.level}-accent)`,
    })),
  ];

  /** The category chips: every path, plus the courses that sit on none. */
  readonly pathOptions = computed<FilterChipOption<string>[]>(() => [
    { value: '', label: 'All' },
    ...this.paths.paths().map((p) => ({ value: p.id, label: p.name })),
    { value: STANDALONE, label: 'Standalone' },
  ]);

  /**
   * Every approved (not archived) course with the learner's progress, on the path being
   * filtered to if it's on it, else the learner's own path, else the first it sits on.
   */
  readonly all = computed(() => {
    const records = this.session.courseRecords();
    const prefer = this.pathId() ?? this.session.pathId();
    return this.catalogue.active().flatMap((c) => this.paths.course(c.id, records, prefer) ?? []);
  });

  /** Which category chip is on: a path id, 'standalone', or '' for all. */
  readonly categoryValue = computed(() =>
    this.onlyStandalone() ? STANDALONE : (this.path() ?? '')
  );
  readonly xpBands = XP_BANDS;
  readonly sorts = SORTS;
  readonly sortValue = computed(() => SORTS.find((s) => s.value === this.sort())?.value ?? 'easy');
  /** Cards (default) or a table-like list. */
  readonly viewValue = computed<'cards' | 'list'>(() =>
    this.view() === 'list' ? 'list' : 'cards'
  );
  readonly viewOptions: SegmentOption<'cards' | 'list'>[] = [
    { value: 'cards', label: 'Cards' },
    { value: 'list', label: 'List' },
  ];
  readonly xpBand = computed(() => XP_BANDS.find((b) => b.key === this.xp()) ?? null);

  /** The filters that are on, as chips that remove them. */
  readonly active = computed<ActiveFilter[]>(() => {
    const list: ActiveFilter[] = [];
    const path = this.paths.byId(this.path());
    if (path) list.push({ key: 'path', label: path.name, remove: () => this.onPath('') });
    if (this.onlyStandalone()) {
      list.push({
        key: 'standalone',
        label: 'Standalone',
        remove: () => this.onStandalone(false),
      });
    }
    const tier = TIERS.find((t) => t.level === this.tierValue());
    if (tier) list.push({ key: 'tier', label: tier.name, remove: () => this.onTier(0) });
    const band = this.xpBand();
    if (band) list.push({ key: 'xp', label: band.label, remove: () => this.onXp('') });
    return list;
  });

  /** All courses together, filtered, easiest first: by points, then title. */
  readonly courses = computed(() => {
    const q = this.query();
    const pathId = this.pathId();
    const standalone = this.onlyStandalone();
    const band = this.xpBand();
    return this.all()
      .filter((c) => !pathId || c.pathId === pathId)
      .filter((c) => !standalone || c.pathId === null)
      .filter((c) => !band || (c.xp >= band.min && c.xp <= band.max))
      .filter((c) => !this.tierValue() || tierFor(c.weight).level === this.tierValue())
      .filter((c) => !q || c.title.toLowerCase().includes(q))
      .sort((a, b) => {
        const byTitle = a.title.localeCompare(b.title);
        if (this.sortValue() === 'title') return byTitle;
        const byWeight = a.weight - b.weight;
        return (this.sortValue() === 'hard' ? -byWeight : byWeight) || byTitle;
      });
  });

  readonly doneCount = computed(() => this.all().filter((c) => c.status === 'done').length);

  protected tierLevel(weight: number): number {
    return tierFor(weight).level;
  }

  /** Who runs the course: these are approved links to courses on other sites. */
  protected provider(id: string): string {
    return this.catalogue.byId(id)?.provider ?? '';
  }

  protected tierName(weight: number): string {
    return tierFor(weight).name;
  }

  protected isPending(id: string): boolean {
    return latestRequest(this.session.enrolmentRequests(), id)?.status === 'pending';
  }

  /** Opens (or closes, with null) a course's overview; kept in the URL so it can be shared. */
  protected open(id: string | null): void {
    this.setParams({ course: id });
  }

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

  /** A path and "standalone only" are opposites, so picking one drops the other. */
  onPath(id: string): void {
    if (id === STANDALONE) return this.onStandalone(true);
    this.setParams({ path: id || null, standalone: null });
  }

  onStandalone(on: boolean): void {
    this.setParams({ standalone: on ? 1 : null, path: null });
  }

  onXp(key: string): void {
    this.setParams({ xp: key || null });
  }

  onSort(value: string): void {
    this.setParams({ sort: value === 'easy' ? null : value });
  }

  onView(value: 'cards' | 'list'): void {
    this.setParams({ view: value === 'cards' ? null : value });
  }

  onSearch(value: string): void {
    this.setParams({ q: value || null });
  }

  /** Turns off the filters in the popover, keeping the search. */
  clearFilters(): void {
    this.setParams({ tier: null, path: null, standalone: null, xp: null });
  }

  clear(): void {
    this.setParams({ tier: null, q: null, path: null, standalone: null, xp: null });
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
