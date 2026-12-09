import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { NodeDrawer } from '../../../my-path/components/node-drawer/node-drawer';
import { PathTreeView } from '../../../my-path/components/path-tree-view/path-tree-view';
import {
  onboardingContext,
  onboardingDetail,
  onboardingNotes,
  onboardingPath,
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
              Where everyone starts. Open a course to see its steps and the proof you sent.
            } @else {
              Do each course and send the proof it asks for. Your career paths unlock once every
              course is sent; an admin reviews the proof and adds its XP.
            }
          </span>
        </div>
      </section>
      <app-path-tree-view
        [path]="path()"
        [context]="context()"
        [selectedId]="selectedId()"
        [spotlight]="detail() !== null"
        [foldable]="false"
        [cardNotes]="notes()"
        [celebrating]="session.pendingCelebrations()"
        [paused]="detail() !== null"
        (courseSelected)="selectedId.set($event)">
        <!-- Where onboarding leads: the learner's own path. -->
        <div
          treeEnd
          class="tree-end">
          <span
            class="end-trunk"
            [class.is-lit]="allVerified()"></span>
          @if (session.careerUnlocked()) {
            <a
              class="end-node lift"
              [routerLink]="
                session.myPathId() ? ['/my-path', session.myPathId()] : '/onboarding/path'
              "
              [queryParams]="session.myPathId() ? {} : { change: 1 }">
              <span
                class="end-icon"
                aria-hidden="true">
                <app-icon
                  name="ladder"
                  [size]="20" />
              </span>
              <span class="stack end-text">
                <strong>{{
                  session.myPathId() ? 'Continue to your path' : 'Choose your path'
                }}</strong>
                <span class="caption">{{
                  session.myPathId() ? session.path().name : 'Pick the career path to climb next'
                }}</span>
              </span>
              <app-icon
                name="chevron-right"
                [size]="18" />
            </a>
          } @else {
            <div class="end-node is-locked">
              <span
                class="end-icon"
                aria-hidden="true">
                <app-icon
                  name="lock"
                  [size]="18" />
              </span>
              <span class="stack end-text">
                <strong>Your career path</strong>
                <span class="caption"
                  >Unlocks once you’ve sent proof for every course ({{
                    session.companySentCount()
                  }}
                  of {{ session.companyCourses().length }})</span
                >
              </span>
            </div>
          }
        </div>
      </app-path-tree-view>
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
    .tree-end {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .end-trunk {
      width: 3px;
      height: 28px;
      background: var(--border);
      &.is-lit {
        background: var(--brand);
      }
    }
    .end-node {
      display: flex;
      align-items: center;
      gap: 14px;
      max-width: 100%;
      padding: 12px 18px 12px 12px;
      border: 2px solid var(--brand);
      border-radius: var(--radius-full);
      background: var(--brand-muted);
      color: var(--foreground);
      text-decoration: none;
      &.is-locked {
        border: 1px dashed var(--border);
        background: var(--background);
        color: var(--muted-foreground);
      }
    }
    .end-icon {
      display: grid;
      flex: none;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: var(--radius-full);
      background: var(--brand);
      color: var(--brand-foreground);
      .is-locked & {
        background: var(--muted);
        color: var(--muted-foreground);
      }
    }
    .end-text {
      gap: 2px;
      min-width: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingOverview {
  protected readonly session = inject(SessionStore);

  readonly path = computed(() => onboardingPath(this.session.companyCourses()));
  private readonly progress = computed(
    () =>
      [
        this.session.companyCourses(),
        this.session.companyDone(),
        this.session.onboardingProof(),
      ] as const
  );
  readonly context = computed(() => onboardingContext(...this.progress()));
  /** Lit like the trunk above it: once every course is verified. */
  readonly allVerified = computed(() =>
    this.session.companyCourses().every((c) => this.session.companyDone().includes(c.id))
  );
  /** Each card's steps, minutes and review status. */
  readonly notes = computed(() => onboardingNotes(...this.progress()));
  /** The course open in the side panel. */
  readonly selectedId = signal<string | null>(null);
  readonly detail = computed(() => {
    const id = this.selectedId();
    if (!id) return null;
    const [courses, done, proof] = this.progress();
    return onboardingDetail(courses, id, done, proof);
  });
}
