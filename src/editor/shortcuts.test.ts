import { describe, expect, it } from 'vitest';
import { readShortcut } from './shortcuts';

function press(keys: string) {
  const parts = keys.split('+');
  const has = (name: string) => parts.includes(name);
  return readShortcut({
    key: parts.at(-1) ?? '',
    metaKey: has('Meta'),
    ctrlKey: has('Control'),
    shiftKey: has('Shift'),
    altKey: has('Alt'),
  });
}

describe('readShortcut', () => {
  it.each([
    ['Meta+z', 'undo'],
    ['Control+z', 'undo'],
    ['Meta+Shift+Z', 'redo'],
    ['Control+Shift+Z', 'redo'],
    ['Control+y', 'redo'],
    ['Meta+y', null],
    ['z', null],
    ['Control+Alt+z', null],
    ['Control+a', null],
  ])('reads %s as %s', (keys, shortcut) => {
    expect(press(keys)).toBe(shortcut);
  });
});
