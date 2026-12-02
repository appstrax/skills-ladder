import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { pathPercent, PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { NodeDot } from '../../components/node-dot/node-dot';
import { NodeDrawer } from '../../components/node-drawer/node-drawer';
import { TreeLock } from '../../components/tree-lock/tree-lock';
import { DrawerAction } from '../../models/path-tree.model';
import { buildTreeRows, moduleDetail, stageDetail } from '../../utils/path-tree.util';

/** One path as a branching tree. Selection lives in the URL so it can be shared/back-navigated. */
@Component({
  selector: 'app-path-tree',
  imports: [NgTemplateOutlet, RouterLink, Icon, ProgressBar, NodeDot, NodeDrawer, TreeLock],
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
  /** ?stage=<rung> */
  readonly stage = input<string>();

  readonly labels = PROGRESS_LABEL;

  readonly path = computed(() => this.paths.byId(this.pathId()));
  readonly isMine = computed(() => this.pathId() === this.session.pathId());
  readonly pct = computed(() => (this.path() ? pathPercent(this.path()!, this.isMine()) : 0));
  readonly rows = computed(() => (this.path() ? buildTreeRows(this.path()!, this.isMine()) : []));

  readonly detail = computed(() => {
    const p = this.path();
    if (!p) return null;
    if (this.module()) {
      const [ri, mi] = this.module()!.split('-').map(Number);
      return moduleDetail(p, this.isMine(), ri, mi);
    }
    if (this.stage() != null) return stageDetail(p, this.isMine(), Number(this.stage()));
    return null;
  });

  readonly otherPaths = computed(() => this.paths.paths.filter((p) => p.id !== this.pathId()));

  openModule(ri: number, mi: number): void {
    this.router.navigate([], { queryParams: { module: `${ri}-${mi}`, stage: null } });
  }

  openStage(ri: number): void {
    this.router.navigate([], { queryParams: { stage: ri, module: null } });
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
    if (!p) return;
    this.session.choosePath(p.id);
    this.toast.show(`You're now climbing ${p.name}`);
  }
}
