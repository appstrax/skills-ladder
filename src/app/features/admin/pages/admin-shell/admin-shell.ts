import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { ReviewStore } from '../../state/review.store';

interface AdminTab {
  label: string;
  link: string;
  /** Items waiting in this section; 0 shows no badge. */
  waiting: number;
}

/** The admin area: one row of sections over the page that's open. Loads the review queue. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  // Coming back to the tab picks up what learners sent in the meantime.
  host: { '(window:focus)': 'refresh()' },
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminShell {
  private readonly review = inject(ReviewStore);

  constructor() {
    void this.review.load();
  }

  // The queues come first: they're what an admin opens the area for.
  readonly tabs = computed<AdminTab[]>(() => [
    {
      label: 'Course requests',
      link: '/admin/requests',
      waiting: this.review.queue().requests.length,
    },
    {
      label: 'Completions',
      link: '/admin/completions',
      waiting: this.review.queue().completions.length + this.review.queue().onboarding.length,
    },
    {
      label: 'Career stages',
      link: '/admin/stages',
      waiting: this.review.queue().stages.length,
    },
    { label: 'Paths and courses', link: '/admin/paths', waiting: 0 },
    { label: 'Onboarding', link: '/admin/onboarding', waiting: 0 },
    { label: 'Learners', link: '/admin/learners', waiting: 0 },
  ]);

  refresh(): void {
    void this.review.load();
  }
}
