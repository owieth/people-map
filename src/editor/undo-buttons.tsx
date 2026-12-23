'use client';

import { Redo2, Undo2 } from 'lucide-react';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from './editor-context';

export function UndoButtons() {
  const { undo, redo } = useEditorStore();
  const canUndo = useEditorState(state => state.canUndo);
  const canRedo = useEditorState(state => state.canRedo);
  return (
    <div className="flex">
      <Button
        variant="quiet"
        size="icon"
        aria-label="Undo"
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={!canUndo}
        focusableWhenDisabled
        onClick={undo}
      >
        <Undo2 aria-hidden className="size-5" />
      </Button>
      <Button
        variant="quiet"
        size="icon"
        aria-label="Redo"
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
        disabled={!canRedo}
        focusableWhenDisabled
        onClick={redo}
      >
        <Redo2 aria-hidden className="size-5" />
      </Button>
    </div>
  );
}
