import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { PathOptionCard } from '../../components/path-option-card/path-option-card';
import { StepIndicator } from '../../components/step-indicator/step-indicator';
import { choosePathAction } from '../../utils/choose-path.util';

@Component({
  selector: 'app-choose-path',
  imports: [RouterLink, PathOptionCard, StepIndicator],
  templateUrl: './choose-path.html',
  styleUrl: './choose-path.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChoosePath {
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  protected readonly paths = inject(CareerPathsService).paths;

  /** `?change=1` when coming from Profile to switch path after onboarding. */
  readonly change = input<string>();
  readonly isChange = computed(() => !!this.change() && this.session.onboarded());

  /**
   * The learner's path when the page opened. Read once, so choosing doesn't flip the wording
   * ("Switch to", "Change path", Back to Profile) while the next page loads.
   */
  readonly current = this.session.myPathId();
  /** Starts on the learner's current path when changing; nothing on a first choice. */
  readonly selected = signal<string | null>(this.current);
  readonly selectedName = computed(
    () => this.paths().find((p) => p.id === this.selected())?.name ?? ''
  );
  readonly action = computed(() =>
    choosePathAction({
      selected: this.selected(),
      selectedName: this.selectedName(),
      current: this.current,
      isChange: this.isChange(),
    })
  );

  continue(): void {
    const id = this.selected();
    if (!id || this.action().disabled) return;
    this.session.choosePath(id);
    if (this.isChange()) {
      this.toast.show(`You're now climbing ${this.selectedName()}`);
      this.router.navigateByUrl('/my-path/' + id);
    } else {
      this.router.navigateByUrl('/onboarding/character');
    }
  }
}
