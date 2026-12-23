import {
  type FitSuggestion,
  type LayoutResult,
  type LayoutWarning,
  MIN_NAME_SIZE,
} from '@/layout';
import type { DetailKey, PageSettings } from '@/model';

export interface PageAction {
  readonly label: string;
  readonly page: Partial<PageSettings>;
}

export interface LayoutNotice {
  readonly text: string;
  /** What helps, most useful first. */
  readonly actions: readonly PageAction[];
}

const DETAIL_NAMES: Readonly<Record<DetailKey, string>> = {
  nickname: 'nicknames',
  job: 'jobs',
  workplace: 'workplaces',
  location: 'places',
  birthday: 'birthdays',
  groups: 'other groups',
};

const ACTIONS: Readonly<Record<FitSuggestion, PageAction | undefined>> = {
  'use-landscape': {
    label: 'Turn the page sideways',
    page: { orientation: 'landscape' },
  },
  'use-portrait': {
    label: 'Turn the page upright',
    page: { orientation: 'portrait' },
  },
  'use-a3': { label: 'Use A3 paper', page: { paper: 'a3' } },
  // Only the user knows which of the details still shown matters less.
  'hide-details': undefined,
};

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

function describe(warnings: readonly LayoutWarning[]): string {
  if (warnings.some(({ code }) => code === 'does-not-fit'))
    return `This map is too large for the page. Printed names would be smaller than ${MIN_NAME_SIZE} pt and hard to read.`;
  const measures = warnings.flatMap(warning => {
    if (warning.code === 'names-cut') return ['shortens long names'];
    if (warning.code !== 'details-dropped') return [];
    const names = warning.details.map(detail => DETAIL_NAMES[detail]);
    return [`leaves out ${listFormat.format(names)}`];
  });
  return `To fit the page, the map ${listFormat.format(measures)}.`;
}

/** The most serious warnings come first. */
const SEVERITY: readonly LayoutWarning['code'][] = [
  'does-not-fit',
  'names-cut',
  'details-dropped',
];

/** What is wrong in plain words, with the steps that help. */
export function readLayoutNotice({
  warnings,
}: Pick<LayoutResult, 'warnings'>): LayoutNotice | null {
  const warning = SEVERITY.flatMap(code =>
    warnings.filter(option => option.code === code)
  )[0];
  if (!warning) return null;
  return {
    text: describe(warnings),
    actions: warning.suggestions.flatMap(option => ACTIONS[option] ?? []),
  };
}
