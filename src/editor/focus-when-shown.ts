export const MAP_ELEMENT_ID = 'map';

/** A `ref` that moves the focus to a new view, so it is announced and shortcuts work. */
export function focusWhenShown(element: HTMLElement | null): void {
  element?.focus();
}

/** For when the focused control disappears. */
export function focusMap(): void {
  document.getElementById(MAP_ELEMENT_ID)?.focus();
}
