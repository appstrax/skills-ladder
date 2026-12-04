import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * A labelled text input with its hint and error, wired for screen readers: the input is marked
 * invalid and described by the error (or the hint when there is no error), and the error is an alert.
 * The id goes on the input only (not this element), so `#fieldId`, `#fieldId-error` and
 * `#fieldId-hint` are each unique on the page.
 */
@Component({
  selector: 'app-text-field',
  imports: [RouterLink],
  template: `
    <div class="field">
      <label
        class="field-label"
        [attr.for]="fieldId()"
        >{{ label() }}</label
      >
      <input
        class="input"
        [id]="fieldId()"
        [type]="type()"
        [attr.autocomplete]="autocomplete() || null"
        [attr.autocapitalize]="autocapitalize() || null"
        [attr.placeholder]="placeholder() || null"
        [value]="value()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        (input)="valueChange.emit($any($event.target).value)"
        (blur)="touched.emit()" />
      @if (hint()) {
      <p
        class="hint"
        [id]="fieldId() + '-hint'">
        {{ hint() }}
      </p>
      } @if (error()) {
      <p
        class="field-error"
        role="alert"
        [id]="fieldId() + '-error'">
        {{ error() }}
        @if (errorLink(); as link) {
        <a [routerLink]="link.href">{{ link.text }}</a>
        }
      </p>
      }
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextField {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input('');
  readonly type = input<'text' | 'email' | 'password'>('text');
  readonly autocomplete = input('');
  readonly autocapitalize = input('');
  readonly placeholder = input('');
  readonly hint = input('');
  readonly error = input('');
  /** A link shown after the error message, for example "Try signing in." */
  readonly errorLink = input<{ text: string; href: string } | null>(null);

  readonly valueChange = output<string>();
  readonly touched = output<void>();

  protected readonly describedBy = computed(() => {
    if (this.error()) return `${this.fieldId()}-error`;
    return this.hint() ? `${this.fieldId()}-hint` : null;
  });
}
