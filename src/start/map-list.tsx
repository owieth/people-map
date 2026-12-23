'use client';

import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { type RefObject, useId, useRef } from 'react';
import { type MapListItem, mapStorage, storageErrorText } from '@/storage';
import { Button, ConfirmDialog } from '@/ui';
import { mapHref } from './create-map';
import { RenameMapDialog } from './rename-map-dialog';
import { storageProblem } from './storage-problem';

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function describeMap(map: MapListItem): string {
  if (map.status === 'unreadable') return storageErrorText(map.code);
  const people =
    map.peopleCount === 1 ? '1 person' : `${map.peopleCount} people`;
  // Nothing here is prerendered, so there is no server text it could differ from.
  // react-doctor-disable-next-line react-doctor/no-locale-format-in-render
  return `${people} · Changed ${DATE_FORMAT.format(map.info.changedAt)}`;
}

function MapRow({
  map,
  headingRef,
  onChange,
}: {
  readonly map: MapListItem;
  readonly headingRef: RefObject<HTMLElement | null>;
  readonly onChange: () => void;
}) {
  const title = map.title ?? 'Unnamed map';
  const description = describeMap(map);
  const descriptionId = useId();
  return (
    <li className="flex items-center gap-1 py-3">
      <div className="min-w-0 flex-1">
        {map.status === 'ok' ? (
          <Link
            href={mapHref(map.id)}
            className="relative block rounded-sm font-serif text-lg font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {/* A larger area to tap than to see. */}
            <span aria-hidden className="absolute inset-x-0 -inset-y-2.5" />
            <span className="block truncate">{title}</span>
          </Link>
        ) : (
          <p className="truncate font-serif text-lg font-semibold text-ink-muted">
            {title}
          </p>
        )}
        <p
          id={descriptionId}
          className="text-sm text-pretty text-ink-muted tabular-nums"
        >
          {description}
        </p>
      </div>
      {map.status === 'ok' && (
        <RenameMapDialog
          mapId={map.id}
          title={title}
          describedBy={descriptionId}
          onRenamed={onChange}
        />
      )}
      <ConfirmDialog
        trigger={
          <Button
            variant="quiet"
            size="icon"
            aria-label={`Delete ${title}`}
            aria-describedby={descriptionId}
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        }
        title={`Delete ${title}?`}
        description={
          <>
            <span className="mb-2 block tabular-nums">{description}</span>
            The map and its photos are removed from this browser. This cannot be
            undone.
          </>
        }
        confirmLabel="Delete map"
        onConfirm={() => storageProblem(mapStorage.deleteMap(map.id))}
        onConfirmed={onChange}
        focusAfterConfirm={headingRef}
      />
    </li>
  );
}

export function MapList({
  maps,
  onChange,
}: {
  readonly maps: readonly MapListItem[];
  readonly onChange: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <section aria-labelledby="your-maps">
      <h2
        id="your-maps"
        ref={headingRef}
        tabIndex={-1}
        className="font-serif text-xl font-semibold focus:outline-none"
      >
        Your maps
      </h2>
      {maps.length === 0 ? (
        <p className="mt-2 text-pretty text-ink-muted">
          No maps yet. Type a name above to make the first one, or look at the
          sample.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {maps.map(map => (
            <MapRow
              key={map.id}
              map={map}
              headingRef={headingRef}
              onChange={onChange}
            />
          ))}
        </ul>
      )}
      {maps.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-pretty text-ink-muted">
            Your maps are stored only in this browser.
          </p>
          <ConfirmDialog
            trigger={
              <Button variant="quiet" size="small" className="-mx-3">
                Delete all local data
              </Button>
            }
            title="Delete all local data?"
            description="Every map and photo is removed from this browser. Project files you saved elsewhere are not affected. This cannot be undone."
            confirmLabel="Delete everything"
            onConfirm={() => storageProblem(mapStorage.deleteEverything())}
            onConfirmed={onChange}
            focusAfterConfirm={headingRef}
          />
        </div>
      )}
    </section>
  );
}
