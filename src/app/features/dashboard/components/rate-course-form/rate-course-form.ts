import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { formatRand } from '../../../../core/utils/format.util';
import { StarRating } from '../../../../shared/components/star-rating/star-rating';
import { ReviewableCourse, ReviewDraft } from '../../models/feed.model';

@Component({
  selector: 'app-rate-course-form',
  imports: [StarRating],
  templateUrl: './rate-course-form.html',
  styleUrl: './rate-course-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RateCourseForm {
  readonly courses = input.required<ReviewableCourse[]>();
  readonly posted = output<ReviewDraft>();

  readonly courseId = signal('');
  readonly quality = signal(0);
  readonly value = signal(0);
  readonly text = signal('');
  readonly error = signal('');

  readonly canPost = computed(() => !!this.courseId() && this.quality() > 0 && this.value() > 0);
  readonly options = computed(() =>
    this.courses().map((c) => ({ id: c.id, label: `${c.title} (${formatRand(c.price)})` }))
  );

  submit(): void {
    if (!this.canPost()) {
      this.error.set('Choose a course and give both ratings first.');
      return;
    }
    this.posted.emit({
      courseId: this.courseId(),
      quality: this.quality(),
      value: this.value(),
      text: this.text(),
    });
    this.courseId.set('');
    this.quality.set(0);
    this.value.set(0);
    this.text.set('');
    this.error.set('');
  }
}
