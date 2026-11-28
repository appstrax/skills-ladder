import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

interface Pillar {
  icon: IconName;
  title: string;
  text: string;
}

@Component({
  selector: 'app-welcome',
  imports: [RouterLink, Icon, StepIndicator],
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  protected readonly session = inject(SessionStore);

  readonly pillars: Pillar[] = [
    { icon: 'shield', title: 'Onboarding first', text: 'Four company courses unlock the career paths.' },
    { icon: 'ladder', title: 'Then climb one ladder', text: 'Every path has six rungs, from Foundations to a Capstone.' },
    { icon: 'trophy', title: 'Depth beats breadth', text: 'Your rank grows fastest on the path you choose.' },
  ];
}
