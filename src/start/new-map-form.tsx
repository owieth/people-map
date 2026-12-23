'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { type MapDocument, type MapId, ModelError } from '@/model';
import { mapStorage, requestPersistentStorage } from '@/storage';
import { Button, TextField } from '@/ui';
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
  const [problem, setProblem] = useState<string>();
  const [isPending, startCreating] = useTransition();

  function create(event: FormEvent) {
    event.preventDefault();
    if (isPending) return;
    const document = tryNewMap(name);
    if (!document) {
      setProblem('Enter a name first.');
      return;
    }
    startCreating(async () => {
      const failure = await storageProblem(mapStorage.createMap(document));
      setProblem(failure);
      if (failure !== undefined) return;
      void requestPersistentStorage();
      onCreated(document.id);
    });
  }

  return (
    <form onSubmit={create} className="flex flex-wrap items-start gap-3">
      <TextField
        label="Who is in the middle?"
        labelClassName="mb-3 font-serif text-3xl text-balance sm:text-4xl"
        className="basis-full"
        placeholder="Type a name, perhaps your own"
        autoFocus={autoFocus}
        maxLength={MAX_NAME_LENGTH}
        value={name}
        error={problem}
        onValueChange={value => {
          setName(value);
          setProblem(undefined);
        }}
      />
      <Button type="submit" variant="primary">
        Create map
      </Button>
      <OpenSampleButton onCreated={onCreated} />
    </form>
  );
}
