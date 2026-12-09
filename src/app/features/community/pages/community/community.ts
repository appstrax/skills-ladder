import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { PostCard } from '../../components/post-card/post-card';
import { PostComposer } from '../../components/post-composer/post-composer';
import { FeedSort, FeedTab } from '../../models/community.model';
import { CommunityStore } from '../../state/community.store';
import { labelKey, matchLabels, TAB_LABEL } from '../../utils/community.util';

/** The community feed: a post box on top and the company's posts below, with filters beside them. */
@Component({
  selector: 'app-community',
  imports: [RouterLink, Avatar, Icon, PostComposer, PostCard],
  templateUrl: './community.html',
  styleUrl: './community.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Community {
  protected readonly store = inject(CommunityStore);
  protected readonly session = inject(SessionStore);

  readonly tabs: { id: FeedTab; icon: IconName }[] = [
    { id: 'all', icon: 'blocks' },
    { id: 'achievements', icon: 'trophy' },
    { id: 'questions', icon: 'help' },
    { id: 'discussions', icon: 'message' },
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
