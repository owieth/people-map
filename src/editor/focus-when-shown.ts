/** A `ref` that moves the focus to a new view, so it is announced and shortcuts work. */
export function focusWhenShown(element: HTMLElement | null): void {
  element?.focus();
}
