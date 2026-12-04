import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { InView } from './in-view';

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;

@Component({
  imports: [InView],
  template: `<div (appInView)="seen.push($event)"></div>`,
})
class Host {
  readonly seen: boolean[] = [];
}

describe('InView', () => {
  let report: Callback;
  let disconnect: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: Callback) {
          report = callback;
        }
        observe() {}
        disconnect = disconnect;
      }
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('only counts the element as in view once half of it is on screen', () => {
    const fixture = TestBed.createComponent(Host);
    report([{ isIntersecting: true, intersectionRatio: 0.1 }]);
    report([{ isIntersecting: true, intersectionRatio: 0.5 }]);
    report([{ isIntersecting: true, intersectionRatio: 0.4 }]);
    expect(fixture.componentInstance.seen).toEqual([false, true, false]);
  });

  it('stops watching when the element goes', () => {
    TestBed.createComponent(Host).destroy();
    expect(disconnect).toHaveBeenCalled();
  });
});
