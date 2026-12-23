import type { PersonId } from '@/model';

export const MAP_ELEMENT_ID = 'map';
export const GROUPS_BUTTON_ID = 'groups-button';
export const PANEL_TITLE_ID = 'details-title';

/** A `ref` that moves the focus to a new view, so it is announced and shortcuts work. */
export function focusWhenShown(element: HTMLElement | null): void {
  element?.focus();
}

/** Returns the focus to a person on the map, or to the map itself. */
export function focusPerson(personId: PersonId): void {
  const map = document.getElementById(MAP_ELEMENT_ID);
  const card = map?.querySelector<HTMLElement | SVGElement>(
    `[data-person-id="${CSS.escape(personId)}"]`
  );
  (card ?? map)?.focus();
}

/** For when the focused control disappears. */
export function focusMap(): void {
  document.getElementById(MAP_ELEMENT_ID)?.focus();
}

export function focusGroupsButton(): void {
  document.getElementById(GROUPS_BUTTON_ID)?.focus();
}

export function focusPanel(): void {
  document.getElementById(PANEL_TITLE_ID)?.focus();
}
