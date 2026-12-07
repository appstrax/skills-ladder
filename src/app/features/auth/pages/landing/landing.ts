import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/components/icon/icon';

/** The front door at "/": a climbing little man, then sign in or sign up. */
@Component({
  selector: 'app-landing',
  imports: [RouterLink, Icon],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {
  /** The six rungs of every path, bottom to top. */
  readonly rungs = [0, 1, 2, 3, 4, 5];
}
