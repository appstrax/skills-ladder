import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { pathPercent } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { NodeDrawer } from '../../components/node-drawer/node-drawer';
import { PathTreeView } from '../../components/path-tree-view/path-tree-view';
import { TreeLock } from '../../components/tree-lock/tree-lock';
import { DrawerAction, TreeContext } from '../../models/path-tree.model';
import { moduleDetail, stageDetail } from '../../utils/path-tree.util';

/** One path as a branching tree. Selection lives in the URL so it can be shared/back-navigated. */
@Component({
  selector: 'app-path-tree',
  imports: [RouterLink, Icon, ProgressBar, NodeDrawer, PathTreeView, TreeLock],
  templateUrl: './path-tree.html',
  styleUrl: './path-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathTree {
  private readonly router = inject(Router);
  private readonly paths = inject(CareerPathsService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);

  readonly pathId = input.required<string>();
  /** ?module=<rung>-<module> */
  readonly module = input<string>();
  /** ?stage=<milestone id> */
  readonly stage = input<string>();

  readonly path = computed(() => this.paths.byId(this.pathId()));
  readonly isMine = computed(() => this.pathId() === this.session.pathId());
  readonly context = computed<TreeContext>(() => ({
    records: this.session.courseRecords(),
    signedOff: this.session.signedOff(),
    mine: this.isMine(),
  }));
  readonly pct = computed(() =>
    this.path() ? pathPercent(this.path()!, this.session.courseRecords()) : 0
  );
  readonly stageTitle = computed(() => this.session.currentStage()?.title ?? null);

  readonly detail = computed(() => {
    const p = this.path();
    if (!p || this.session.treeLocked()) return null;
    if (this.module()) {
      const [ri, mi] = this.module()!.split('-').map(Number);
      return moduleDetail(p, this.context(), ri, mi);
    }
    const stage = this.stage();
    if (stage) {
      // Older links used the rung index the stage follows.
      const legacy = /^\d+$/.test(stage)
        ? p.milestones.find((m) => m.afterRung === Number(stage))?.id
        : undefined;
      return stageDetail(p, this.context(), legacy ?? stage);
    }
    return null;
  });

  readonly otherPaths = computed(() => this.paths.paths().filter((p) => p.id !== this.pathId()));

  openModule(ri: number, mi: number): void {
    this.router.navigate([], { queryParams: { module: `${ri}-${mi}`, stage: null } });
  }

  openStage(milestoneId: string): void {
    this.router.navigate([], { queryParams: { stage: milestoneId, module: null } });
  }

  close(): void {
    this.router.navigate([], { queryParams: { module: null, stage: null } });
  }

  onAction(action: DrawerAction): void {
    if (action.toast) this.toast.show(action.toast, 'info');
    this.close();
  }

  makeMine(): void {
    const p = this.path();
    if (!p || this.session.treeLocked()) return;
    this.session.choosePath(p.id);
    this.toast.show(`You're now climbing ${p.name}`);
  }
}
