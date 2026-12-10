import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ReadableTextService } from '../../../core/services/readable-text.service';

/** A small on/off switch for the easy-to-read font. The whole row is a 44px target. */
@Component({
  selector: 'app-readable-switch',
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="text.on()"
      (click)="text.toggle()">
      <span
        class="track"
        aria-hidden="true"
        ><span class="knob"></span
      ></span>
      Easier-to-read text
    </button>
  `,
  styles: `
    button {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-height: 44px;
      padding: 0 4px;
      font: inherit;
      font-size: var(--text-sm);
      color: var(--muted-foreground);
      background: transparent;
      border: 0;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 3px solid var(--px-ladder);
      outline-offset: 3px;
    }
    .track {
      position: relative;
      width: 40px;
      height: 22px;
      background: var(--px-ink);
      border: 3px solid var(--px-ink);
      box-shadow: 0 0 0 2px var(--border);
    }
    .knob {
      position: absolute;
      top: 0;
      left: 0;
      width: 16px;
      height: 16px;
      background: var(--muted-foreground);
    }
    button[aria-checked='true'] {
      color: var(--foreground);
    }
    button[aria-checked='true'] .track {
      box-shadow: 0 0 0 2px var(--px-ladder);
    }
    button[aria-checked='true'] .knob {
      left: 18px;
      background: var(--px-ladder);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadableSwitch {
  protected readonly text = inject(ReadableTextService);
}
