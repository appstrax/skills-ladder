import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { pathCourses } from '../../../../core/utils/path-progress.util';
import { PageHeader } from '../../../../shared/components/page-header/page-header';

/** Admin list of career paths, each linking to its ladder editor. */
@Component({
  selector: 'app-admin-paths',
  imports: [RouterLink, PageHeader],
  template: `
    <div class="page stack">
      <app-page-header
        eyebrow="Admin"
        title="Career ladders"
        lead="Add, remove, swap and move courses, set their points, and manage the career stages on each path." />
      <div class="grid">
        @for (p of rows(); track p.id) {
          <a
            class="card stack ladder lift"
            [routerLink]="['/admin/paths', p.id]">
            <span class="ladder-icon">{{ p.short }}</span>
            <strong class="card-title">{{ p.name }}</strong>
            <span class="caption"
              >{{ p.rungs }} rungs · {{ p.modules }} modules · {{ p.courses }} courses ·
              {{ p.stages }} stages</span
            >
            <span class="btn-chip edit">Edit ladder</span>
          </a>
        }
      </div>
      <p class="muted note">
        Placeholder: saved ladders are kept in this browser until the ladder moves to the database.
      </p>
    </div>
  `,
  styles: `
    .page {
      gap: var(--sp-6);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: var(--sp-4);
    }
    .ladder {
      gap: var(--sp-2);
      color: var(--foreground);
    }
    .ladder-icon {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: var(--radius-md);
      background: var(--brand);
      color: var(--brand-foreground);
      font-weight: var(--fw-heavy);
    }
    .edit {
      align-self: flex-start;
      margin-top: var(--sp-2);
    }
    .note {
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPaths {
  private readonly paths = inject(CareerPathsService);

  readonly rows = computed(() =>
    this.paths.paths().map((p) => ({
      id: p.id,
      name: p.name,
      short: p.short,
      rungs: p.rungs.length,
      modules: p.rungs.reduce((n, r) => n + r.modules.length, 0),
      courses: pathCourses(p).length,
      stages: p.milestones.length,
    }))
  );
}
