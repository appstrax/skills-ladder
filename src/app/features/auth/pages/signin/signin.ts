import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { MESSAGES } from '@shared/auth-messages';

import { AuthStore } from '../../../../core/state/auth.store';
import { TextField } from '../../components/text-field/text-field';

@Component({
  selector: 'app-signin',
  imports: [RouterLink, TextField],
  templateUrl: './signin.html',
  styleUrl: './signin.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Signin {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  readonly email = signal('');
  readonly password = signal('');
  readonly error = signal('');
  readonly loading = signal(false);

  /** Typing again dismisses the last error. */
  edit(field: 'email' | 'password', value: string): void {
    this[field].set(value);
    this.error.set('');
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.loading()) return;
    const email = this.email().trim();
    if (!email || !this.password()) {
      this.error.set(MESSAGES.credentialsRequired);
      return;
    }
    this.error.set('');
    this.loading.set(true);
    const result = await this.auth.login(email, this.password());
    this.loading.set(false);
    if (!result.ok) {
      this.error.set(result.error);
      return;
    }
    // Always the dashboard, whatever page the guard interrupted.
    await this.router.navigateByUrl('/dashboard');
  }
}
