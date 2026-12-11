import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { PostCard } from '../../components/post-card/post-card';
import { PostComposer } from '../../components/post-composer/post-composer';
import { FeedSort, FeedTab } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import { labelKey, matchLabels, TAB_LABEL } from '../../utils/community.util';
import { MyAvatar } from '../../../../shared/components/my-avatar/my-avatar';

/** The community feed: a post box on top and the company's posts below, with filters beside them. */
@Component({
  selector: 'app-community',
  imports: [MyAvatar, RouterLink, Icon, PostComposer, PostCard],
  templateUrl: './community.html',
  styleUrl: './community.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Community {
  protected readonly store = inject(CommunityStore);
  protected readonly session = inject(SessionStore);

  constructor() {
    // Other people's blogs, upvotes and comments: fetch now, then every 30 seconds while the page
    // is open, and again when the tab is brought back.
    let last = 0;
    const refresh = () => {
      // The tab coming back can land just after the timer: once is enough.
      if (document.visibilityState !== 'visible' || !this.store.signedIn() || Date.now() - last < 5000) return;
      last = Date.now();
      void this.store.loadBlogs();
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    });
  }

  readonly tabs: { id: FeedTab; icon: IconName }[] = [
    { id: 'all', icon: 'blocks' },
    { id: 'achievements', icon: 'trophy' },
    { id: 'questions', icon: 'help' },
    { id: 'discussions', icon: 'message' },
    { id: 'blogs', icon: 'edit' },
    { id: 'reviews', icon: 'star' },
  ];
  readonly tabLabel = TAB_LABEL;
  readonly sorts: { id: FeedSort; label: string }[] = [
    { id: 'newest', label: 'Newest' },
    { id: 'top', label: 'Top' },
  ];

  readonly byline = computed(() =>
    this.session.myPathId() ? this.session.path().name : `Level ${this.session.user().level}`
  );
  readonly filtered = computed(() => this.store.tab() !== 'all' || this.store.tag() !== null);

  /** What the person has typed in the label search. */
  protected readonly labelQuery = signal('');
  protected readonly labels = computed(() =>
    matchLabels(this.store.tagCounts(), this.labelQuery(), this.store.tag())
  );

  readonly isActiveTag = (tag: string): boolean =>
    this.store.tag() !== null && labelKey(this.store.tag()!) === labelKey(tag);

  setLabelQuery(event: Event): void {
    this.labelQuery.set((event.target as HTMLInputElement).value);
  }

  setSort(event: Event): void {
    this.store.setSort((event.target as HTMLSelectElement).value as FeedSort);
  }
}
