import { describe, expect, it } from 'vitest';
import { renameMap } from '@/model';
import { buildMap } from '@/model/testing';
import {
  closeField,
  createHistory,
  recordEdit,
  redo,
  revertField,
  undo,
} from './history';

const document = buildMap();
const titled = (title: string) => renameMap(document, title);
const typed = (...titles: string[]) =>
  titles.reduce(
    (history, title) => recordEdit(history, titled(title), 'title'),
    createHistory(document)
  );

describe('history', () => {
  it('undoes and redoes in order', () => {
    let history = createHistory(document);
    history = recordEdit(history, titled('A'));
    history = recordEdit(history, titled('B'));
    history = undo(history);
    expect(history.present.title).toBe('A');
    history = undo(history);
    expect(history.present).toBe(document);
    history = redo(redo(history));
    expect(history.present.title).toBe('B');
  });

  it('forgets what was undone after a new edit', () => {
    let history = undo(recordEdit(createHistory(document), titled('A')));
    history = recordEdit(history, titled('B'));
    expect(redo(history)).toBe(history);
    expect(undo(history).present).toBe(document);
  });

  it('does nothing at either end', () => {
    const history = createHistory(document);
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it('makes typing in one field one step', () => {
    const history = typed('N', 'Ne', 'New');
    expect(history.present.title).toBe('New');
    expect(undo(history).present).toBe(document);
    expect(redo(undo(history)).present.title).toBe('New');
  });

  it('starts a new step for another field, after leaving the field and after an undo', () => {
    const otherField = recordEdit(typed('A'), titled('B'), 'other');
    expect(undo(otherField).present.title).toBe('A');

    const left = recordEdit(closeField(typed('A')), titled('B'), 'title');
    expect(undo(left).present.title).toBe('A');

    let undone = recordEdit(createHistory(document), titled('A'));
    undone = undo(recordEdit(undone, titled('B'), 'title'));
    undone = recordEdit(undone, titled('C'), 'title');
    expect(undo(undone).present.title).toBe('A');
  });

  it('leaves no step when typing ends where it began', () => {
    const history = typed('N', 'Ne', document.title);
    expect(history).toMatchObject({ past: [], openField: null });
    expect(history.present).toBe(document);
  });

  it('can take back the typing in the open field only', () => {
    const history = recordEdit(typed('A'), titled('B'), 'other');
    expect(revertField(history, 'title')).toBe(history);
    expect(revertField(history, 'other')).toMatchObject({
      present: { title: 'A' },
      future: [],
    });
    const left = closeField(history);
    expect(revertField(left, 'other')).toBe(left);
  });

  it('ignores an edit that changes nothing', () => {
    const history = undo(recordEdit(createHistory(document), titled('A')));
    expect(recordEdit(history, titled(document.title))).toBe(history);
    expect(redo(history).present.title).toBe('A');
  });
});
