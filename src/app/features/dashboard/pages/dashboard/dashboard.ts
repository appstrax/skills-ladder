import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { CourseCard } from '../../../../shared/components/course-card/course-card';
import { FilterChips } from '../../../../shared/components/filter-chips/filter-chips';
import { Icon } from '../../../../shared/components/icon/icon';
import { SectionHead } from '../../../../shared/components/section-head/section-head';
import { SegmentedControl } from '../../../../shared/components/segmented-control/segmented-control';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { BestValueCard } from '../../components/best-value-card/best-value-card';
import { DailyChallenge } from '../../components/daily-challenge/daily-challenge';
import { FeedPostCard } from '../../components/feed-post/feed-post';
import { HeroCard } from '../../components/hero-card/hero-card';
import { RateCourseForm } from '../../components/rate-course-form/rate-course-form';
import { WeeklyChallengeCard } from '../../components/weekly-challenge-card/weekly-challenge-card';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';
import { FeedFilter, FeedKindFilter, ReviewDraft } from '../../models/feed.model';
import { FeedStore } from '../../state/feed.store';

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    Icon,
    SectionHead,
    CourseCard,
    SegmentedControl,
    FilterChips,
    HeroCard,
    DailyChallenge,
    RateCourseForm,
    FeedPostCard,
    BestValueCard,
    WeeklyChallengeCard,
    OnboardingChecklist,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly session = inject(SessionStore);
  protected readonly feed = inject(FeedStore);
  private readonly paths = inject(CareerPathsService);
  private readonly toast = inject(ToastService);

  readonly filterOptions = [
    { value: 'latest' as FeedFilter, label: 'Latest' },
    { value: 'path' as FeedFilter, label: 'My path' },
    { value: 'value' as FeedFilter, label: 'Best value first' },
  ];

  readonly kindOptions = [
    { value: 'all' as FeedKindFilter, label: 'Everything' },
    { value: 'review' as FeedKindFilter, label: 'Course reviews' },
    { value: 'discussion' as FeedKindFilter, label: 'Discussions' },
  ];

  /** In-progress courses on my path, topped up with the next ones to start. */
  readonly continueCourses = computed(() => {
    const all = this.paths.coursesFor(this.session.pathId(), this.session.courseRecords());
    const inProgress = all
      .filter((c) => c.status === 'progress')
      .sort((a, b) => b.progress - a.progress);
    const next = all.filter((c) => c.status === 'open');
    return [...inProgress, ...next].slice(0, 3);
  });

  readonly heroCourse = computed(() => this.continueCourses()[0] ?? null);
  readonly inProgressCount = computed(
    () => this.continueCourses().filter((c) => c.status === 'progress').length
  );

  readonly feedNote = computed(() => {
    switch (this.feed.filter()) {
      case 'path':
        return this.feed.myPaths().join(' and ');
      case 'value':
        return 'Reviews ranked by value for money';
      default:
        return `${this.feed.visiblePosts().length} posts`;
    }
  });

  constructor() {
    this.feed.load();
  }

  onFilter(value: FeedFilter): void {
    this.feed.setFilter(value);
  }

  onKind(value: FeedKindFilter): void {
    this.feed.setKind(value);
  }

  onReview(draft: ReviewDraft): void {
    this.feed.postReview(draft);
    this.toast.show('Review posted · +25 XP');
  }

  onComment(postId: string, text: string): void {
    this.feed.addComment(postId, text);
    this.toast.show('Comment added · +5 XP');
  }
}
