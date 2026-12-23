'use client';

import { X } from 'lucide-react';
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react';
import { deriveRelationshipLabels } from '@/relationships';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import {
  focusGroupsButton,
  focusMap,
  focusPanel,
  focusPerson,
  PANEL_TITLE_ID,
} from '../focus-when-shown';
import { GroupList } from './group-list';
import { PersonDetails } from './person-details';

/**
 * Next to the map on wide or short screens, a sheet below it on others. It is not a
 * dialog, so the map and the undo shortcuts keep working.
 */
export function DetailsPanel() {
  const selection = useEditorState(state => state.selection);
  const document = useEditorState(state => state.document);
  if (!selection) return null;
  if (selection.kind === 'groups') {
    return (
      <Panel key="groups" title="Groups" returnFocus={focusGroupsButton}>
        <GroupList />
      </Panel>
    );
  }
  const person = document.people.find(({ id }) => id === selection.personId);
  if (!person) return null;
  const labels = deriveRelationshipLabels(document);
  const label =
    labels.get(person.id) ??
    (person.id === document.centerPersonId ? 'In the middle' : undefined);
  return (
    <Panel
      key={person.id}
      title={person.name}
      subtitle={label}
      returnFocus={() => focusPerson(person.id)}
    >
      <PersonDetails person={person} labels={labels} />
    </Panel>
  );
}

function Panel({
  title,
  subtitle,
  returnFocus,
  children,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly returnFocus: () => void;
  readonly children: ReactNode;
}) {
  const { select, endField } = useEditorStore();
  const selection = useEditorState(state => state.selection);
  const panelRef = useRef<HTMLElement>(null);
  const hasFocus = useRef(false);

  // Selecting the open person again also moves the focus here.
  useLayoutEffect(focusPanel, [selection]);

  // A change such as an undo can remove the focused control.
  useLayoutEffect(() => {
    const { activeElement, body } = window.document;
    if (hasFocus.current && activeElement === body) focusPanel();
  });

  // Undo can remove the person while the focus is in here.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    return () => {
      endField();
      if (panel?.contains(window.document.activeElement)) focusMap();
    };
  }, [endField]);

  function close() {
    // Leaving a field first settles what was typed in it.
    returnFocus();
    select(null);
  }

  function trackFocus({ target, currentTarget }: FocusEvent<HTMLElement>) {
    hasFocus.current = currentTarget.contains(target);
  }

  function trackBlur({
    relatedTarget,
    currentTarget,
  }: FocusEvent<HTMLElement>) {
    hasFocus.current = currentTarget.contains(relatedTarget);
  }

  function closeOnEscape(event: KeyboardEvent<HTMLElement>) {
    const { target, currentTarget } = event;
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    // This Escape belongs to the keyboard's own suggestions.
    if (event.nativeEvent.isComposing) return;
    // Lists and dialogs opened from here are drawn elsewhere and close first.
    if (!(target instanceof Element) || !currentTarget.contains(target)) return;
    if (target.getAttribute('aria-expanded') === 'true') return;
    // The first Escape clears the chosen person.
    if (target.matches('input[role="combobox"]:not(:placeholder-shown)'))
      return;
    close();
  }

  return (
    <aside
      ref={panelRef}
      aria-label="Details"
      onKeyDown={closeOnEscape}
      onFocus={trackFocus}
      onBlur={trackBlur}
      className="flex max-h-[60dvh] min-h-0 flex-col rounded-t-xl border-t border-line bg-card shadow-lg beside:max-h-none beside:w-[min(24rem,45%)] beside:shrink-0 beside:rounded-none beside:border-t-0 beside:border-l beside:shadow-none"
    >
      <header className="flex items-start gap-2 border-b border-line py-3 pr-2 pl-5">
        <div className="min-w-0 flex-1 py-1.5">
          <h2
            id={PANEL_TITLE_ID}
            tabIndex={-1}
            className="line-clamp-2 font-serif text-xl font-semibold text-balance wrap-anywhere focus:outline-none"
          >
            {title}
          </h2>
          {subtitle !== undefined && (
            <p className="line-clamp-2 text-sm wrap-anywhere text-ink-muted">
              {subtitle}
            </p>
          )}
        </div>
        <Button
          variant="quiet"
          size="icon"
          aria-label="Close details"
          onClick={close}
        >
          <X aria-hidden className="size-5" />
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </aside>
  );
}
