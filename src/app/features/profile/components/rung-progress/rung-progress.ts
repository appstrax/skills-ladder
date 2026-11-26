import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { CareerPath } from '../../../../core/models';
import { courseState, rungState } from '../../../../core/utils/path-progress.util';

/** Six-segment bar showing where the learner is on their ladder. */
@Component({
  selector: 'app-rung-progress',
  template: `
    <div
      class="bars"
      role="img"
      [attr.aria-label]="ariaLabel()">
      @for (s of segments(); track $index) {
        <span [style.--fill.%]="s.fill"></span>
      }
    </div>
    <div class="names">
      @for (s of segments(); track $index) {
        <span [class.is-current]="s.current">{{ s.name }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .bars,
    .names {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 6px;
    }
    .bars span {
      height: 10px;
      border-radius: var(--radius-full);
      background: linear-gradient(90deg, var(--brand) 0 var(--fill), var(--muted) var(--fill) 100%);
    }
    .names {
      font-size: var(--text-2xs);
      font-weight: var(--fw-semibold);
      color: var(--muted-foreground);
    }
    .names .is-current {
      color: var(--foreground);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RungProgress {
  readonly path = input.required<CareerPath>();

  readonly segments = computed(() =>
    this.path().rungs.map((r, ri) => {
      const state = rungState(true, ri);
      const courses = r.modules.flatMap((m, mi) =>
        m.courses.map((_, ci) => courseState(true, ri, mi, ci))
      );
      const fill = Math.round((courses.filter((c) => c === 'done').length / courses.length) * 100);
      return { name: r.name, fill, current: state === 'progress' };
    })
  );

  readonly ariaLabel = computed(() => {
    const done = this.segments().filter((s) => s.fill === 100).length;
    return `${done} rungs complete`;
  });
}
