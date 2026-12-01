import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { PowerBar } from './power-bar';

describe('PowerBar', () => {
  let fixture: ComponentFixture<PowerBar>;
  const el = () => fixture.nativeElement as HTMLElement;
  const label = () => el().querySelector('.label')?.textContent?.trim();
  const meter = () => el().querySelector('[role=meter]') as HTMLElement;

  function setPassword(value: string): void {
    fixture.componentRef.setInput('password', value);
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(PowerBar);
    fixture.detectChanges();
  });

  it('shows SCORE 0 for an empty password', () => {
    expect(label()).toBe('SCORE 0');
  });

  it('shows a score of 250 per level', () => {
    setPassword('abcdefgh');
    const level = Number(meter().getAttribute('aria-valuenow'));
    expect(level).toBeGreaterThan(0);
    expect(label()).toBe(`SCORE ${level * 250}`);
  });

  it('reaches the top score for a long mixed password', () => {
    setPassword('x7#Qm2!vLp9zAbCdEf12');
    expect(meter().getAttribute('aria-valuenow')).toBe('4');
    expect(label()).toBe('SCORE 1000');
  });
});
