import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Section label row: [Title] [count chip] ……… [Link ›] */
@Component({
  selector: 'app-section-head',
  imports: [RouterLink],
  template: `
    <span class="section-title">{{ title() }}</span>
    @if (count()) {
      <span class="count-chip">{{ count() }}</span>
    }
    @if (linkLabel() && link()) {
      <a
        class="head-link"
        [routerLink]="link()"
        >{{ linkLabel() }} ›</a
      >
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionHead {
  readonly title = input.required<string>();
  readonly count = input<string>();
  readonly link = input<string | unknown[]>();
  readonly linkLabel = input<string>();
}
