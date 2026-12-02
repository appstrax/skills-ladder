import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { COMPANY_COURSES } from '../../../../core/data/company-courses.data';
import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';

/**
 * Wraps a path tree. Until company onboarding is done and a path is picked, the onboarding
 * courses show above the tree and the tree itself sits behind a lock.
 */
@Component({
  selector: 'app-tree-lock',
  imports: [RouterLink, Icon, OnboardingChecklist],
  templateUrl: './tree-lock.html',
  styleUrl: './tree-lock.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeLock {
  protected readonly session = inject(SessionStore);
  readonly courseCount = COMPANY_COURSES.length;

  readonly locked = computed(() => !this.session.pathChosen());
}
