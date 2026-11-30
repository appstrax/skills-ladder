import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'retro';

const THEME_ORDER: ThemeMode[] = ['light', 'dark', 'retro'];

// v2: retro became the default, so themes saved under the old key (light/dark) are ignored.
const STORAGE_KEY = 'skills-ladder.theme.v2';

/** Cycles through the light, dark and retro themes in src/themes by setting <html data-theme>. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);

  readonly mode = signal<ThemeMode>(this.initialMode());

  constructor() {
    effect(() => {
      const mode = this.mode();
      this.document.documentElement.dataset['theme'] = mode;
      try {
        localStorage.setItem(STORAGE_KEY, mode);
      } catch {
        // ignore
      }
    });
  }

  /** The theme the next toggle() will switch to. */
  readonly next = computed(
    () => THEME_ORDER[(THEME_ORDER.indexOf(this.mode()) + 1) % THEME_ORDER.length]
  );

  toggle(): void {
    this.mode.set(this.next());
  }

  private initialMode(): ThemeMode {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (THEME_ORDER.includes(saved as ThemeMode)) return saved as ThemeMode;
    } catch {
      // ignore
    }
    // Retro is the product's default look; light and dark are opt-in from the top bar.
    return 'retro';
  }
}
