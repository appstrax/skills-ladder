import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { LearnerDetail } from '@shared/learner-api';

import { CHARACTERS } from '../../../../core/data/characters.data';
import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import {
  forLearner,
  pathPercent,
  sortedMilestones,
} from '../../../../core/utils/path-progress.util';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { Icon } from '../../../../shared/components/icon/icon';
import { OnboardingProof } from '../../components/onboarding-proof/onboarding-proof';
import { AdminApiService } from '../../services/admin-api.service';
import { courseGroups } from '../../utils/admin-review.util';

/** A learner's profile, read-only: account, strengths, path and courses, from the API. */
@Component({
  selector: 'app-learner-profile',
  imports: [DatePipe, RouterLink, Icon, CharacterSprite, OnboardingProof],
  templateUrl: './learner-profile.html',
  styleUrl: './learner-profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LearnerProfile {
  private readonly api = inject(AdminApiService);
  private readonly paths = inject(CareerPathsService);
  private readonly catalogue = inject(CourseCatalogueService);

  /** Route param `:id`. */
  readonly id = input.required<string>();

  readonly detail = signal<LearnerDetail | null>(null);
  readonly state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  readonly error = signal('');

  readonly learner = computed(() => this.detail()?.learner ?? null);
  readonly snapshot = computed(() => this.detail()?.snapshot ?? null);
  readonly learnerName = computed(() => {
    const l = this.learner();
    return l ? `${l.firstName} ${l.lastName}` : '';
  });

  readonly character = computed(
    () => CHARACTERS.find((c) => c.id === this.snapshot()?.characterId) ?? null
  );
  /** The path they chose, with their progress on it; null until they choose. */
  readonly path = computed(() => {
    const s = this.snapshot();
    const path = s?.pathChosen ? this.paths.byId(s.pathId ?? DEFAULT_PATH_ID) : null;
    if (!s || !path) return null;
    const shown = forLearner(path, s.courseRecords);
    const stage = sortedMilestones(shown)
      .filter((m) => s.signedOff.includes(m.id))
      .at(-1);
    return {
      id: path.id,
      name: path.name,
      percent: pathPercent(shown, s.courseRecords),
      stage: stage?.title ?? null,
    };
  });
  /** Paths their character's strengths suit, marking the one they chose. */
  readonly suited = computed(() =>
    (this.character()?.suits ?? []).flatMap((id) => {
      const p = this.paths.byId(id);
      return p ? [{ id, name: p.name, chosen: id === this.path()?.id }] : [];
    })
  );
  readonly courses = computed(() => {
    const s = this.snapshot();
    return s ? courseGroups(s, (id) => this.catalogue.byId(id)?.title ?? 'Unknown course') : [];
  });

  constructor() {
    effect(() => void this.load(this.id()));
  }

  /** Fetches the learner again after a decision, keeping the page as it is meanwhile. */
  async refresh(): Promise<void> {
    const id = this.id();
    try {
      const detail = await this.api.learner(Number(id));
      if (id === this.id() && detail) this.detail.set(detail);
    } catch {
      // the decision was recorded; the page catches up on the next visit
    }
  }

  async load(id: string): Promise<void> {
    this.state.set('loading');
    const numeric = Number(id);
    if (!Number.isSafeInteger(numeric) || numeric <= 0) {
      this.state.set('missing');
      return;
    }
    try {
      const detail = await this.api.learner(numeric);
      if (id !== this.id()) return;
      this.detail.set(detail);
      this.state.set(detail ? 'ready' : 'missing');
    } catch (error) {
      if (id !== this.id()) return;
      this.error.set((error as Error).message);
      this.state.set('error');
    }
  }
}
