import type { EditorStore } from '../editor-store';

const EDITABLE =
  'input, textarea, [contenteditable]:not([contenteditable=false])';
const OPEN_DIALOG = '[role=dialog], [role=alertdialog]';

/** Spreadsheets and word processors copy text together with a picture of it. */
function isTextForField({ target, clipboardData }: ClipboardEvent): boolean {
  return (
    target instanceof Element &&
    target.matches(EDITABLE) &&
    clipboardData?.types.includes('text/plain') === true
  );
}

/** Photos go to the selected person, or become new people when nobody is selected. */
export function listenForPastedPhotos(
  store: Pick<EditorStore, 'getState' | 'requestPhoto'>
): () => void {
  function onPaste(event: ClipboardEvent): void {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length === 0 || isTextForField(event)) return;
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
