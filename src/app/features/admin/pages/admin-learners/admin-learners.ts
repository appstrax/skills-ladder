import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/components/icon/icon';
import { AdminApiService, Learner } from '../../services/admin-api.service';

/** Waits this long after typing stops before searching, so each keystroke isn't a request. */
const SEARCH_DELAY_MS = 250;

/** Every account, searchable, each opening a read-only profile. */
@Component({
  selector: 'app-admin-learners',
  imports: [DatePipe, RouterLink, Icon],
  templateUrl: './admin-learners.html',
  styleUrl: './admin-learners.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLearners {
  private readonly api = inject(AdminApiService);

  readonly query = signal('');
  readonly learners = signal<Learner[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Only the latest search may show its results, whatever order replies arrive in. */
  private latest = 0;

  constructor() {
    void this.load();
  }

  search(value: string): void {
    this.query.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), SEARCH_DELAY_MS);
  }

  async load(): Promise<void> {
    const ticket = ++this.latest;
    this.loading.set(true);
    try {
      const { learners } = await this.api.learners(this.query());
      if (ticket !== this.latest) return;
      this.learners.set(learners);
      this.error.set('');
    } catch (error) {
      if (ticket === this.latest) this.error.set((error as Error).message);
    } finally {
      if (ticket === this.latest) this.loading.set(false);
    }
  }
}
