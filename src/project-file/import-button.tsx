'use client';

import { type ChangeEvent, useRef, useState } from 'react';
import type { MapId } from '@/model';
import {
  requestPersistentStorage,
  StorageError,
  storageErrorText,
} from '@/storage';
import { Button, ErrorText, usePending } from '@/ui';
import { ProjectFileError, projectFileErrorText } from './errors';
import { importProjectFile } from './transfer';

function problemText(error: unknown): string {
  if (error instanceof ProjectFileError)
    return projectFileErrorText(error.code);
  if (error instanceof StorageError)
    return `The map was not imported. ${storageErrorText(error.code)}`;
  throw error;
}

/** Lets the user choose a project file and stores it as a new map. */
export function ImportButton({
  onImported,
}: {
  readonly onImported: (mapId: MapId) => void;
}) {
  const [problem, setProblem] = useState<string>();
  const [isPending, run] = usePending();
  const inputRef = useRef<HTMLInputElement>(null);

  function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setProblem(undefined);
    run(async isMounted => {
      try {
        const mapId = await importProjectFile(file);
        void requestPersistentStorage();
        if (isMounted()) onImported(mapId);
      } catch (error) {
        setProblem(problemText(error));
      } finally {
        // Choosing the same file again would otherwise do nothing.
        input.value = '';
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variant="quiet"
        disabled={isPending}
        focusableWhenDisabled
        onClick={() => inputRef.current?.click()}
      >
        {isPending ? 'Importing…' : 'Import a file'}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Project file"
        hidden
        onChange={importFile}
      />
      <ErrorText>{problem}</ErrorText>
    </div>
  );
}
