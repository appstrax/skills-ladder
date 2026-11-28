import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

@Component({
  selector: 'app-ready',
  imports: [RouterLink, CharacterSprite, StepIndicator],
  templateUrl: './ready.html',
  styleUrl: './ready.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Ready {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);

  start(): void {
    this.session.completeOnboarding();
    this.toast.show(`Welcome aboard. Happy climbing!`);
    this.router.navigateByUrl('/dashboard');
  }
}
