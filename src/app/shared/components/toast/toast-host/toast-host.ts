import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { Icon } from '../../icon/icon';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  template: `
    @for (t of toast.toasts(); track t.id) {
      <div
        class="toast fade-in"
        [class.is-success]="t.variant === 'success'"
        role="status">
        <span class="toast-icon"
          ><app-icon
            [name]="t.variant === 'success' ? 'check' : 'bell'"
            [size]="14"
            [strokeWidth]="3"
        /></span>
        <span>{{ t.message }}</span>
        <button
          type="button"
          aria-label="Dismiss"
          (click)="toast.dismiss(t.id)">
          <app-icon
            name="close"
            [size]="14" />
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      z-index: 100;
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: center;
      pointer-events: none;
    }
    .toast {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 10px 10px 14px;
      border-radius: var(--radius-md);
      background: var(--inverse);
      color: var(--inverse-foreground);
      border: 1px solid var(--inverse-border, transparent);
      box-shadow: var(--shadow-lg);
      font-size: var(--text-sm);
      font-weight: var(--fw-semibold);
    }
    .toast-icon {
      width: 22px;
      height: 22px;
      border-radius: var(--radius-full);
      display: grid;
      place-items: center;
      background: var(--inverse-chip);
    }
    .is-success .toast-icon {
      background: var(--brand);
      color: var(--brand-foreground);
    }
    button {
      border: 0;
      background: transparent;
      color: var(--inverse-muted);
      cursor: pointer;
      display: grid;
      place-items: center;
      padding: 4px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastHost {
  protected readonly toast = inject(ToastService);
}
