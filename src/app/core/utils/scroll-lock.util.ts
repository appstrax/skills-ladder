import { effect } from '@angular/core';

let locks = 0;
let before = '';

/** Stops the page behind from scrolling. Returns the function that lets it scroll again. */
function lockPageScroll(): () => void {
  if (locks++ === 0) {
    before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) document.documentElement.style.overflow = before;
  };
}

/**
 * Locks the page's scroll while a panel is open. Call it in a component's constructor; a panel
 * that is always mounted but shown sometimes passes when it is open.
 */
export function lockScrollWhile(open: () => boolean = () => true): void {
  effect((onCleanup) => {
    if (open()) onCleanup(lockPageScroll());
  });
}
