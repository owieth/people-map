import { describe, expect, it } from 'vitest';
import { readLayoutNotice } from './layout-notice';

describe('readLayoutNotice', () => {
  it('says nothing about a map that fits', () => {
    expect(readLayoutNotice({ warnings: [] })).toBeNull();
  });

  it('names the details that were left out', () => {
    const notice = readLayoutNotice({
      warnings: [
        {
          code: 'details-dropped',
          details: ['birthday', 'location'],
          suggestions: ['use-a3', 'hide-details'],
        },
      ],
    });
    expect(notice).toEqual({
      text: 'To fit the page, the map leaves out birthdays and places.',
      actions: [{ label: 'Use A3 paper', page: { paper: 'a3' } }],
    });
  });

  it('leaves the choice of details to the user', () => {
    const notice = readLayoutNotice({
      warnings: [
        {
          code: 'details-dropped',
          details: ['job'],
          suggestions: ['hide-details'],
        },
      ],
    });
    expect(notice?.actions).toEqual([]);
  });

  it('puts a map that does not fit first, with everything that helps', () => {
    const notice = readLayoutNotice({
      warnings: [
        { code: 'details-dropped', details: ['job'], suggestions: ['use-a3'] },
        { code: 'does-not-fit', suggestions: ['use-landscape', 'use-a3'] },
      ],
    });
    expect(notice?.text).toBe(
      'This map is too large for the page. Printed names would be smaller than 7 pt and hard to read.'
    );
    expect(notice?.actions.map(({ page }) => page)).toEqual([
      { orientation: 'landscape' },
      { paper: 'a3' },
    ]);
  });

  it('says that names were cut before it lists details', () => {
    const notice = readLayoutNotice({
      warnings: [
        { code: 'names-cut', suggestions: ['use-a3'] },
        { code: 'details-dropped', details: ['job'], suggestions: [] },
      ],
    });
    expect(notice?.text).toBe(
      'To fit the page, the map shortens long names and leaves out jobs.'
    );
    expect(notice?.actions.map(({ page }) => page)).toEqual([{ paper: 'a3' }]);
  });

  it('offers nothing when nothing helps', () => {
    const notice = readLayoutNotice({
      warnings: [{ code: 'does-not-fit', suggestions: [] }],
    });
    expect(notice?.actions).toEqual([]);
  });
});
