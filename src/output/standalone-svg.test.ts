import { expect, it } from 'vitest';
import { removeInvalidCharacters } from './standalone-svg';

it('removes only the characters XML does not allow', () => {
  expect(removeInvalidCharacters('Zoë\u0000 \u000b山川\u001f 🌿\uffff\n')).toBe(
    'Zoë 山川 🌿\n'
  );
  expect(removeInvalidCharacters('half \ud83c emoji')).toBe('half  emoji');
});
