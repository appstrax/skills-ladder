import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { DrawerAction, DrawerDetail } from '../../models/path-tree.model';
import { NodeDot } from '../node-dot/node-dot';

@Component({
  selector: 'app-node-drawer',
  imports: [NgTemplateOutlet, RouterLink, Icon, Avatar, NodeDot],
  templateUrl: './node-drawer.html',
  styleUrl: './node-drawer.scss',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeDrawer {
  readonly detail = input.required<DrawerDetail>();
  /** The page dims itself around a spotlit card, so the scrim only catches clicks. */
  readonly clearScrim = input(false);
  readonly closed = output<void>();
  readonly action = output<DrawerAction>();

  readonly labels = PROGRESS_LABEL;
}
