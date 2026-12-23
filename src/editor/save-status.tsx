'use client';

import { type StorageErrorCode, storageErrorText } from '@/storage';
import { Button, ConfirmDialog, usePending } from '@/ui';
import { useEditorState, useEditorStore } from './editor-context';
import { focusMap } from './focus-when-shown';

const LABELS = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved' };

export function SaveState() {
  const state = useEditorState(({ saveStatus }) => saveStatus.state);
  return (
    <p
      data-testid="save-state"
      className="text-sm whitespace-nowrap text-ink-muted max-sm:sr-only"
    >
      {LABELS[state]}
    </p>
  );
}

const CONSEQUENCES: Readonly<Record<StorageErrorCode, string>> = {
  full: 'Your latest changes are not saved. Keep this tab open until they are.',
  unavailable:
    'Your latest changes are not saved. Keep this tab open until they are.',
  corrupt: 'Your latest changes cannot be saved.',
  'newer-version': 'Your latest changes cannot be saved.',
  stale: 'To protect those changes, your latest changes here are not saved.',
  'not-found': 'Your latest changes cannot be saved.',
};

/** Stays above the map until the edits are saved. */
export function SaveProblem({
  onReload,
}: {
  /** Opens the stored map again, without the edits made here. */
  readonly onReload: () => void;
}) {
  const store = useEditorStore();
  const status = useEditorState(({ saveStatus }) => saveStatus);
  const [isRetrying, run] = usePending();

  function retry() {
    run(async () => {
      const { state } = await store.flush();
      if (state === 'saved') focusMap();
    });
  }

  if (status.state !== 'failed') return null;
  const { code } = status.error;
  const canRetry = code === 'full' || code === 'unavailable';
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line bg-card px-4 py-3"
    >
      <p className="min-w-0 flex-1 basis-80 text-pretty text-danger">
        {storageErrorText(code)} {CONSEQUENCES[code]}
      </p>
      {canRetry && (
        <Button
          size="small"
          disabled={isRetrying}
          focusableWhenDisabled
          onClick={retry}
        >
          {isRetrying ? 'Trying…' : 'Try again'}
        </Button>
      )}
      {code === 'stale' && (
        <ConfirmDialog
          trigger={<Button size="small">Load the saved version</Button>}
          title="Load the saved version?"
          description="The map opens as it was saved in the other tab. The changes in this tab that are not saved are lost."
          confirmLabel="Load it"
          onConfirm={async () => {
            await store.close();
            return undefined;
          }}
          onConfirmed={onReload}
        />
      )}
    </div>
  );
}
