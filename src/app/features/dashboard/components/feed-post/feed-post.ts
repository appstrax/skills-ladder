import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

import { initialsOf, timeAgo } from '../../../../core/utils/format.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { StarRating } from '../../../../shared/components/star-rating/star-rating';
import { FeedPost, ReviewableCourse } from '../../models/feed.model';
import { priceLabel, pricePerXp } from '../../utils/feed-format.util';

const ACTION_LABEL = {
  review: 'reviewed a course',
  discussion: 'started a discussion',
  milestone: 'reached a milestone',
} as const;

@Component({
  selector: 'app-feed-post',
  imports: [Avatar, Icon, StarRating],
  templateUrl: './feed-post.html',
  styleUrl: './feed-post.scss',
  host: { class: 'card', '[class.is-mine]': 'post().mine' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedPostCard {
  readonly post = input.required<FeedPost>();
  readonly course = input<ReviewableCourse>();
  readonly liked = input(false);
  readonly myPaths = input<string[]>([]);
  readonly meName = input('');

  readonly like = output<void>();
  readonly comment = output<string>();

  readonly draft = signal('');

  readonly isMe = computed(() => this.post().mine || this.post().by === this.meName());
  readonly byLabel = computed(() => (this.isMe() ? 'You' : this.post().by));
  readonly initials = computed(() => initialsOf(this.post().by));
  readonly action = computed(() => ACTION_LABEL[this.post().kind]);
  readonly when = computed(() => timeAgo(this.post().ago));
  readonly pathName = computed(() => this.course()?.pathName ?? this.post().pathName ?? '');
  readonly onMyPath = computed(() => this.myPaths().includes(this.pathName()));
  readonly likeCount = computed(() => this.post().likes + (this.liked() ? 1 : 0));
  readonly price = computed(() => (this.course() ? priceLabel(this.course()!) : ''));
  readonly perXp = computed(() => (this.course() ? pricePerXp(this.course()!) : ''));

  sendComment(): void {
    const text = this.draft().trim();
    if (!text) return;
    this.comment.emit(text);
    this.draft.set('');
  }
}
