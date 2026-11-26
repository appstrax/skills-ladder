import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Logo } from '../../shared/components/logo/logo';

/** Chrome-less layout for the first-run flow. */
@Component({
  selector: 'app-onboarding-shell',
  imports: [RouterOutlet, Logo],
  template: `
    <div class="halo"></div>
    <main class="onboarding-main">
      <app-logo />
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-height: 100vh;
      overflow: hidden;
    }
    .halo {
      position: absolute;
      left: 50%;
      top: -320px;
      width: 900px;
      height: 640px;
      margin-left: -450px;
      border-radius: var(--radius-full);
      background: radial-gradient(circle, var(--brand-halo), transparent 65%);
      pointer-events: none;
    }
    .onboarding-main {
      position: relative;
      max-width: 1180px;
      margin: 0 auto;
      padding: 56px var(--page-gutter) 64px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 40px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingShell {}
