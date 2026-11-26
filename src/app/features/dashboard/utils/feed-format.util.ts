import { formatRand } from '../../../core/utils/format.util';
import { ReviewableCourse } from '../models/feed.model';

export function pricePerXp(course: ReviewableCourse): string {
  return course.price ? `R${(course.price / (course.weight * 100)).toFixed(2)} per XP` : 'Free';
}

export function priceLabel(course: ReviewableCourse): string {
  return formatRand(course.price);
}
