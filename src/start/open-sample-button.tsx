'use client';

import { useState, useTransition } from 'react';
import type { MapId, PhotoId } from '@/model';
import { createSampleMap, SAMPLE_PHOTO_URLS } from '@/sample';
import { mapStorage } from '@/storage';
import { Button } from '@/ui';
import { storageProblem } from './storage-problem';

async function loadPhoto(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.blob();
}

async function loadSamplePhotos(): Promise<
  ReadonlyMap<PhotoId, Blob> | undefined
> {
  try {
    const entries = [...SAMPLE_PHOTO_URLS].map(
      async ([photoId, url]) => [photoId, await loadPhoto(url)] as const
    );
    return new Map(await Promise.all(entries));
  } catch {
    return undefined;
  }
}

/** Every click makes a new copy, so an edited sample is never overwritten. */
export function OpenSampleButton({
  onCreated,
}: {
  readonly onCreated: (mapId: MapId) => void;
}) {
  const [problem, setProblem] = useState<string>();
  const [isPending, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const photos = await loadSamplePhotos();
      if (!photos) {
        setProblem('The sample did not load. Check that the app still runs.');
        return;
      }
      const sample = createSampleMap(crypto.randomUUID());
      const failure = await storageProblem(
        mapStorage.createMap(sample, photos)
      );
      setProblem(failure);
      if (failure === undefined) onCreated(sample.id);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button variant="quiet" disabled={isPending} onClick={open}>
        Open the sample map
      </Button>
      {problem !== undefined && (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
