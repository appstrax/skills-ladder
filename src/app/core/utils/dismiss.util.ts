import { DestroyRef, inject } from '@angular/core';

/**
 * Closes a pop-up menu or panel when the user presses a mouse button outside it, or presses Escape.
 * Call it from a constructor or field initialiser; the listeners go away with the component.
 *
 * @param isOpen  whether the pop-up is showing (nothing is done while it is not)
 * @param close   how to close it
 * @param isInside whether a click's target counts as part of the pop-up (and its button)
 */
export function dismissOnOutside(isOpen: () => boolean, close: () => void, isInside: (target: Element) => boolean): void {
  const onPress = (e: MouseEvent) => {
    if (isOpen() && !isInside(e.target as Element)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen()) close();
  };
  // Asked for first, so a call outside an injection context fails before any listener is attached.
  const destroyRef = inject(DestroyRef);
  document.addEventListener('mousedown', onPress);
  document.addEventListener('keydown', onKey);
  destroyRef.onDestroy(() => {
    document.removeEventListener('mousedown', onPress);
    document.removeEventListener('keydown', onKey);
  });
}
