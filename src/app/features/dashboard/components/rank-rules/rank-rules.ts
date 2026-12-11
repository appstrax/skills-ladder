import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-rank-rules',
  template: `
    <span class="label">How rank works</span>
    @for (r of rules; track r.title) {
      <div class="stack rule">
        <strong>{{ r.title }}</strong>
        <span class="text">{{ r.text }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 28px;
      border-radius: var(--radius-2xl);
    }
    .label {
      font-size: var(--text-xs);
      font-weight: var(--fw-bold);
      letter-spacing: var(--tracking-label);
      text-transform: uppercase;
      color: var(--inverse-accent);
    }
    .rule {
      gap: 4px;
    }
    strong {
      font-size: var(--text-md);
    }
    .text {
      font-size: var(--text-sm);
      line-height: 1.5;
      color: var(--inverse-muted);
    }
  `,
  host: { class: 'inverse' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankRules {
  readonly rules = [
    { title: 'Finished courses count most', text: 'Each course scores its weight × 100. A weight 9 course is worth nine Foundation courses.' },
    { title: 'Depth multiplies', text: 'Courses on your chosen path score 1.5×, rising to 2× once the whole path is done.' },
    { title: 'Modules are a bonus', text: 'Completing a module adds a flat 50 points, so collecting starter modules across paths will not carry you up the board.' },
  ];
}
