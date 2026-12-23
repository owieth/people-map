'use client';

import { useId } from 'react';
import {
  addMembership,
  compareByOrder,
  type GroupId,
  type PersonId,
  removeMembership,
  setPrimaryGroup,
} from '@/model';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { Section } from './section';

const CHOICE = 'size-5 shrink-0 accent-accent';

export function MembershipSection({
  personId,
}: {
  readonly personId: PersonId;
}) {
  const store = useEditorStore();
  const document = useEditorState(state => state.document);
  const radioName = useId();
  const memberships = new Map(
    document.memberships
      .filter(entry => entry.personId === personId)
      .map(entry => [entry.groupId, entry.primary])
  );
  const groups = [...document.groups].sort(compareByOrder);
  const hasChoice = memberships.size > 1;

  function toggle(groupId: GroupId, isMember: boolean) {
    store.edit(map =>
      isMember
        ? addMembership(map, personId, groupId)
        : removeMembership(map, personId, groupId)
    );
  }

  return (
    <Section title="Groups">
      {groups.length === 0 ? (
        <p className="text-ink-muted">This map has no groups yet.</p>
      ) : (
        <ul className="flex flex-col">
          {groups.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-3">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 wrap-anywhere">
                <input
                  type="checkbox"
                  className={CHOICE}
                  checked={memberships.has(id)}
                  onChange={event => toggle(id, event.target.checked)}
                />
                <span className="min-w-0">{name}</span>
              </label>
              {hasChoice && memberships.has(id) && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name={radioName}
                    className={CHOICE}
                    checked={memberships.get(id)}
                    onChange={() =>
                      store.edit(map => setPrimaryGroup(map, personId, id))
                    }
                    aria-label={`${name} is the main group`}
                  />
                  Main
                </label>
              )}
            </li>
          ))}
        </ul>
      )}
      {hasChoice && (
        <p className="text-sm text-pretty text-ink-muted">
          People who are not family stand with their main group on the map.
          Other groups appear in small text.
        </p>
      )}
      <Button
        size="small"
        className="self-start"
        onClick={() => store.select({ kind: 'groups' })}
      >
        {groups.length === 0 ? 'Create a group' : 'Edit groups'}
      </Button>
    </Section>
  );
}
