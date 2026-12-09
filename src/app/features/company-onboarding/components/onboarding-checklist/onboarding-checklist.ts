import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { onboardingStatus, OnboardingStatus } from '../../utils/onboarding-tree.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';

/** The company courses to finish before career paths unlock, with progress. */
@Component({
  selector: 'app-onboarding-checklist',
  imports: [NgTemplateOutlet, RouterLink, Icon, ProgressBar],
  templateUrl: './onboarding-checklist.html',
  styleUrl: './onboarding-checklist.scss',
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingChecklist {
  protected readonly session = inject(SessionStore);
  readonly courses = this.session.companyCourses;
  readonly percent = computed(() =>
    this.courses().length ? (this.session.companySentCount() / this.courses().length) * 100 : 100
  );

  /** Card heading; hidden when the page already has one. */
  readonly heading = input<string | null>('Company onboarding');
  /** Links each course to its page. Off in the sign-up flow, before the app is reachable. */
  readonly linked = input(true);
  /** `grid` lays the courses out side by side, e.g. above the path tree. */
  readonly layout = input<'list' | 'grid'>('list');

  statusOf(id: string): OnboardingStatus {
    return onboardingStatus(id, this.session.companyDone(), this.session.onboardingProof());
  }
}
