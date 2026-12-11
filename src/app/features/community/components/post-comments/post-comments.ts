import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { timeAgoFrom } from '../../../../core/utils/format.util';
import { CommunityComment, CommunityPost } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import { COMMENT_MAX } from '../../utils/community.util';
import { MyAvatar } from '../../../../shared/components/my-avatar/my-avatar';

interface Thread {
  comment: CommunityComment;
  replies: CommunityComment[];
}

/** A post's comments, with one level of replies. */
@Component({
  selector: 'app-post-comments',
  imports: [MyAvatar, Avatar, Icon, NgTemplateOutlet],
  templateUrl: './post-comments.html',
  styleUrl: './post-comments.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostComments {
  protected readonly store = inject(CommunityStore);

  readonly post = input.required<CommunityPost>();
  readonly max = COMMENT_MAX;

  readonly threads = computed<Thread[]>(() => {
    const all = this.post().comments;
    return all
      .filter((c) => c.parentId === null)
      .map((comment) => ({ comment, replies: all.filter((r) => r.parentId === comment.id) }));
  });
  readonly canAccept = computed(
    () => this.post().kind === 'question' && this.post().author.id === this.store.meId()
  );

  readonly draft = signal('');
  /** Comment being replied to, edited or deleted. */
  readonly replyingTo = signal<string | null>(null);
  readonly editing = signal<string | null>(null);
  readonly deleting = signal<string | null>(null);
  readonly text = signal('');
  readonly error = signal('');

  readonly ago = (c: CommunityComment): string => timeAgoFrom(c.createdAt);

  value(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
  }

  /** Runs a store call; on failure shows why, on success clears the message. */
  private attempt(ok: boolean, text: string): boolean {
    const t = text.trim();
    this.error.set(ok ? '' : !t ? 'Write something first.' : t.length > COMMENT_MAX ? `Keep it to ${COMMENT_MAX} characters or fewer.` : 'That could not be saved.');
    return ok;
  }

  send(): void {
    if (this.attempt(this.store.addComment(this.post().id, this.draft()), this.draft())) this.draft.set('');
  }
  openReply(id: string): void {
    this.replyingTo.set(this.replyingTo() === id ? null : id);
    this.editing.set(null);
    this.text.set('');
    this.error.set('');
  }
  sendReply(parentId: string): void {
    if (this.attempt(this.store.addComment(this.post().id, this.text(), parentId), this.text())) {
      this.replyingTo.set(null);
      this.text.set('');
    }
  }
  openEdit(c: CommunityComment): void {
    this.editing.set(c.id);
    this.replyingTo.set(null);
    this.text.set(c.text);
    this.error.set('');
  }
  saveEdit(id: string): void {
    if (this.attempt(this.store.editComment(this.post().id, id, this.text()), this.text())) this.editing.set(null);
  }
  remove(id: string): void {
    this.store.deleteComment(this.post().id, id);
    this.deleting.set(null);
  }
}
