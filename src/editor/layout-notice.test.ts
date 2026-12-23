import { describe, expect, it } from 'vitest';
import { FIXTURES } from '@/sample/fixtures';
import { readLayoutNotice } from './layout-notice';

const map = {
  ...FIXTURES.onePerson,
  page: {
    paper: 'a4',
    orientation: 'portrait',
    visibleDetails: ['job', 'location', 'birthday'],
  },
} as const;

describe('readLayoutNotice', () => {
  it('says nothing about a map that fits', () => {
    expect(readLayoutNotice({ warnings: [] })).toBeNull();
  });

  it('names the details that were left out and can keep it that way', () => {
    const notice = readLayoutNotice({
      warnings: [
        {
          code: 'details-dropped',
          details: ['birthday', 'location'],
          suggestions: ['hide-details'],
        },
      ],
    });
    expect(notice?.text).toBe(
      'To fit the page, the map leaves out birthdays and places.'
    );
    expect(notice?.action?.change(map).page.visibleDetails).toEqual(['job']);
  });

  it('puts a map that does not fit first, with the best suggestion', () => {
    const notice = readLayoutNotice({
      warnings: [
        { code: 'details-dropped', details: ['job'], suggestions: ['use-a3'] },
        { code: 'does-not-fit', suggestions: ['use-landscape', 'use-a3'] },
      ],
    });
    expect(notice?.text).toBe('This map is too large for the page.');
    expect(notice?.action?.change(map).page).toMatchObject({
      paper: 'a4',
      orientation: 'landscape',
    });
  });

  it('switches to A3', () => {
    const notice = readLayoutNotice({
      warnings: [{ code: 'does-not-fit', suggestions: ['use-a3'] }],
    });
    expect(notice?.action?.change(map).page.paper).toBe('a3');
  });

  it('offers nothing when nothing helps', () => {
    const notice = readLayoutNotice({
      warnings: [{ code: 'does-not-fit', suggestions: [] }],
    });
    expect(notice?.action).toBeUndefined();
  });
});
