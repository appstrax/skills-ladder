import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MAX_RUNGS } from '@shared/catalogue';

import { CareerPath } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { tierFor, xpFor } from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  addMilestone,
  addRung,
  moveRung,
  removeCourse,
  removeMilestone,
  removeRung,
  removeRungBlocker,
  updateMilestone,
  updateRung,
} from '../../../my-path/utils/ladder-edit.util';
import { AddCoursePanel } from '../../components/add-course-panel/add-course-panel';

/** What's waiting for the admin to confirm: removing a rung, course or stage. */
type Confirming =
  | { kind: 'rung'; pathId: string; ri: number }
  | { kind: 'course'; pathId: string; id: string }
  | { kind: 'stage'; pathId: string; id: string };

/**
 * Each career path's ladder: its rungs, and on each rung its courses and the career stage after
 * it. Every change is saved for everyone straight away. The ladder editor on the path tree does
 * the same with dragging, for moving courses about.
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

  readonly all = this.paths.paths;
  readonly maxRungs = MAX_RUNGS;
  readonly xpFor = xpFor;
  readonly tierFor = tierFor;
  readonly removeRungBlocker = removeRungBlocker;

  readonly courseCount = computed(
    () => new Map(this.all().map((p) => [p.id, p.rungs.reduce((n, r) => n + r.courses.length, 0)]))
  );

  /** The path being saved; its controls wait meanwhile. */
  readonly saving = signal<string | null>(null);
  readonly confirming = signal<Confirming | null>(null);
  /** Open add-course panel: which path and rung it starts on. */
  readonly adding = signal<{ pathId: string | null; rung: number } | null>(null);
  /** The path whose "add rung" form is open. */
  readonly addingRung = signal<string | null>(null);

  stageAfter(path: CareerPath, ri: number) {
    return path.milestones.find((m) => m.afterRung === ri) ?? null;
  }

  isConfirming(c: Confirming): boolean {
    return JSON.stringify(this.confirming()) === JSON.stringify(c);
  }

  /** Saves a changed ladder for everyone; says what happened. */
  private async save(next: CareerPath, done: string): Promise<boolean> {
    if (this.saving()) return false;
    this.saving.set(next.id);
    const failed = await this.paths.save(next);
    this.saving.set(null);
    this.confirming.set(null);
    this.toast.show(failed ?? done, failed ? 'info' : 'success');
    return !failed;
  }

  private path(id: string): CareerPath | null {
    return this.paths.byId(id);
  }

  async addRung(pathId: string, name: string, tagline: string): Promise<void> {
    const path = this.path(pathId);
    if (!path) return;
    if (!name.trim()) return this.toast.show('Name the rung first.', 'info');
    if (await this.save(addRung(path, name, tagline), `Added the ${name.trim()} rung`)) {
      this.addingRung.set(null);
    }
  }

  renameRung(pathId: string, ri: number, change: { name?: string; tagline?: string }): void {
    const path = this.path(pathId);
    if (!path || (change.name !== undefined && !change.name.trim())) return;
    void this.save(updateRung(path, ri, change), 'Rung saved');
  }

  moveRung(pathId: string, ri: number, by: number): void {
    const path = this.path(pathId);
    if (path) void this.save(moveRung(path, ri, by), 'Rung moved');
  }

  removeRung(pathId: string, ri: number): void {
    const path = this.path(pathId);
    if (!path || removeRungBlocker(path, ri)) return;
    void this.save(removeRung(path, ri), `Removed the ${path.rungs[ri].name} rung`);
  }

  removeCourse(pathId: string, courseId: string, title: string): void {
    const path = this.path(pathId);
    if (path) void this.save(removeCourse(path, courseId), `Took ${title} off ${path.name}`);
  }

  addStage(pathId: string, ri: number): void {
    const path = this.path(pathId);
    if (path) void this.save(addMilestone(path, { afterRung: ri }), 'Career stage added');
  }

  updateStage(pathId: string, id: string, change: { title?: string; xp?: number }): void {
    const path = this.path(pathId);
    if (!path || (change.title !== undefined && !change.title.trim())) return;
    if (change.xp !== undefined && (!Number.isInteger(change.xp) || change.xp < 0)) {
      return this.toast.show('XP must be a whole number, 0 or more.', 'info');
    }
    void this.save(updateMilestone(path, id, change), 'Career stage saved');
  }

  deleteStage(pathId: string, id: string, title: string): void {
    const path = this.path(pathId);
    if (path) void this.save(removeMilestone(path, id), `Deleted the ${title} stage`);
  }

  added(message: string): void {
    this.adding.set(null);
    this.toast.show(message);
  }
}
