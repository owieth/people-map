import type { MapDocument } from '@/model';

/** Unchanged parts are shared between the documents, so long histories stay small. */
export interface History {
  readonly past: readonly MapDocument[];
  readonly present: MapDocument;
  readonly future: readonly MapDocument[];
  /** The field being typed in: its next change joins the current step. */
  readonly openField: string | null;
}

export function createHistory(present: MapDocument): History {
  return { past: [], present, future: [], openField: null };
}

const isSame = (a: MapDocument, b: MapDocument) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** An edit that changes nothing adds no step and keeps what can be redone. */
export function recordEdit(
  history: History,
  document: MapDocument,
  field: string | null = null
): History {
  if (isSame(history.present, document)) return history;
  const joinsStep = field !== null && field === history.openField;
  const start = history.past.at(-1);
  // Typing that ends where it began leaves no step behind.
  if (joinsStep && start && isSame(start, document)) {
    return revertField(history, field);
  }
  return {
    past: joinsStep ? history.past : [...history.past, history.present],
    present: document,
    future: [],
    openField: field,
  };
}

export function closeField(history: History): History {
  return history.openField === null ? history : { ...history, openField: null };
}

/** Goes back to before the typing in this field, without a redo. */
export function revertField(history: History, field: string): History {
  const start = history.past.at(-1);
  if (history.openField !== field || !start) return history;
  return {
    past: history.past.slice(0, -1),
    present: start,
    future: [],
    openField: null,
  };
}

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    openField: null,
  };
}

export function redo(history: History): History {
  const [next, ...future] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future,
    openField: null,
  };
}
