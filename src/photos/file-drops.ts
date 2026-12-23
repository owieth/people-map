const EDITABLE =
  'input, textarea, [contenteditable]:not([contenteditable=false])';

/** A text field takes the address of a link as text. */
function opensInTab({ target, dataTransfer }: DragEvent): boolean {
  if (!dataTransfer) return false;
  if (dataTransfer.types.includes('Files')) return true;
  const isField = target instanceof Element && target.matches(EDITABLE);
  return dataTransfer.types.includes('text/uri-list') && !isField;
}

/**
 * A file or link dropped where nothing takes it would replace the app in the tab.
 * Drop zones call `preventDefault` themselves, and this leaves them alone.
 */
export function ignoreStrayFileDrops(): () => void {
  function ignore(event: DragEvent): void {
    if (event.defaultPrevented || !opensInTab(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
  }
  window.addEventListener('dragover', ignore);
  window.addEventListener('drop', ignore);
  return () => {
    window.removeEventListener('dragover', ignore);
    window.removeEventListener('drop', ignore);
  };
}
