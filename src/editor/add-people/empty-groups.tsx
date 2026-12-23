import { type RefObject, useEffect, useRef } from 'react';
import type { LayoutResult } from '@/layout';
import { compareByOrder, type GroupId } from '@/model';
import { useEditorState } from '../editor-context';
import { AddHere } from './add-here';
import { findFilledGroup } from './target';
import type { AddPeople } from './use-add-people';

/**
 * Groups without a block on the map, so each has a "+" for its first person. Not
 * part of the layout: on paper they would only take space. One row that scrolls,
 * so that many of them do not hide the map.
 */
export function EmptyGroups({
  adding,
  layout,
}: {
  readonly adding: AddPeople;
  readonly layout: LayoutResult;
}) {
  const filledId = findFilledGroup(adding.target);
  const drawnIds = new Set(layout.clusters.map(({ groupId }) => groupId));
  const groups = useEditorState(state => state.document.groups)
    .filter(({ id }) => id === filledId || !drawnIds.has(id))
    .toSorted(compareByOrder);
  const rowRef = useRef<HTMLDivElement>(null);
  useScrollToNew(
    rowRef,
    groups.map(({ id }) => id)
  );
  useScrollByWheel(rowRef);

  return (
    <div
      ref={rowRef}
      className="flex min-w-0 flex-1 basis-80 items-start gap-3 overflow-x-auto *:pointer-events-auto *:shrink-0"
    >
      {groups.map(({ id, name }) => {
        const add = (
          <AddHere
            adding={adding}
            target={{ kind: 'member', groupId: id, from: 'empty-group' }}
            text="Person"
            label={`Add person to ${name}`}
            showsText={false}
          />
        );
        return id === filledId ? (
          <div key={id}>{add}</div>
        ) : (
          <div
            key={id}
            role="group"
            aria-label={name}
            className="flex items-center gap-2 rounded-lg border border-dashed border-ink-muted bg-paper py-1 pr-1.5 pl-3"
          >
            <span className="max-w-40 truncate font-serif text-sm font-semibold text-accent">
              {name}
            </span>
            {add}
          </div>
        );
      })}
    </div>
  );
}

type RowRef = RefObject<HTMLElement | null>;

function useScrollToNew(rowRef: RowRef, ids: readonly GroupId[]) {
  const shownIds = useRef<ReadonlySet<GroupId> | null>(null);
  useEffect(() => {
    const before = shownIds.current;
    shownIds.current = new Set(ids);
    if (!before) return;
    const index = ids.findLastIndex(id => !before.has(id));
    rowRef.current?.children[index]?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  });
}

/** The map around it would use the wheel to move. */
function useScrollByWheel(rowRef: RowRef) {
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const scroll = (event: WheelEvent) => {
      const isZooming = event.ctrlKey || event.metaKey;
      if (isZooming || row.scrollWidth <= row.clientWidth) return;
      event.preventDefault();
      event.stopPropagation();
      row.scrollLeft += event.deltaX || event.deltaY;
    };
    row.addEventListener('wheel', scroll, { passive: false });
    return () => row.removeEventListener('wheel', scroll);
  }, [rowRef]);
}
