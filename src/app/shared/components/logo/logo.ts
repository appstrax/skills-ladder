import { ChangeDetectionStrategy, Component } from '@angular/core';

import { Icon } from '../icon/icon';

@Component({
  selector: 'app-logo',
  imports: [Icon],
  template: `
    <span class="logo-mark"><app-icon name="ladder" [strokeWidth]="2.4" /></span>
    <span class="logo-word">Skill Ladder</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--foreground);
    }
    .logo-mark {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: var(--brand);
      color: var(--brand-foreground);
      display: grid;
      place-items: center;
    }
    .logo-word {
      font-weight: var(--fw-bold);
      font-size: var(--text-lg);
      letter-spacing: var(--tracking-tight);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {}
