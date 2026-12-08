import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { EnrolForm } from '../../../courses/components/enrol-form/enrol-form';
import { DrawerAction, DrawerDetail } from '../../models/path-tree.model';
import { NodeDot } from '../node-dot/node-dot';

@Component({
  selector: 'app-node-drawer',
  imports: [NgTemplateOutlet, RouterLink, Icon, Avatar, NodeDot, EnrolForm],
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
  /** The learner sent an enrolment request from the drawer. */
  readonly requested = output<void>();
  /** The learner withdrew the pending request for this course id. */
  readonly cancelRequest = output<string>();

  /** The request form is open; it closes when another course opens. */
  readonly enrolling = linkedSignal({
    source: () => this.detail().enrolment?.courseId ?? null,
    computation: () => false,
  });

  onAction(action: DrawerAction): void {
    if (action.course === 'request') this.enrolling.set(true);
    else this.action.emit(action);
  }

  sent(): void {
    this.enrolling.set(false);
    this.requested.emit();
  }

  readonly labels = PROGRESS_LABEL;
}
