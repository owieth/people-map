'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import type { MapDocument } from '@/model';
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

/** Resolves with nothing when the date could not be stored; the file is made anyway. */
async function markSaved(
  document: MapDocument,
  revision: number
): Promise<SaveInfo | undefined> {
  try {
    return await mapStorage.markSavedToFile(document.id, revision);
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return undefined;
  }
}

export interface EditorSnapshot {
  readonly document: MapDocument;
  /** Revision of the document in storage, or null when it could not be stored. */
  readonly revision: number | null;
}

export interface SaveToFileProps {
  /** Of the last save in this browser. */
  readonly saveInfo: SaveInfo;
  readonly hasUnsavedEdits: boolean;
  /** Stores the latest edits, then resolves with the map as it is on screen. */
  readonly saveEdits: () => Promise<EditorSnapshot>;
}

/**
 * When the map was last saved to a file, and a button to do it. Give it another
 * `key` for another map.
 */
export function SaveToFile({
  saveInfo,
  hasUnsavedEdits,
  saveEdits,
}: SaveToFileProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [exported, setExported] = useState<SaveInfo>();
  const [isPending, run] = usePending();

  const latest =
    exported && exported.revision >= saveInfo.revision ? exported : saveInfo;
  const info = {
    ...latest,
    isFileCurrent: latest.isFileCurrent && !hasUnsavedEdits,
  };
  const status = fileStatusText(info);

  function changeOpen(open: boolean) {
    if (isPending) return;
    setProblem(undefined);
    setIsOpen(open);
  }

  /** Resolves with what the user has to know, or nothing when all went well. */
  async function save(): Promise<string | undefined> {
    const { document, revision } = await saveEdits();
    const file = await createProjectFile(document);
    download(file);
    const marked =
      revision === null ? undefined : await markSaved(document, revision);
    if (marked) setExported(marked);
    if (file.lostPhotoCount > 0)
      return `The file was made, but this browser no longer has ${file.lostPhotoCount === 1 ? 'one of the photos' : `${file.lostPhotoCount} of the photos`}.`;
    if (revision === null)
      return 'The file was made with your latest changes. They are still not saved in this browser.';
    return marked
      ? undefined
      : 'The file was made, but this browser could not note its date.';
  }

  function saveFile() {
    setProblem(undefined);
    run(async () => {
      try {
        const next = await save();
        setProblem(next);
        if (next === undefined) setIsOpen(false);
      } catch (error) {
        if (!(error instanceof StorageError)) throw error;
        setProblem(`No file was made. ${storageErrorText(error.code)}`);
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
          <DialogClose
            render={<Button disabled={isPending} focusableWhenDisabled />}
          >
            Close
          </DialogClose>
          <Button
            variant="primary"
            disabled={isPending}
            focusableWhenDisabled
            onClick={saveFile}
          >
            {isPending ? 'Saving…' : 'Save file'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
