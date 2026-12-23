import type { EditorStore } from '../editor-store';

const EDITABLE =
  'input, textarea, [contenteditable]:not([contenteditable=false])';
const OPEN_DIALOG = '[role=dialog], [role=alertdialog]';

/**
 * Spreadsheets and word processors copy text together with a picture of it. A
 * copied file can have its name as plain text, which only matters to a field.
 */
function isText({ target, clipboardData }: ClipboardEvent): boolean {
  const types = clipboardData?.types ?? [];
  if (!types.includes('text/plain')) return false;
  return (
    types.includes('text/html') ||
    types.includes('text/rtf') ||
    (target instanceof Element && target.matches(EDITABLE))
  );
}

/** Photos go to the selected person, or become new people when nobody is selected. */
export function listenForPastedPhotos(
  store: Pick<EditorStore, 'getState' | 'requestPhoto'>
): () => void {
  function onPaste(event: ClipboardEvent): void {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length === 0 || isText(event)) return;
    const { photoRequest, selection } = store.getState();
    if (photoRequest || document.querySelector(OPEN_DIALOG)) return;
    event.preventDefault();
    store.requestPhoto({
      files,
      personId: selection?.kind === 'person' ? selection.personId : null,
    });
  }
  window.addEventListener('paste', onPaste);
  return () => window.removeEventListener('paste', onPaste);
}
