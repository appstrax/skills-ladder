import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { InitialsPicker } from './initials-picker';

describe('InitialsPicker', () => {
  let fixture: ComponentFixture<InitialsPicker>;

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    el().querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
  const shown = () =>
    Array.from(el().querySelectorAll('.slot-letter'))
      .map((s) => s.textContent?.trim())
      .join('');

  function create(initials?: string): void {
    fixture = TestBed.createComponent(InitialsPicker);
    if (initials !== undefined) fixture.componentRef.setInput('initials', initials);
    fixture.detectChanges();
  }

  beforeEach(() => create());

  it('starts at AAA', () => {
    expect(shown()).toBe('AAA');
  });

  it('moves a slot up one letter', () => {
    button('Slot 1 up').click();
    fixture.detectChanges();
    expect(shown()).toBe('BAA');
  });

  it('wraps Z to A going up and A to Z going down', () => {
    button('Slot 2 down').click();
    fixture.detectChanges();
    expect(shown()).toBe('AZA');
    button('Slot 2 up').click();
    fixture.detectChanges();
    expect(shown()).toBe('AAA');
  });

  it('seeds the slots from the given initials', () => {
    create('jd');
    expect(shown()).toBe('JDA');
  });

  it('is labelled as decoration', () => {
    expect(el().querySelector('[role=group]')?.getAttribute('aria-label')).toBe(
      'Arcade initials (decoration)',
    );
  });
});
