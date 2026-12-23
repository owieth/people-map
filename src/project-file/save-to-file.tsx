'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import type { MapId } from '@/model';
import {
  mapStorage,
  type SaveInfo,
  StorageError,
  storageErrorText,
} from '@/storage';
import { Button, Dialog, DialogClose, ErrorText, usePending } from '@/ui';
import { fileStatusText } from './file-status';
import { createProjectFile, type ProjectFileDownload } from './transfer';

function download({ name, content }: ProjectFileDownload): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari starts reading the file after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface SaveToFileProps {
  readonly mapId: MapId;
  /** Of the last save in this browser. */
  readonly saveInfo: SaveInfo;
  /** Stores the latest edits. Resolves with false when that fails. */
  readonly saveEdits: () => Promise<boolean>;
}

/** When the map was last saved to a file, and a button to do it. */
export function SaveToFile({ mapId, saveInfo, saveEdits }: SaveToFileProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [exported, setExported] = useState<SaveInfo>();
  const [isPending, run] = usePending();

  const info =
    exported && exported.revision >= saveInfo.revision ? exported : saveInfo;
  const status = fileStatusText(info);

  function changeOpen(open: boolean) {
    setProblem(undefined);
    setIsOpen(open);
  }

  function save() {
    run(async () => {
      if (!(await saveEdits())) {
        setProblem(
          'Your latest changes could not be saved, so no file was made.'
        );
        return;
      }
      try {
        const file = await createProjectFile(mapId);
        download(file);
        setExported(await mapStorage.markSavedToFile(mapId, file.revision));
        changeOpen(false);
      } catch (error) {
        if (!(error instanceof StorageError)) throw error;
        setProblem(storageErrorText(error.code));
      }
    });
  }

  return (
    <div className="flex items-center gap-1">
      <p className="text-sm whitespace-nowrap text-ink-muted tabular-nums max-lg:sr-only">
        {status}
      </p>
      <Dialog
        open={isOpen}
        onOpenChange={changeOpen}
        trigger={
          <Button variant="quiet" className="px-3 font-normal">
            <span className="relative">
              <Download aria-hidden className="size-5" />
              {!info.isFileCurrent && (
                <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent lg:hidden" />
              )}
            </span>
            <span className="max-sm:sr-only">Save to file</span>
          </Button>
        }
        title="Save this map to a file"
      >
        <div className="flex flex-col gap-3 text-pretty text-ink-muted">
          <p className="text-ink tabular-nums">{status}.</p>
          <p>
            Browsers can delete the maps they store. A file is your backup, and
            you can import it again here or on another computer.
          </p>
          <p>
            The file contains the details and photos of other people. Share it
            only with someone you trust.
          </p>
        </div>
        <ErrorText>{problem}</ErrorText>
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <DialogClose render={<Button />}>Cancel</DialogClose>
          <Button
            variant="primary"
            disabled={isPending}
            focusableWhenDisabled
            onClick={save}
          >
            Save file
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
