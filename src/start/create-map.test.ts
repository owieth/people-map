import { describe, expect, it } from 'vitest';
import { parseMapDocument } from '@/model';
import { MAX_NAME_LENGTH, newMapFor } from './create-map';

describe('newMapFor', () => {
  it('puts the person in the middle and names the map after them', () => {
    const map = newMapFor(' Robin ');
    expect(map.title).toBe('Robin’s map');
    expect(map.people).toEqual([
      { id: map.centerPersonId, name: 'Robin', order: 0 },
    ]);
    expect(parseMapDocument(map).ok).toBe(true);
  });

  it('accepts the longest name the form allows', () => {
    const name = 'x'.repeat(MAX_NAME_LENGTH);
    expect(newMapFor(name).people[0]?.name).toBe(name);
  });

  it.each(['', '  ', '\u200b'])('rejects a name nobody can see: %j', name => {
    expect(() => newMapFor(name)).toThrow();
  });
});
