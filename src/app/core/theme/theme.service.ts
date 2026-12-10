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

  /** The learner's saved choice. */
  readonly mode = signal<ThemeMode>(this.initialMode());
  /** A theme a page holds the app in, whatever the saved choice. It is never saved. */
  private readonly forced = signal<ThemeMode | null>(null);

  constructor() {
    effect(() => {
      this.document.documentElement.dataset['theme'] = this.forced() ?? this.mode();
    });
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, this.mode());
      } catch {
        // ignore
      }
    });
  }

  /**
   * Shows `mode` until the returned function is called, leaving the saved choice alone. Releasing
   * brings back whatever was forced before, so a page can override the one around it.
   */
  force(mode: ThemeMode): () => void {
    const before = this.forced();
    this.forced.set(mode);
    return () => this.forced.set(before);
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
    // Retro is the product's default look; light and dark are opt-in from the navbar.
    return 'retro';
  }
}
