import type { Orientation, Paper } from '@/model';

export const PAPER_NAMES: Readonly<Record<Paper, string>> = {
  a4: 'A4',
  a3: 'A3',
};

export const ORIENTATION_NAMES: Readonly<Record<Orientation, string>> = {
  portrait: 'Portrait',
  landscape: 'Landscape',
};
