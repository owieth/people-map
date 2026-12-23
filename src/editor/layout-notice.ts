import type { FitSuggestion, LayoutResult, LayoutWarning } from '@/layout';
import type { DetailKey, PageSettings } from '@/model';

export interface LayoutNotice {
  readonly text: string;
  readonly action?: {
    readonly label: string;
    readonly page: Partial<PageSettings>;
  };
}

const DETAIL_NAMES: Readonly<Record<DetailKey, string>> = {
  nickname: 'nicknames',
  job: 'jobs',
  workplace: 'workplaces',
  location: 'places',
  birthday: 'birthdays',
  groups: 'other groups',
};

const ACTIONS: Readonly<Record<FitSuggestion, LayoutNotice['action']>> = {
  'use-landscape': {
    label: 'Turn the page sideways',
    page: { orientation: 'landscape' },
  },
  'use-a3': { label: 'Use A3 paper', page: { paper: 'a3' } },
  // Only the user knows which of the details still shown matters less.
  'hide-details': undefined,
};

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

function describe(warning: LayoutWarning): string {
  if (warning.code === 'does-not-fit')
    return 'This map is too large for the page.';
  const names = warning.details.map(detail => DETAIL_NAMES[detail]);
  return `To fit the page, the map leaves out ${listFormat.format(names)}.`;
}

/** The most serious warning in plain words, with the one step that helps most. */
export function readLayoutNotice({
  warnings,
}: Pick<LayoutResult, 'warnings'>): LayoutNotice | null {
  const warning =
    warnings.find(({ code }) => code === 'does-not-fit') ?? warnings[0];
  if (!warning) return null;
  const [suggestion] = warning.suggestions;
  return {
    text: describe(warning),
    action: suggestion && ACTIONS[suggestion],
  };
}
