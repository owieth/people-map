import type { TextRole } from '@/layout';

export type MapThemeName = 'screen' | 'print';

/**
 * Fixed values instead of CSS variables, because an exported SVG has no page
 * around it to resolve them. The screen colours match `globals.css`.
 */
export interface MapTheme {
  /** `none` lets the app's own background show through. */
  readonly background: string;
  readonly pageEdge: string;
  readonly cardFill: string;
  readonly cardEdge: string;
  /** For cards in a cluster, which already has an outline of its own. */
  readonly clusterCardEdge: string;
  readonly centerEdge: string;
  readonly clusterEdge: string;
  readonly connector: string;
  readonly portraitFill: string;
  readonly portraitEdge: string;
  readonly mourningBand: string;
  /** Separates the band from the photo below it. */
  readonly mourningBandEdge: string;
  readonly text: Readonly<Record<TextRole, string>>;
}

function textColors(
  ink: string,
  muted: string,
  accent: string
): MapTheme['text'] {
  return {
    name: ink,
    relationship: accent,
    nickname: muted,
    job: muted,
    workplace: muted,
    location: muted,
    birthday: muted,
    groups: muted,
    'cluster-title': accent,
    initials: muted,
  };
}

export const SCREEN_INK = '#2b2723';
export const SCREEN_ACCENT = '#47665a';

export const MAP_THEMES: Readonly<Record<MapThemeName, MapTheme>> = {
  screen: {
    background: 'none',
    pageEdge: '#d9d0bf',
    cardFill: '#fffdf8',
    cardEdge: '#d9d0bf',
    clusterCardEdge: '#d9d0bf',
    centerEdge: SCREEN_ACCENT,
    clusterEdge: '#d9d0bf',
    connector: '#9a8f7e',
    portraitFill: '#f7f3ea',
    portraitEdge: '#b9ae9b',
    mourningBand: SCREEN_INK,
    mourningBandEdge: '#fffdf8',
    text: textColors(SCREEN_INK, '#665e54', SCREEN_ACCENT),
  },
  print: {
    background: '#ffffff',
    pageEdge: 'none',
    cardFill: 'none',
    cardEdge: '#cfcac2',
    clusterCardEdge: 'none',
    centerEdge: '#3d594e',
    clusterEdge: '#cfcac2',
    connector: '#8a8378',
    portraitFill: 'none',
    portraitEdge: '#a39c90',
    mourningBand: '#1f1c19',
    mourningBandEdge: '#ffffff',
    text: textColors('#1f1c19', '#524b43', '#3d594e'),
  },
};
