import { ChangeDetectionStrategy, Component } from '@angular/core';

import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { OnboardingChecklist } from '../../components/onboarding-checklist/onboarding-checklist';

/** Company courses every new joiner finishes before career paths unlock. */
@Component({
  selector: 'app-onboarding-overview',
  imports: [PageHeader, OnboardingChecklist],
  template: `
    <div class="page stack">
      <app-page-header
        eyebrow="Start here"
        title="Company onboarding"
        lead="Finish these courses first. They cover the tools and policies everyone at Appstrax uses, and they unlock the career paths." />
      <app-onboarding-checklist
        class="checklist"
        [heading]="null" />
    </div>
  `,
  styles: `
    .page {
      gap: var(--sp-8);
    }
    .checklist {
      max-width: 760px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingOverview {}
