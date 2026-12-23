'use client';

import { Pencil } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { LIMITS, type MapId, ModelError } from '@/model';
import { mapStorage } from '@/storage';
import { Button, Dialog, DialogClose, TextField } from '@/ui';
import { storageProblem } from './storage-problem';

async function rename(
  mapId: MapId,
  title: string
): Promise<string | undefined> {
  try {
    return await storageProblem(mapStorage.renameMap(mapId, title.trim()));
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    return 'Enter a title first.';
  }
}

export function RenameMapDialog({
  mapId,
  title,
  onRenamed,
}: {
  readonly mapId: MapId;
  readonly title: string;
  readonly onRenamed: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(title);
  const [problem, setProblem] = useState<string>();

  function changeOpen(next: boolean) {
    if (next) {
      setDraft(title);
      setProblem(undefined);
    }
    setOpen(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const failure = await rename(mapId, draft);
    setProblem(failure);
    if (failure !== undefined) return;
    setOpen(false);
    onRenamed();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={changeOpen}
      title="Rename map"
      trigger={
        <Button variant="quiet" size="icon" aria-label={`Rename ${title}`}>
          <Pencil aria-hidden className="size-4" />
        </Button>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="Title"
          maxLength={LIMITS.shortText}
          value={draft}
          error={problem}
          onValueChange={value => {
            setDraft(value);
            setProblem(undefined);
          }}
        />
        <div className="flex justify-end gap-3">
          <DialogClose render={<Button />}>Cancel</DialogClose>
          <Button type="submit" variant="primary">
            Rename
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
