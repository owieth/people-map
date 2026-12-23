import type { EditorStore } from './editor-store';

const INPUTS_WITHOUT_TEXT =
  'input:is([type=button],[type=checkbox],[type=color],[type=file],[type=radio],[type=range],[type=reset],[type=submit])';
const OWN_UNDO =
  'input, textarea, [contenteditable]:not([contenteditable=false])';
const DIALOG = '[role=dialog], [role=alertdialog]';

type Shortcut = 'undo' | 'redo';

/** Cmd or Ctrl with Z, Shift+Z or Y. */
export function readShortcut(
  event: Pick<
    KeyboardEvent,
    'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'
  >
): Shortcut | null {
  if (event.altKey || event.metaKey === event.ctrlKey) return null;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  // Cmd+Y opens the history in browsers on a Mac.
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
  return null;
}

/** On a dialog that edits the map itself, such as a bottom sheet with details. */
export const ALLOW_UNDO = { 'data-allow-undo': '' };

/** Text fields keep their own undo, and nothing changes behind a dialog. */
function handlesUndoItself(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const dialog = target.closest(DIALOG);
  if (dialog && !dialog.matches('[data-allow-undo]')) return true;
  return target.matches(OWN_UNDO) && !target.matches(INPUTS_WITHOUT_TEXT);
}

export function listenForShortcuts(
  store: Pick<EditorStore, Shortcut>
): () => void {
  function onKeyDown(event: KeyboardEvent): void {
    const shortcut = readShortcut(event);
    if (!shortcut || handlesUndoItself(event.target)) return;
    event.preventDefault();
    store[shortcut]();
  }
  // Capturing, because a disabled button swallows every key while it has the focus.
  const options = { capture: true };
  window.addEventListener('keydown', onKeyDown, options);
  return () => window.removeEventListener('keydown', onKeyDown, options);
}
