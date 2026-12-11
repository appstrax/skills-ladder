import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, untracked } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { timeAgoFrom } from '../../../../core/utils/format.util';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { CommunityPost } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import { bodyToHtml, sanitizeBlogHtml } from '@shared/blog-html';

/** A published blog, opened full size over the feed. */
@Component({
  selector: 'app-blog-reader',
  imports: [Avatar, Icon],
  templateUrl: './blog-reader.html',
  styleUrl: './blog-reader.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class BlogReader {
  private readonly dom = inject(DomSanitizer);
  private readonly store = inject(CommunityStore);

  readonly post = input.required<CommunityPost>();
  readonly closed = output<void>();

  readonly ago = computed(() => timeAgoFrom(this.post().createdAt));
  /** The blog's HTML, cleaned again on the way out in case storage was edited by hand. */
  readonly content = computed(() => {
    const p = this.post();
    return this.dom.bypassSecurityTrustHtml(sanitizeBlogHtml(p.html || bodyToHtml(p.body)));
  });
  readonly readMinutes = computed(() => Math.max(1, Math.round(this.post().body.split(/\s+/).length / 220)));

  constructor() {
    lockScrollWhile();
    // The feed has a blog's plain text only: fetch its formatted text when it is opened.
    effect(() => {
      const p = this.post();
      if (!p.html) untracked(() => void this.store.loadBlogHtml(p.id));
    });
  }
}
