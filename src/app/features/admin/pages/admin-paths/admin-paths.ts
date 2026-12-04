import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { removeMilestone } from '../../../my-path/utils/ladder-edit.util';
import { AddCoursePanel } from '../../components/add-course-panel/add-course-panel';
import { pathSummary } from '../../utils/admin-review.util';

/**
 * Every career path with its career stages, which can be deleted here, and a way to add catalogue
 * courses to a path. Moving and removing courses happens in the ladder editor on the path tree.
 */
@Component({
  selector: 'app-admin-paths',
  imports: [RouterLink, Icon, AddCoursePanel],
  templateUrl: './admin-paths.html',
  styleUrl: './admin-paths.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPaths {
  private readonly paths = inject(CareerPathsService);
  private readonly toast = inject(ToastService);

  readonly summaries = computed(() => this.paths.paths().map(pathSummary));

  /** The stage waiting for its delete to be confirmed. */
  readonly confirming = signal<string | null>(null);
  /** Open add-course panel, starting on this path ('' for none chosen). */
  readonly addingTo = signal<string | null>(null);

  deleteStage(pathId: string, stageId: string): void {
    const path = this.paths.byId(pathId);
    const stage = path?.milestones.find((m) => m.id === stageId);
    if (!path || !stage) return;
    this.paths.save(removeMilestone(path, stageId));
    this.confirming.set(null);
    this.toast.show(`Deleted the ${stage.title} stage from ${path.name}`);
  }

  added(message: string): void {
    this.addingTo.set(null);
    this.toast.show(message);
  }
}
