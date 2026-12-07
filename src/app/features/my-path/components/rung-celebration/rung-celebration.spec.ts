import { TestBed } from '@angular/core/testing';

import { RungCelebration } from './rung-celebration';

describe('RungCelebration', () => {
  it('throws one barrel at each target, spaced out', async () => {
    const fixture = TestBed.createComponent(RungCelebration);
    fixture.componentRef.setInput('barrels', [
      { dx: -120, dy: 80 },
      { dx: 140, dy: 160 },
      { dx: -120, dy: 240 },
    ]);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    const barrels = host.querySelectorAll<HTMLElement>('.barrel');
    expect(barrels.length).toBe(3);
    expect(barrels[1].style.getPropertyValue('--dx')).toBe('140px');
    expect(barrels[1].style.getPropertyValue('--dy')).toBe('160px');
    expect(barrels[1].style.getPropertyValue('--delay')).toBe('1100ms');
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });
});
