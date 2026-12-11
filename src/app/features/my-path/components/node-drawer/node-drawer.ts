import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { EnrolForm } from '../../../courses/components/enrol-form/enrol-form';
import { DrawerAction, DrawerDetail } from '../../models/path-tree.model';
import { NodeDot } from '../node-dot/node-dot';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';

@Component({
  selector: 'app-node-drawer',
  imports: [NgTemplateOutlet, RouterLink, Icon, Avatar, NodeDot, EnrolForm],
  templateUrl: './node-drawer.html',
  styleUrl: './node-drawer.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeDrawer {
  constructor() {
    lockScrollWhile();
  }

  readonly detail = input.required<DrawerDetail>();
  /** The page dims itself around a spotlit card, so the scrim only catches clicks. */
  readonly clearScrim = input(false);
  /** The page is carrying out the action, e.g. withdrawing a request. */
  readonly busy = input(false);
  readonly closed = output<void>();
  readonly action = output<DrawerAction>();

  /** The request form is open; it closes when another course opens. */
  readonly enrolling = linkedSignal({
    source: () => this.detail().enrolment?.courseId ?? null,
    computation: () => false,
  });

  onAction(action: DrawerAction): void {
    if (action.course === 'request') this.enrolling.set(true);
    else this.action.emit(action);
  }

  /** Escape leaves the drawer, but not while the request form may hold a typed reason. */
  onEscape(): void {
    if (!this.enrolling()) this.closed.emit();
  }

  readonly labels = PROGRESS_LABEL;
}
