/**
 * A file dropped where nothing takes it would replace the app in the tab. Drop
 * zones call `preventDefault` themselves, and this leaves them alone.
 */
export function ignoreStrayFileDrops(): () => void {
  function ignore(event: DragEvent): void {
    if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files'))
      return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'none';
  }
  window.addEventListener('dragover', ignore);
  window.addEventListener('drop', ignore);
  return () => {
    window.removeEventListener('dragover', ignore);
    window.removeEventListener('drop', ignore);
  };
}
