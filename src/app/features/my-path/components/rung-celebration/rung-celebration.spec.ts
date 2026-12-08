import { TestBed } from '@angular/core/testing';

import { barrelSpinDeg, RungCelebration } from './rung-celebration';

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
    const barrels = host.querySelectorAll<HTMLElement>(':scope > .barrel');
    expect(barrels.length).toBe(3);
    expect(barrels[1].style.getPropertyValue('--dx')).toBe('140px');
    expect(barrels[1].style.getPropertyValue('--dy')).toBe('160px');
    expect(barrels[1].style.getPropertyValue('--delay')).toBe('1100ms');
    expect(barrels[1].style.getPropertyValue('--spin')).toBe(
      `${barrelSpinDeg({ dx: 140, dy: 160 })}deg`
    );
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('barrelSpinDeg', () => {
  // A 50px barrel turns once every 157px it rolls: down the trunk from Kong's hands (125px above
  // the rung box), then along the branch.
  it('turns once per circumference rolled, the way it travels', () => {
    expect(barrelSpinDeg({ dx: 157, dy: 32 })).toBeCloseTo(720, 0);
    expect(barrelSpinDeg({ dx: -157, dy: 32 })).toBeCloseTo(-720, 0);
  });
});
