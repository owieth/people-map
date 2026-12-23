import type { FitSuggestion, LayoutResult, LayoutWarning } from '@/layout';
import { type DetailKey, type MapDocument, updatePageSettings } from '@/model';

export interface LayoutNotice {
  readonly text: string;
  readonly action?: {
    readonly label: string;
    readonly change: (document: MapDocument) => MapDocument;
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

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

function describe(warning: LayoutWarning): string {
  if (warning.code === 'does-not-fit')
    return 'This map is too large for the page.';
  const names = warning.details.map(detail => DETAIL_NAMES[detail]);
  return `To fit the page, the map leaves out ${listFormat.format(names)}.`;
}

function createAction(
  suggestion: FitSuggestion,
  dropped: ReadonlySet<DetailKey>
): LayoutNotice['action'] {
  switch (suggestion) {
    case 'use-landscape':
      return {
        label: 'Turn the page sideways',
        change: map => updatePageSettings(map, { orientation: 'landscape' }),
      };
    case 'use-a3':
      return {
        label: 'Use A3 paper',
        change: map => updatePageSettings(map, { paper: 'a3' }),
      };
    case 'hide-details':
      return {
        label: 'Always leave them out',
        change: map =>
          updatePageSettings(map, {
            visibleDetails: map.page.visibleDetails.filter(
              detail => !dropped.has(detail)
            ),
          }),
      };
  }
}

/** The most serious warning in plain words, with the one step that helps most. */
export function readLayoutNotice({
  warnings,
}: Pick<LayoutResult, 'warnings'>): LayoutNotice | null {
  const warning =
    warnings.find(({ code }) => code === 'does-not-fit') ?? warnings[0];
  if (!warning) return null;
  const dropped = new Set(
    warnings.flatMap(entry =>
      entry.code === 'details-dropped' ? entry.details : []
    )
  );
  const [suggestion] = warning.suggestions;
  return {
    text: describe(warning),
    action: suggestion && createAction(suggestion, dropped),
  };
}
