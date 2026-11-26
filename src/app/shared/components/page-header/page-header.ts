import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Eyebrow + title + lead text, with an optional actions slot on the right. */
@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.html',
  styleUrl: './page-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeader {
  readonly eyebrow = input<string>();
  readonly title = input.required<string>();
  readonly lead = input<string>();
}
