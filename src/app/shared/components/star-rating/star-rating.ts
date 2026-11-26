import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** 1–5 star rating. Read-only by default; set `editable` to pick a value. */
@Component({
  selector: 'app-star-rating',
  templateUrl: './star-rating.html',
  styleUrl: './star-rating.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StarRating {
  readonly value = model(0);
  readonly editable = input(false);
  readonly size = input(15);
  readonly label = input('Rating');

  readonly stars = [1, 2, 3, 4, 5];

  pick(n: number): void {
    if (this.editable()) this.value.set(n);
  }
}
