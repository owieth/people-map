'use client';

/**
 * The slot for details (#13), next to the map on wide screens and below it on
 * small ones. `selection` in the editor state says what to show: a person, or the
 * list of groups. When it closes, return the focus to the person's card
 * (`[data-person-id]` on the map), or call `focusMap`. A bottom sheet that is a
 * dialog needs `ALLOW_UNDO` from `../shortcuts` to keep the shortcuts working.
 */
export function DetailsPanel() {
  return null;
}
