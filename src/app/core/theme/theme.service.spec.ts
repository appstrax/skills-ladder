import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { ThemeService } from './theme.service';

describe('ThemeService.force', () => {
  const shown = () => document.documentElement.dataset['theme'];
  let theme: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    theme = TestBed.inject(ThemeService);
    theme.mode.set('light');
    TestBed.tick();
  });

  it('shows the forced theme without changing the saved one, then lets go', () => {
    const release = theme.force('retro');
    TestBed.tick();
    expect(shown()).toBe('retro');
    expect(theme.mode()).toBe('light');
    release();
    TestBed.tick();
    expect(shown()).toBe('light');
  });

  it('gives back the theme that was forced before, so pages can nest', () => {
    const outer = theme.force('dark');
    const inner = theme.force('retro');
    TestBed.tick();
    expect(shown()).toBe('retro');
    inner();
    TestBed.tick();
    expect(shown()).toBe('dark');
    outer();
    TestBed.tick();
    expect(shown()).toBe('light');
  });
});
