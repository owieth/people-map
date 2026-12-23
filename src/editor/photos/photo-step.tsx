'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  addPerson,
  LIMITS,
  type ModelError,
  type PersonId,
  updatePerson,
} from '@/model';
import {
  type Crop,
  makePhoto,
  PhotoCropper,
  PhotoError,
  photoErrorText,
  readPhoto,
  startCrop,
} from '@/photos';
import { StorageError, storageErrorText } from '@/storage';
import { Button, ErrorText, TextField, usePending } from '@/ui';
import { useEditorStore } from '../editor-context';

interface PhotoStepProps {
  readonly file: File;
  /** Null to create a new person for the photo. */
  readonly personId: PersonId | null;
  /** Files that were dropped with this one and are not used. */
  readonly ignoredCount: number;
  readonly hasNext: boolean;
  readonly onSavingChange: (isSaving: boolean) => void;
  readonly onAdded: (personId: PersonId) => void;
  readonly onNext: () => void;
  readonly onCancel: () => void;
}

interface CroppedImage {
  readonly image: HTMLImageElement;
  readonly crop: Crop;
}

function editProblem(error: ModelError): string {
  switch (error.code) {
    case 'limit-reached':
      return `A map holds up to ${LIMITS.people} people.`;
    case 'not-found':
      return 'This person is no longer on the map.';
    default:
      return 'This name cannot be used.';
  }
}

export function PhotoStep({
  file,
  personId,
  ignoredCount,
  hasNext,
  onSavingChange,
  onAdded,
  onNext,
  onCancel,
}: PhotoStepProps) {
  const store = useEditorStore();
  const [cropped, setCropped] = useState<CroppedImage>();
  const [readProblem, setReadProblem] = useState<string>();
  const [saveProblem, setSaveProblem] = useState<string>();
  const [name, setName] = useState('');
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [isPending, run] = usePending();
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isCurrent = true;
    let release: (() => void) | undefined;
    readPhoto(file).then(
      photo => {
        if (!isCurrent) return photo.release();
        release = photo.release;
        const { naturalWidth: width, naturalHeight: height } = photo.image;
        setCropped({
          image: photo.image,
          crop: startCrop({ width, height }),
        });
      },
      (error: unknown) => {
        if (!isCurrent) return;
        const code = error instanceof PhotoError ? error.code : 'damaged';
        setReadProblem(photoErrorText(code));
      }
    );
    return () => {
      isCurrent = false;
      release?.();
    };
  }, [file]);

  async function save(
    { image, crop }: CroppedImage,
    isMounted: () => boolean
  ): Promise<void> {
    const newId = crypto.randomUUID();
    const problem = await store.addPhoto(
      makePhoto(image, crop),
      (map, photoId) =>
        personId
          ? updatePerson(map, personId, { photoId })
          : addPerson(map, { id: newId, name: name.trim(), photoId })
    );
    if (!isMounted()) return;
    if (problem) return setSaveProblem(editProblem(problem));
    if (!personId) onAdded(newId);
    onNext();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!cropped) return;
    if (!personId && name.trim() === '') {
      setIsNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    setSaveProblem(undefined);
    run(async isMounted => {
      onSavingChange(true);
      try {
        await save(cropped, isMounted);
      } catch (error) {
        setSaveProblem(
          error instanceof StorageError
            ? `The photo was not saved. ${storageErrorText(error.code)}`
            : 'The photo was not saved. Try again.'
        );
      } finally {
        onSavingChange(false);
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 short:grid short:grid-cols-[auto_minmax(0,1fr)] short:content-start short:gap-x-0 short:gap-y-2 short:*:col-start-2"
    >
      {readProblem !== undefined && (
        <div className="flex flex-col gap-1.5">
          <p className="truncate font-semibold">{file.name}</p>
          <ErrorText>{readProblem}</ErrorText>
        </div>
      )}
      {!cropped && readProblem === undefined && (
        <div
          role="status"
          className="flex aspect-square w-64 max-w-full items-center justify-center self-center rounded-md bg-line/40 text-sm text-ink-muted short:col-start-1! short:row-[1/span_4] short:mr-6 short:w-[min(16rem,calc(100dvh-8rem),30vw)]"
        >
          Opening the photo…
        </div>
      )}
      {cropped && (
        <PhotoCropper
          image={cropped.image}
          crop={cropped.crop}
          onCropChange={crop => setCropped({ ...cropped, crop })}
        />
      )}
      {!personId && readProblem === undefined && (
        <TextField
          ref={nameRef}
          label="Name"
          autoFocus
          maxLength={LIMITS.shortText}
          value={name}
          error={isNameMissing ? 'Enter a name first.' : undefined}
          onValueChange={value => {
            setName(value);
            setIsNameMissing(false);
          }}
        />
      )}
      {ignoredCount > 0 && (
        <p className="text-sm text-pretty text-ink-muted">
          A person has one photo, so only the first file is used.
        </p>
      )}
      <ErrorText>{saveProblem}</ErrorText>
      {readProblem === undefined ? (
        <div className="flex flex-wrap justify-end gap-3 short:gap-1">
          <Button variant="quiet" disabled={isPending} onClick={onCancel}>
            Cancel
          </Button>
          {hasNext && (
            <Button disabled={isPending} onClick={onNext}>
              Skip
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            autoFocus={personId !== null}
            disabled={!cropped || isPending}
            focusableWhenDisabled
          >
            {personId ? 'Use photo' : 'Add person'}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          {hasNext && (
            <Button variant="quiet" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button
            key="next"
            autoFocus
            // Enter held down since the last photo would skip the message.
            onKeyDown={event => {
              if (event.repeat) event.preventDefault();
            }}
            onClick={onNext}
          >
            {hasNext ? 'Skip' : 'Close'}
          </Button>
        </div>
      )}
    </form>
  );
}
