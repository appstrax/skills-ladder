import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { Landing } from './landing';

describe('Landing page', () => {
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture: ComponentFixture<Landing> = TestBed.createComponent(Landing);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  const link = (text: string) =>
    Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.includes(text));

  it('offers sign in and sign up', () => {
    expect(link('Sign in')?.getAttribute('href')).toBe('/signin');
    expect(link('Create account')?.getAttribute('href')).toBe('/signup');
  });

  it('draws a six-rung ladder with a climber, hidden from screen readers', () => {
    const stage = el.querySelector('.stage');
    expect(stage?.getAttribute('aria-hidden')).toBe('true');
    expect(stage?.querySelectorAll('.rung').length).toBe(6);
    expect(stage?.querySelector('.man')).toBeTruthy();
  });

  it('carries its own heading and no logo, intro paragraph or cards', () => {
    expect(el.querySelector('h1')?.textContent).toContain('Welcome to Skill Ladder');
    expect(el.querySelector('app-logo')).toBeNull();
    expect(el.querySelector('p, .card')).toBeNull();
  });
});
