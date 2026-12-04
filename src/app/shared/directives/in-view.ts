import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

const HALF = 0.5;

/** Emits true when at least half the element is on screen, and false when it leaves. */
@Directive({ selector: '[appInView]' })
export class InView {
  readonly appInView = output<boolean>();

  constructor() {
    if (typeof IntersectionObserver === 'undefined') return;
    // isIntersecting is true for any overlap, so check the ratio against the threshold itself.
    const observer = new IntersectionObserver(
      ([entry]) => this.appInView.emit(entry.intersectionRatio >= HALF),
      { threshold: HALF }
    );
    observer.observe(inject(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }
}
