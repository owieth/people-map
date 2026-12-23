'use client';

import { Pencil } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { LIMITS, type MapId, ModelError } from '@/model';
import { mapStorage } from '@/storage';
import {
  Button,
  Dialog,
  DialogClose,
  ErrorText,
  TextField,
  usePending,
} from '@/ui';
import { storageProblem } from './storage-problem';

export function RenameMapDialog({
  mapId,
  title,
  describedBy,
  onRenamed,
}: {
  readonly mapId: MapId;
  readonly title: string;
  /** The id of the text that tells maps with the same title apart. */
  readonly describedBy: string;
  readonly onRenamed: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(title);
  const [isTitleMissing, setIsTitleMissing] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [isPending, run] = usePending();
  const titleRef = useRef<HTMLInputElement>(null);

  function changeOpen(next: boolean) {
    if (isPending) return;
    if (next) {
      setDraft(title);
      setIsTitleMissing(false);
      setFailure(undefined);
    }
    setOpen(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      try {
        const problem = await storageProblem(
          mapStorage.renameMap(mapId, draft.trim())
        );
        setFailure(problem);
        if (problem !== undefined) return;
        setOpen(false);
        onRenamed();
      } catch (error) {
        if (!(error instanceof ModelError)) throw error;
        setIsTitleMissing(true);
        titleRef.current?.focus();
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={changeOpen}
      title="Rename map"
      trigger={
        <Button
          variant="quiet"
          size="icon"
          aria-label={`Rename ${title}`}
          aria-describedby={describedBy}
        >
          <Pencil aria-hidden className="size-4" />
        </Button>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          ref={titleRef}
          label="Title"
          maxLength={LIMITS.shortText}
          value={draft}
          error={isTitleMissing ? 'Enter a title first.' : undefined}
          onValueChange={value => {
            setDraft(value);
            setIsTitleMissing(false);
          }}
        />
        <ErrorText>{failure}</ErrorText>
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
