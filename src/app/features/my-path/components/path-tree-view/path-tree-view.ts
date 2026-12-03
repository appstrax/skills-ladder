import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { CareerPath } from '../../../../core/models';
import { AHEAD_LABEL, PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { TreeContext } from '../../models/path-tree.model';
import { buildTree } from '../../utils/path-tree.util';
import { NodeDot } from '../node-dot/node-dot';

/** A course dragged to a new place: the rung it landed on and its index there. */
export interface CourseDrop {
  id: string;
  toRung: number;
  toIndex: number;
}

/**
 * A path drawn as a tree: rungs on the trunk, one branch per course. In edit mode (admins)
 * courses can be dragged within and between rungs, and each rung gets an add slot.
 */
@Component({
  selector: 'app-path-tree-view',
  imports: [NgTemplateOutlet, CdkDropListGroup, CdkDropList, CdkDrag, Icon, NodeDot],
  templateUrl: './path-tree-view.html',
  styleUrl: './path-tree-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathTreeView {
  readonly path = input.required<CareerPath>();
  readonly context = input.required<TreeContext>();
  readonly editable = input(false);
  /** Course or stage id to highlight while it's open in a panel. */
  readonly selectedId = input<string | null>(null);

  readonly courseSelected = output<string>();
  readonly stageSelected = output<string>();
  readonly courseDropped = output<CourseDrop>();
  readonly addCourse = output<number>();
  readonly moveRung = output<{ rungIndex: number; by: number }>();

  readonly labels = PROGRESS_LABEL;
  readonly aheadLabel = AHEAD_LABEL;

  readonly tree = computed(() => buildTree(this.path(), this.context()));

  dropped(event: CdkDragDrop<number, number, string>): void {
    this.courseDropped.emit({
      id: event.item.data,
      toRung: event.container.data,
      toIndex: event.currentIndex,
    });
  }
}
