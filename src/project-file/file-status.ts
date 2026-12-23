import type { SaveInfo } from '@/storage';

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function fileStatusText(info: SaveInfo): string {
  if (info.fileSavedAt === undefined) return 'Not in a file yet';
  const date = DATE_FORMAT.format(info.fileSavedAt);
  return info.isFileCurrent
    ? `In a file since ${date}`
    : `Changed since the file of ${date}`;
}
