import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MAX_TOPIC_MENTORS } from '@shared/mentor-rules';

import { Avatar } from '../../../../shared/components/avatar/avatar';
import { MentorsStore } from '../../state/mentors.store';

/** Profile sidebar card: your path mentor and topic mentors, with a link to the Mentors page. */
@Component({
  selector: 'app-my-mentors-card',
  imports: [Avatar, RouterLink],
  template: `
    <div class="row head">
      <span class="card-title">My mentors</span>
      <a
        class="head-link ml-auto"
        routerLink="/mentors"
        >Manage ›</a
      >
    </div>

    <span class="label-caps path">Path mentor</span>
    @if (store.pathChoice(); as c) {
      <div class="row person">
        <app-avatar
          [initials]="c.mentor.initials"
          [seed]="c.mentor.firstName + ' ' + c.mentor.lastName"
          [size]="40" />
        <div class="stack">
          <strong>{{ c.mentor.firstName }} {{ c.mentor.lastName }}</strong>
          <span class="caption">{{
            c.status === 'accepted' ? 'Mentoring you' : 'Request sent'
          }}</span>
        </div>
      </div>
    } @else {
      <span class="caption">None yet</span>
    }

    <span class="label-caps topic"
      >Topic mentors · {{ store.topicChoices().length }} of {{ maxTopics }}</span
    >
    @for (c of store.topicChoices(); track c.id) {
      <div class="row person">
        <app-avatar
          [initials]="c.mentor.initials"
          [seed]="c.mentor.firstName + ' ' + c.mentor.lastName"
          [size]="32" />
        <span
          >{{ c.mentor.firstName }} {{ c.mentor.lastName }} ·
          <span class="topic">{{ c.mentor.area }}</span></span
        >
      </div>
    } @empty {
      <span class="caption">None yet</span>
    }
  `,
  styles: `
    :host {
      gap: var(--sp-3);
    }
    .head,
    .person {
      gap: var(--sp-3);
      align-items: center;
    }
    .person .stack {
      gap: 2px;
    }
    .path {
      color: var(--primary);
    }
    .topic {
      color: var(--destructive);
    }
  `,
  host: { class: 'card stack' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyMentorsCard {
  protected readonly store = inject(MentorsStore);
  protected readonly maxTopics = MAX_TOPIC_MENTORS;

  constructor() {
    // Always refresh: the store is shared, and another account may have used this browser.
    this.store.load();
  }
}
