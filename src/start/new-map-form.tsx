'use client';

import { type FormEvent, useRef, useState } from 'react';
import { type MapDocument, type MapId, ModelError } from '@/model';
import { ImportButton } from '@/project-file';
import { mapStorage, requestPersistentStorage } from '@/storage';
import { Button, ErrorText, TextField, usePending } from '@/ui';
import { MAX_NAME_LENGTH, newMapFor } from './create-map';
import { OpenSampleButton } from './open-sample-button';
import { storageProblem } from './storage-problem';

function tryNewMap(name: string): MapDocument | undefined {
  try {
    return newMapFor(name);
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    return undefined;
  }
}

export function NewMapForm({
  autoFocus,
  onCreated,
}: {
  readonly autoFocus: boolean;
  readonly onCreated: (mapId: MapId) => void;
}) {
  const [name, setName] = useState('');
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [, run] = usePending();
  const nameRef = useRef<HTMLInputElement>(null);

  function create(event: FormEvent) {
    event.preventDefault();
    const document = tryNewMap(name);
    if (!document) {
      setIsNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    run(async isMounted => {
      const problem = await storageProblem(mapStorage.createMap(document));
      setFailure(problem);
      if (problem !== undefined) return;
      void requestPersistentStorage();
      if (isMounted()) onCreated(document.id);
    });
  }

  return (
    <form onSubmit={create} className="flex flex-wrap items-start gap-3">
      <TextField
        ref={nameRef}
        label="Who is in the middle?"
        labelClassName="mb-3 font-serif text-3xl text-balance sm:text-4xl"
        className="basis-full"
        placeholder="Type a name, perhaps your own"
        autoFocus={autoFocus}
        maxLength={MAX_NAME_LENGTH}
        value={name}
        error={isNameMissing ? 'Enter a name first.' : undefined}
        onValueChange={value => {
          setName(value);
          setIsNameMissing(false);
        }}
      />
      <Button type="submit" variant="primary">
        Create map
      </Button>
      <OpenSampleButton onCreated={onCreated} />
      <ImportButton onImported={onCreated} />
      <div className="basis-full empty:hidden">
        <ErrorText>{failure}</ErrorText>
      </div>
    </form>
  );
}
