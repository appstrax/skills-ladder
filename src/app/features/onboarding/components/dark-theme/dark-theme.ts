import { ChangeDetectionStrategy, Component, inject, OnDestroy } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ThemeService } from '../../../../core/theme/theme.service';

/** Holds every onboarding page in the plain dark theme, whatever theme the learner picked, for now. */
@Component({
  selector: 'app-onboarding-dark-theme',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingDarkTheme implements OnDestroy {
  private readonly release = inject(ThemeService).force('dark');

  ngOnDestroy(): void {
    this.release();
  }
}
