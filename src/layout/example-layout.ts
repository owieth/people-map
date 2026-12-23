import { createPage } from './page-size';
import type { CardLayout, LayoutResult, TextLine } from './types';

function line(
  role: TextLine['role'],
  text: string,
  x: number,
  baseline: number,
  size: number
): TextLine {
  const isName = role === 'name' || role === 'cluster-title';
  return {
    role,
    text,
    x,
    baseline,
    anchor: 'middle',
    style: {
      family: isName ? 'serif' : 'sans',
      weight: isName ? 600 : 400,
      size,
    },
  };
}

function card(
  personId: string,
  [firstName, lastName]: [string, string],
  relationship: string | null,
  [x, y]: [number, number],
  options: Partial<Pick<CardLayout, 'isCenter' | 'isDeceased'>> = {}
): CardLayout {
  const isCenter = options.isCenter ?? false;
  const width = isCenter ? 130 : 105;
  const height = isCenter ? 112 : 90;
  const radius = isCenter ? 28 : 20;
  const nameSize = isCenter ? 14 : 11;
  const cx = x + width / 2;
  const cy = y + 6 + radius;
  const nameBaseline = cy + radius + nameSize + 3;
  return {
    personId,
    name: `${firstName} ${lastName}`,
    ...(relationship ? { relationship } : {}),
    rect: { x, y, width, height },
    isCenter,
    isDeceased: options.isDeceased ?? false,
    portrait: {
      cx,
      cy,
      radius,
      initials: {
        ...line(
          'initials',
          firstName.slice(0, 1) + lastName.slice(0, 1),
          cx,
          cy + 4,
          12
        ),
        style: { family: 'sans', weight: 600, size: 12 },
      },
    },
    lines: [
      line('name', `${firstName} ${lastName}`, cx, nameBaseline, nameSize),
      ...(relationship
        ? [line('relationship', relationship, cx, nameBaseline + 11, 8.5)]
        : []),
      line('job', 'Teacher', cx, nameBaseline + 21, 8.5),
    ],
  };
}

/**
 * A small hand-made result that keeps every promise of the contract, for
 * building the renderer before the real layout exists. For tests only.
 */
export const EXAMPLE_LAYOUT: LayoutResult = {
  page: createPage('a4', 'landscape'),
  bounds: { x: 200, y: 80, width: 560, height: 262 },
  smallestNameSize: 11,
  cards: [
    card('father', ['Martin', 'Hale'], 'Father', [200, 80], {
      isDeceased: true,
    }),
    card('mother', ['Ruth', 'Hale'], 'Mother', [345, 80]),
    card('center', ['Robin', 'Hale'], null, [260, 230], { isCenter: true }),
    card('partner', ['Sam', 'Ortiz'], 'Former partner', [430, 241]),
    card('friend', ['Joan', 'Pike'], null, [645, 110]),
  ],
  connectors: [
    {
      id: 'partner:father-mother',
      kind: 'partner',
      linkIds: ['father-mother'],
      stroke: 'solid',
      segments: [{ from: { x: 305, y: 125 }, to: { x: 345, y: 125 } }],
    },
    {
      id: 'parent:center',
      kind: 'parent',
      linkIds: ['father-center', 'mother-center'],
      stroke: 'solid',
      segments: [{ from: { x: 325, y: 125 }, to: { x: 325, y: 230 } }],
    },
    {
      id: 'partner:center-partner',
      kind: 'partner',
      linkIds: ['center-partner'],
      stroke: 'dashed',
      segments: [{ from: { x: 390, y: 286 }, to: { x: 430, y: 286 } }],
    },
  ],
  clusters: [
    {
      id: 'group:friends',
      kind: 'group',
      groupId: 'friends',
      name: 'Friends',
      rect: { x: 635, y: 80, width: 125, height: 130 },
      title: line('cluster-title', 'Friends', 697.5, 98, 12),
      personIds: ['friend'],
    },
  ],
  warnings: [],
};
