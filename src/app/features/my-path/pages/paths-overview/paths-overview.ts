import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import {
  currentRungIndex,
  forLearner,
  pathPercent,
  rungState,
  sortedMilestones,
} from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { NodeDot } from '../../components/node-dot/node-dot';
import { TreeLock } from '../../components/tree-lock/tree-lock';

/** Every path branches from FDE Foundation; pick one to open its tree. */
@Component({
  selector: 'app-paths-overview',
  imports: [RouterLink, Icon, PageHeader, ProgressBar, NodeDot, TreeLock],
  templateUrl: './paths-overview.html',
  styleUrl: './paths-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathsOverview {
  private readonly paths = inject(CareerPathsService);
  protected readonly session = inject(SessionStore);

  readonly columns = computed(() =>
    this.paths.paths().map((saved) => {
      const p = forLearner(saved, this.session.courseRecords());
      const mine = p.id === this.session.myPathId();
      const records = this.session.courseRecords();
      const here = mine ? currentRungIndex(p, records) : -1;
      const signedOff = this.session.signedOff();
      return {
        path: p,
        mine,
        pct: pathPercent(p, records),
        /** The latest career stage the learner holds on this path; null before the first. */
        stage:
          sortedMilestones(p)
            .filter((m) => signedOff.includes(m.id))
            .at(-1)?.title ?? null,
        rungs: p.rungs.map((r, ri) => {
          const state = rungState(records, r);
          return { name: r.name, num: ri + 1, state, here: ri === here };
        }),
      };
    })
  );
}
