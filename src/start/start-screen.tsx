'use client';

import { APP_DESCRIPTION, APP_NAME } from '@/config';
import type { MapId } from '@/model';
import { storageErrorText } from '@/storage';
import { Button } from '@/ui';
import { MapList } from './map-list';
import { NewMapForm } from './new-map-form';
import { useMapList } from './use-map-list';

/** Announces the screen after coming back from a map; an autofocused field wins. */
function focusWhenShown(heading: HTMLElement | null) {
  if (document.activeElement === document.body) heading?.focus();
}

export function StartScreen({
  onOpenMap,
}: {
  readonly onOpenMap: (mapId: MapId) => void;
}) {
  const [list, refresh] = useMapList();
  if (list.state === 'loading') return null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-14 px-6 py-12 sm:py-20">
      <header>
        <h1
          ref={focusWhenShown}
          tabIndex={-1}
          className="font-serif text-xl font-semibold focus:outline-none"
        >
          {APP_NAME}
        </h1>
        <p className="mt-1 text-pretty text-ink-muted">{APP_DESCRIPTION}</p>
      </header>
      <NewMapForm
        autoFocus={list.state === 'ready' && list.maps.length === 0}
        onCreated={onOpenMap}
      />
      {list.state === 'ready' ? (
        <MapList maps={list.maps} onChange={refresh} />
      ) : (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-pretty text-danger">
            Your maps could not be loaded. {storageErrorText(list.error.code)}
          </p>
          <Button onClick={refresh}>Try again</Button>
        </div>
      )}
    </main>
  );
}
