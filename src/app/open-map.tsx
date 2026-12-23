'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MapDocument, MapId } from '@/model';
import { mapStorage, StorageError, storageErrorText } from '@/storage';

/** A placeholder until the editor exists. */
export function OpenMap({ mapId }: { readonly mapId: MapId }) {
  const [document, setDocument] = useState<MapDocument>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    mapStorage.loadMap(mapId).then(
      stored => setDocument(stored.document),
      error => {
        if (!(error instanceof StorageError)) throw error;
        setProblem(storageErrorText(error.code));
      }
    );
  }, [mapId]);

  if (!document && problem === undefined) return null;
  const center = document?.people.find(
    person => person.id === document.centerPersonId
  );
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-6 py-12 sm:py-20">
      <Link
        href="/"
        className="self-start rounded-sm text-ink-muted underline underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        All maps
      </Link>
      {document ? (
        <>
          <h1 className="font-serif text-4xl font-semibold text-balance wrap-anywhere">
            {document.title}
          </h1>
          <p className="text-lg wrap-anywhere">{center?.name}</p>
        </>
      ) : (
        <p role="alert" className="text-lg text-pretty">
          {problem}
        </p>
      )}
    </main>
  );
}
