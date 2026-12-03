import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { CareerPath } from '../../../../core/models';
import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { TreeContext } from '../../models/path-tree.model';
import { AHEAD_LABEL, buildTreeRows } from '../../utils/path-tree.util';
import { NodeDot } from '../node-dot/node-dot';

/** A path drawn as a branching tree. Shared by the employee page and the admin preview. */
@Component({
  selector: 'app-path-tree-view',
  imports: [NgTemplateOutlet, NodeDot],
  templateUrl: './path-tree-view.html',
  styleUrl: './path-tree-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathTreeView {
  readonly path = input.required<CareerPath>();
  readonly context = input.required<TreeContext>();

  readonly moduleSelected = output<{ rungIndex: number; moduleIndex: number }>();
  readonly stageSelected = output<string>();

  readonly labels = PROGRESS_LABEL;
  readonly aheadLabel = AHEAD_LABEL;

  readonly rows = computed(() => buildTreeRows(this.path(), this.context()));
}
