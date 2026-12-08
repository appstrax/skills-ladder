import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { NodeDrawer } from '../../../my-path/components/node-drawer/node-drawer';
import { PathTreeView } from '../../../my-path/components/path-tree-view/path-tree-view';
import {
  ONBOARDING_PATH,
  onboardingContext,
  onboardingDetail,
} from '../../utils/onboarding-tree.util';

/**
 * Company courses every new joiner finishes before career paths unlock, drawn like a career path
 * (FDE Foundation, one rung). A course opens in the same side panel as My Path's.
 */
@Component({
  selector: 'app-onboarding-overview',
  imports: [RouterLink, Icon, NodeDrawer, PathTreeView],
  template: `
    <div class="page stack">
      <section class="row wrap header">
        <!-- Once onboarding is done this page is a revisit, reached from FDE Foundation on My Path. -->
        @if (session.careerUnlocked()) {
          <a
            class="btn-page-secondary back"
            routerLink="/my-path">
            <app-icon
              name="arrow-left"
              [size]="16" />My path
          </a>
        }
        <div class="stack title-block">
          <span class="eyebrow">{{
            session.careerUnlocked() ? 'FDE Foundation' : 'Start here'
          }}</span>
          <h1 class="page-title">Company onboarding</h1>
          <span class="muted lead-line">
            @if (session.careerUnlocked()) {
              Where everyone starts. Open a course to read it again.
            } @else {
              Finish these courses first. They cover the tools and policies everyone at Appstrax
              uses, and they unlock the career paths.
            }
          </span>
        </div>
      </section>
      <app-path-tree-view
        [path]="path"
        [context]="context()"
        [selectedId]="selectedId()"
        [spotlight]="detail() !== null"
        [startOpen]="true"
        [celebrating]="session.pendingCelebrations()"
        [paused]="detail() !== null"
        (courseSelected)="selectedId.set($event)" />
    </div>
    @if (detail(); as d) {
      <app-node-drawer
        [detail]="d"
        [clearScrim]="true"
        (closed)="selectedId.set(null)" />
    }
  `,
  styles: `
    .page {
      gap: var(--sp-8);
    }
    .header {
      gap: 20px;
    }
    .title-block {
      flex: 1 1 260px;
      gap: 4px;
    }
    .lead-line {
      max-width: 640px;
      font-size: var(--text-base);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingOverview {
  protected readonly session = inject(SessionStore);

  readonly path = ONBOARDING_PATH;
  readonly context = computed(() => onboardingContext(this.session.companyDone()));
  /** The course open in the side panel. */
  readonly selectedId = signal<string | null>(null);
  readonly detail = computed(() => {
    const id = this.selectedId();
    return id ? onboardingDetail(id, this.session.companyDone()) : null;
  });
}
