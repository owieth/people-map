'use client';

import { type EditorSnapshot, SaveToFile } from '@/project-file';
import { useEditorState, useEditorStore } from './editor-context';

export function FileControl() {
  const store = useEditorStore();
  const saveInfo = useEditorState(state => state.saveInfo);
  const hasUnsavedEdits = useEditorState(
    ({ saveStatus }) => saveStatus.state !== 'saved'
  );

  async function saveEdits(): Promise<EditorSnapshot> {
    const { state } = await store.flush();
    const { document, saveInfo } = store.getState();
    return {
      document,
      revision: state === 'saved' ? saveInfo.revision : null,
    };
  }

  return (
    <SaveToFile
      saveInfo={saveInfo}
      hasUnsavedEdits={hasUnsavedEdits}
      saveEdits={saveEdits}
    />
  );
}
