'use client';

import { createContext, use, useSyncExternalStore } from 'react';
import type { EditorState, EditorStore } from './editor-store';

export const EditorContext = createContext<EditorStore | null>(null);

/** The actions. The store stays the same while a map is open. */
export function useEditorStore(): EditorStore {
  const store = use(EditorContext);
  if (!store) throw new Error('This component belongs inside the editor.');
  return store;
}

/**
 * Renders again when the selected value changes, so select a value that is
 * already in the state: `useEditorState(state => state.document)`.
 */
export function useEditorState<T>(select: (state: EditorState) => T): T {
  const { subscribe, getState } = useEditorStore();
  return useSyncExternalStore(subscribe, () => select(getState()));
}
