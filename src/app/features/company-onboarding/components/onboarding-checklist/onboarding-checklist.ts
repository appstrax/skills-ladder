import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { COMPANY_COURSES } from '../../../../core/data/company-courses.data';
import { SessionStore } from '../../../../core/state/session.store';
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
  readonly courses = COMPANY_COURSES;

  /** Card heading; hidden when the page already has one. */
  readonly heading = input<string | null>('Company onboarding');
  /** Links each course to its page. Off in the sign-up flow, before the app is reachable. */
  readonly linked = input(true);
  /** `grid` lays the courses out side by side, e.g. above the path tree. */
  readonly layout = input<'list' | 'grid'>('list');

  isDone(id: string): boolean {
    return this.session.companyDone().includes(id);
  }
}
