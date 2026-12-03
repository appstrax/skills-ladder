import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { PathOptionCard } from '../../components/path-option-card/path-option-card';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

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

  readonly selected = signal(this.session.pathId());
  readonly selectedName = computed(
    () => this.paths().find((p) => p.id === this.selected())?.name ?? ''
  );

  continue(): void {
    this.session.choosePath(this.selected());
    if (this.isChange()) {
      this.toast.show(`You're now climbing ${this.selectedName()}`);
      this.router.navigateByUrl('/my-path/' + this.selected());
    } else {
      this.router.navigateByUrl('/onboarding/character');
    }
  }
}
