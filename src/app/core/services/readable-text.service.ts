import { Injectable, signal } from '@angular/core';

const KEY = 'skills-ladder.readable-questions';

/** Whether onboarding text is shown in a plain, easy-to-read font. Remembered between visits. */
@Injectable({ providedIn: 'root' })
export class ReadableTextService {
  readonly on = signal(this.saved());

  toggle(): void {
    this.on.update((on) => !on);
    try {
      localStorage.setItem(KEY, this.on() ? '1' : '0');
    } catch {
      // ignore: the choice just won't be remembered
    }
  }

  private saved(): boolean {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  }
}
