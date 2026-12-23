import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LayoutResult } from '@/layout';
import { EXAMPLE_LAYOUT } from '@/layout/example-layout';
import { MapSvg } from './map-svg';
import { MAP_THEMES } from './theme';

const PHOTO_URL = 'data:image/png;base64,AAAA';

const withPhoto: LayoutResult = {
  ...EXAMPLE_LAYOUT,
  cards: EXAMPLE_LAYOUT.cards.map(card =>
    card.isCenter
      ? { ...card, portrait: { ...card.portrait, photoId: 'photo' } }
      : card
  ),
};

const render = (props: Partial<Parameters<typeof MapSvg>[0]> = {}) =>
  renderToStaticMarkup(
    <MapSvg layout={withPhoto} title="Example" theme="print" {...props} />
  );

const valuesOf = (markup: string, attribute: string) =>
  new Set(
    [...markup.matchAll(new RegExp(` ${attribute}="([^"]*)"`, 'g'))].map(
      match => match[1]
    )
  );

describe('a drawing for print or export', () => {
  it.each(['screen', 'print'] as const)(
    'stands on its own in the %s theme',
    theme => {
      const markup = render({ theme });
      expect(markup).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
      expect(markup).not.toMatch(
        /foreignObject| class=| style=|var\(|currentColor|tabindex/i
      );
    }
  );

  it('is pure white with no filled backgrounds', () => {
    const shapes = render().match(/<(rect|circle)[^>]*>/g) ?? [];
    const [paper, ...others] = shapes.filter(shape => shape.includes('fill='));
    expect(paper).toContain('fill="#ffffff"');
    expect(others.length).toBeGreaterThan(0);
    for (const shape of others) expect(shape).toContain('fill="none"');
  });

  it('has thin lines', () => {
    for (const width of valuesOf(render(), 'stroke-width'))
      expect(Number(width)).toBeLessThanOrEqual(1);
  });

  it('shows the page, or the area asked for', () => {
    const { width, height } = EXAMPLE_LAYOUT.page;
    expect(render()).toContain(`viewBox="0 0 ${width} ${height}"`);
    const area = { x: -5, y: 0, width: 10, height: 20 };
    expect(render({ area })).toContain('viewBox="-5 0 10 20"');
  });
});

describe('a card', () => {
  it('shows the photo, or the initials while there is none', () => {
    expect(render()).not.toContain('<image');
    expect(render()).toContain('>RH</text>');
    const markup = render({ photos: new Map([['photo', PHOTO_URL]]) });
    expect(markup).toContain(`<image href="${PHOTO_URL}"`);
    expect(valuesOf(markup, 'clip-path').size).toBe(1);
  });

  it('has a full accessible name', () => {
    const names = valuesOf(render(), 'aria-label');
    expect(names).toContain('Martin Hale, Father, deceased, Teacher');
    expect(names).toContain('Joan Pike, Teacher, Friends');
  });

  it('marks only people who have died', () => {
    const markup = render();
    const bands = markup.split(
      `fill="${MAP_THEMES.print.mourningBand}" stroke`
    );
    expect(bands).toHaveLength(2);
  });
});

it('uses the colours of the app on screen', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');
  const token = (name: string) =>
    css.match(new RegExp(`--color-${name}: (#\\w+);`))?.[1];
  const { screen } = MAP_THEMES;
  expect(screen.portraitFill).toBe(token('paper'));
  expect(screen.cardFill).toBe(token('card'));
  expect(screen.cardEdge).toBe(token('line'));
  expect(screen.text.name).toBe(token('ink'));
  expect(screen.text.job).toBe(token('ink-muted'));
  expect(screen.text.relationship).toBe(token('accent'));
});
