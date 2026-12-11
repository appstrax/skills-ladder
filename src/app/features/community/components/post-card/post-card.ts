import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { timeAgoFrom } from '../../../../core/utils/format.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { CommunityPost } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import { bodyMaxFor, isImageUrl, KIND_LABEL, NOTE_MAX, TITLE_MAX } from '../../utils/community.util';
import { BlogReader } from '../blog-reader/blog-reader';
import { PostComments } from '../post-comments/post-comments';
import { MyAvatar } from '../../../../shared/components/my-avatar/my-avatar';

/** One post in the feed: who wrote it, what it says, and how people reacted. */
@Component({
  selector: 'app-post-card',
  imports: [MyAvatar, RouterLink, Avatar, BlogReader, Icon, PostComments],
  templateUrl: './post-card.html',
  styleUrl: './post-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCard {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  protected readonly store = inject(CommunityStore);
  private readonly catalogue = inject(CourseCatalogueService);

  readonly post = input.required<CommunityPost>();

  readonly kindLabel = computed(() => KIND_LABEL[this.post().kind]);
  readonly hasCourse = computed(() => ['completed', 'starting', 'review'].includes(this.post().kind));
  /** Reviews are written when the certificate is verified, so they can be removed here but not edited. */
  readonly editable = computed(() => this.post().kind !== 'review' && this.store.canEdit(this.post().author));
  readonly stars = computed(() => {
    const rating = this.post().rating ?? 0;
    return [1, 2, 3, 4, 5].map((n) => n <= rating);
  });
  readonly courseLabel = computed(
    () => ({ completed: 'Completed course', starting: 'Starting course', review: 'Reviewed course' } as Record<string, string>)[this.post().kind] ?? ''
  );
  /** The catalogue title, falling back to the title saved with the post if the course is gone. */
  readonly courseTitle = computed(
    () => this.catalogue.byId(this.post().courseId ?? '')?.title ?? this.post().courseTitle ?? 'a course'
  );
  readonly ago = computed(() => timeAgoFrom(this.post().createdAt));
  readonly byline = computed(() => this.post().author.pathName ?? `Level ${this.post().author.level}`);
  readonly certImage = computed(() => {
    const url = this.post().certificateUrl;
    return url && isImageUrl(url) ? url : null;
  });
  /** Only my own profile page exists, so other authors are shown as plain names. */
  readonly mine = computed(() => this.post().author.id === this.store.meId());
  readonly liked = computed(() => this.post().likes.includes(this.store.meId()));
  readonly congratulated = computed(() => this.post().congrats.includes(this.store.meId()));

  /** The catalogue entry a Completed or Starting post is about. */
  readonly course = computed(() => this.catalogue.byId(this.post().courseId ?? ''));
  readonly courseCategory = computed(() => {
    const c = this.course();
    return c ? this.catalogue.categoryName(c.categoryId) : null;
  });
  readonly upvotes = computed(() => ['question', 'discussion', 'blog'].includes(this.post().kind));
  readonly answered = computed(() => this.post().kind === 'question' && !!this.post().acceptedCommentId);
  readonly kindIcon = computed(
    () => ({ completed: 'trophy', starting: 'play', question: 'help', discussion: 'message', blog: 'edit', review: 'star' } as const)[this.post().kind]
  );

  readonly showComments = signal(false);
  readonly menuOpen = signal(false);
  readonly editing = signal(false);
  readonly confirmingDelete = signal(false);
  readonly error = signal('');
  readonly titleMax = TITLE_MAX;
  readonly bodyMax = computed(() => bodyMaxFor(this.post().kind));
  /** Blog posts are long, so the feed shows the start and a Read more toggle. */
  readonly isBlog = computed(() => this.post().kind === 'blog');
  readonly readerOpen = signal(false);
  /** A blog with pictures or video in it: the feed shows a hint of that. */
  readonly noteMax = NOTE_MAX;

  readonly editTitle = signal('');
  readonly editBody = signal('');
  readonly editTags = signal('');

  constructor() {
    // Listen on the document only while the menu is open, not once per card for the life of the feed.
    effect((onCleanup) => {
      if (!this.menuOpen()) return;
      const onClick = (e: Event) => {
        if (!(e.target as Element).closest('.menu-wrap')) this.menuOpen.set(false);
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') this.closeMenu(true);
      };
      document.addEventListener('click', onClick);
      document.addEventListener('keydown', onKey);
      onCleanup(() => {
        document.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKey);
      });
    });
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  startEdit(): void {
    if (this.isBlog()) {
      void this.router.navigate(['/community/write', this.post().id]);
      return;
    }
    const p = this.post();
    this.editTitle.set(p.title);
    this.editBody.set(p.body);
    this.editTags.set(p.tags.join(', '));
    this.error.set('');
    this.editing.set(true);
    this.focusLater('.edit input, .edit textarea');
  }

  saveEdit(): void {
    const error = this.store.editPost(this.post().id, {
      title: this.editTitle(),
      body: this.editBody(),
      tags: this.editTags(),
    });
    this.error.set(error ?? '');
    if (!error) this.editing.set(false);
  }

  toggleMenu(): void {
    const open = !this.menuOpen();
    this.menuOpen.set(open);
    if (open) this.focusLater('.menu [role="menuitem"]');
  }

  closeMenu(returnFocus = false): void {
    this.menuOpen.set(false);
    if (returnFocus) this.focusLater('.menu-wrap .icon-btn');
  }

  /** Up and down move between the menu's items. */
  onMenuKey(event: KeyboardEvent): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const items = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu [role="menuitem"]'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + step + items.length) % items.length]?.focus();
  }

  /** Opens the menu's edit form. */
  menuEdit(): void {
    this.closeMenu();
    this.startEdit();
  }

  menuDelete(): void {
    this.closeMenu(true);
    this.confirmingDelete.set(true);
  }

  private focusLater(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  remove(): void {
    this.store.deletePost(this.post().id);
  }
}
