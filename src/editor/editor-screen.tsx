'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { MapId } from '@/model';
import { type StorageError, storageErrorText } from '@/storage';
import { DetailsPanel } from './details/details-panel';
import { GroupsButton } from './details/groups-button';
import { EditorContext } from './editor-context';
import { FileControl } from './file-control';
import { focusWhenShown, MAP_ELEMENT_ID } from './focus-when-shown';
import { LeaveLink } from './leave-link';
import { MapCanvas } from './map-canvas';
import { MapTitle } from './map-title';
import { OutputControl } from './output-control';
import { PhotoImport } from './photos/photo-import';
import { SaveProblem, SaveState } from './save-status';
import { UndoButtons } from './undo-buttons';
import { useEditorSession } from './use-editor-session';

interface EditorScreenProps {
  readonly mapId: MapId;
  /** Shows the list of maps. */
  readonly onLeave: () => void;
}

export function EditorScreen({ mapId, onLeave }: EditorScreenProps) {
  const [loadCount, setLoadCount] = useState(0);
  return (
    <OpenEditor
      key={`${mapId} ${loadCount}`}
      mapId={mapId}
      onLeave={onLeave}
      onReload={() => setLoadCount(count => count + 1)}
    />
  );
}

function OpenEditor({
  mapId,
  onLeave,
  onReload,
}: EditorScreenProps & { readonly onReload: () => void }) {
  const session = useEditorSession(mapId);
  if (session.state === 'opening') return null;
  if (session.state === 'failed') return <MapNotOpened error={session.error} />;
  return (
    <EditorContext value={session.store}>
      <div className="flex h-dvh flex-col">
        <header className="flex flex-wrap items-center gap-x-1 border-b border-line px-2 py-2 sm:gap-x-3 sm:px-4">
          <LeaveLink onLeave={onLeave} />
          <div className="min-w-0 flex-1">
            <MapTitle />
          </div>
          <SaveState />
          {/* A row of its own where the title needs the width, not the height. */}
          <div className="flex basis-full flex-wrap items-center gap-1 sm:gap-3 lg:basis-auto short:basis-auto">
            <GroupsButton />
            <div
              role="group"
              aria-label="Save and print"
              className="flex flex-wrap items-center gap-1 sm:gap-3"
            >
              <FileControl />
              <OutputControl />
            </div>
            <div className="ml-auto">
              <UndoButtons />
            </div>
          </div>
        </header>
        <SaveProblem onReload={onReload} />
        <div className="flex min-h-0 flex-1 flex-col beside:flex-row">
          <main
            id={MAP_ELEMENT_ID}
            ref={focusWhenShown}
            tabIndex={-1}
            aria-label="Map"
            className="relative min-h-32 min-w-0 flex-1 overflow-auto focus:outline-none short:min-h-24"
          >
            <MapCanvas />
          </main>
          <DetailsPanel />
        </div>
        <PhotoImport />
      </div>
    </EditorContext>
  );
}

function MapNotOpened({ error }: { readonly error: StorageError }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-start gap-6 px-6 py-12 sm:py-20">
      <h1
        ref={focusWhenShown}
        tabIndex={-1}
        className="font-serif text-3xl font-semibold text-balance focus:outline-none"
      >
        This map did not open
      </h1>
      <p role="alert" className="text-lg text-pretty">
        {storageErrorText(error.code)}
      </p>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        All maps
      </Link>
    </main>
  );
}
