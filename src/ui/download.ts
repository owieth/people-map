export function downloadFile(name: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari starts reading the file after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A name that every system accepts, without an extension. */
export function toFileName(title: string): string {
  const allowed = title.replace(/[\p{C}\s\\/:*?"<>|]+/gu, ' ');
  const short = [...allowed.replace(/^[.\s]+/, '')]
    .slice(0, 60)
    .join('')
    .trim();
  return short || 'Map';
}
