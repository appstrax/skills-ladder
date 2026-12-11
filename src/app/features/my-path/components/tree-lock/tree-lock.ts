import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';

/**
 * Wraps a path tree, or any page that waits on onboarding. Until company onboarding is done (and
 * a path is picked, for trees), the onboarding courses show above and the content sits behind a
 * lock.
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
  readonly courseCount = computed(() => this.session.companyCourses().length);

  /** Path trees also need a chosen path; a page that only needs onboarding turns this off. */
  readonly needsPath = input(true);
  /** What's locked, as the lock card names it. */
  readonly what = input('Tree');
  /** What finishing onboarding opens, as "unlock …" in the lock card. */
  readonly unlocks = input('your career tree');

  /** Admins can always open the page, without finishing onboarding. */
  readonly locked = computed(() =>
    this.session.canAdmin()
      ? false
      : this.needsPath()
        ? this.session.treeLocked()
        : !this.session.careerUnlocked()
  );
}
