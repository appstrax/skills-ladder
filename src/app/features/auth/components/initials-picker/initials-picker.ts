import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';

const A = 65;

function seed(initials: string): string[] {
  const letters = initials.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).split('');
  while (letters.length < 3) letters.push('A');
  return letters;
}

function shift(letter: string, by: 1 | -1): string {
  return String.fromCharCode(((letter.charCodeAt(0) - A + by + 26) % 26) + A);
}

/** Arcade-style initials entry. Decoration only: it writes nothing to the form. */
@Component({
  selector: 'app-initials-picker',
  template: `
    <div
      class="picker"
      role="group"
      aria-label="Arcade initials (decoration)">
      @for (letter of slots(); track $index) {
        <div
          class="slot"
          (keydown)="onKey($event, $index)">
          <button
            type="button"
            class="btn-form"
            [attr.aria-label]="'Slot ' + ($index + 1) + ' up'"
            (click)="move($index, 1)">
            ▲
          </button>
          <span class="slot-letter">{{ letter }}</span>
          <button
            type="button"
            class="btn-form"
            [attr.aria-label]="'Slot ' + ($index + 1) + ' down'"
            (click)="move($index, -1)">
            ▼
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .picker {
      display: flex;
      justify-content: center;
      gap: 12px;
    }
    .slot {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .slot-letter {
      font-family: var(--font-display);
      font-size: 24px;
      color: var(--px-coin, var(--brand));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InitialsPicker {
  readonly initials = input('');
  readonly slots = linkedSignal(() => seed(this.initials()));

  move(index: number, by: 1 | -1): void {
    this.slots.update((s) => s.map((l, i) => (i === index ? shift(l, by) : l)));
  }

  onKey(event: KeyboardEvent, index: number): void {
    if (event.key === 'ArrowUp') this.move(index, 1);
    else if (event.key === 'ArrowDown') this.move(index, -1);
    else return;
    event.preventDefault();
  }
}
