'use client';

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import {
  addGroup,
  compareByOrder,
  type Group,
  type GroupType,
  LIMITS,
  removeGroup,
  reorderGroups,
  updateGroup,
} from '@/model';
import { Button, ConfirmDialog, ErrorText, SelectField, TextField } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { EditedTextField } from './edited-text-field';

const GROUP_TYPE_OPTIONS: readonly {
  readonly value: GroupType;
  readonly label: string;
}[] = [
  { value: 'friends', label: 'Friends' },
  { value: 'work', label: 'Work' },
  { value: 'club', label: 'Club' },
  { value: 'other', label: 'Other' },
];

function GroupRow({
  group,
  index,
  groups,
  onRemoved,
}: {
  readonly group: Group;
  readonly index: number;
  readonly groups: readonly Group[];
  readonly onRemoved: () => void;
}) {
  const store = useEditorStore();
  const memberCount = useEditorState(
    state =>
      state.document.memberships.filter(entry => entry.groupId === group.id)
        .length
  );
  const members = memberCount === 1 ? '1 person' : `${memberCount} people`;

  function move(step: -1 | 1) {
    const ids = groups.map(({ id }) => id);
    ids.splice(index, 1);
    ids.splice(index + step, 0, group.id);
    store.edit(map => reorderGroups(map, ids));
  }

  return (
    <li className="flex flex-col gap-3 rounded-md border border-line p-3">
      <EditedTextField
        label="Name"
        field={`group:${group.id}:name`}
        value={group.name}
        change={(map, name) => updateGroup(map, group.id, { name })}
        problem="A group needs a name."
        maxLength={LIMITS.shortText}
      />
      <div className="flex items-end gap-1">
        <SelectField<GroupType>
          label="Type"
          className="flex-1"
          value={group.type}
          options={GROUP_TYPE_OPTIONS}
          onChange={type =>
            store.edit(map => updateGroup(map, group.id, { type }))
          }
        />
        <Button
          variant="quiet"
          size="icon"
          aria-label={`Move ${group.name} up`}
          disabled={index === 0}
          focusableWhenDisabled
          onClick={() => move(-1)}
        >
          <ArrowUp aria-hidden className="size-4" />
        </Button>
        <Button
          variant="quiet"
          size="icon"
          aria-label={`Move ${group.name} down`}
          disabled={index === groups.length - 1}
          focusableWhenDisabled
          onClick={() => move(1)}
        >
          <ArrowDown aria-hidden className="size-4" />
        </Button>
        <ConfirmDialog
          trigger={
            <Button
              variant="quiet"
              size="icon"
              aria-label={`Delete ${group.name}`}
            >
              <Trash2 aria-hidden className="size-4" />
            </Button>
          }
          title={`Delete ${group.name}?`}
          description={
            memberCount === 0
              ? 'Nobody is in this group. You can undo this.'
              : `The group has ${members}. They stay on the map, without this group. You can undo this.`
          }
          confirmLabel="Delete group"
          onConfirmed={() => {
            store.edit(map => removeGroup(map, group.id));
            onRemoved();
          }}
        />
      </div>
      <p className="text-sm text-ink-muted tabular-nums">{members}</p>
    </li>
  );
}

function AddGroupForm() {
  const store = useEditorStore();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<GroupType>('friends');
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [failure, setFailure] = useState<string>();

  function add(event: FormEvent) {
    event.preventDefault();
    const error = store.edit(map =>
      addGroup(map, { id: crypto.randomUUID(), name: name.trim(), type })
    );
    nameRef.current?.focus();
    setIsNameMissing(error?.code === 'invalid-value');
    setFailure(
      error?.code === 'limit-reached'
        ? 'This map cannot hold more groups.'
        : undefined
    );
    if (!error) setName('');
  }

  return (
    <form
      onSubmit={add}
      aria-label="Add a group"
      className="flex flex-col gap-3"
    >
      <TextField
        ref={nameRef}
        label="New group"
        placeholder="Such as Book club"
        maxLength={LIMITS.shortText}
        value={name}
        error={isNameMissing ? 'Enter a name first.' : undefined}
        onValueChange={text => {
          setName(text);
          setIsNameMissing(false);
        }}
      />
      <div className="flex items-end gap-2">
        <SelectField
          label="Type"
          className="flex-1"
          value={type}
          options={GROUP_TYPE_OPTIONS}
          onChange={setType}
        />
        <Button type="submit">Add group</Button>
      </div>
      <ErrorText>{failure}</ErrorText>
    </form>
  );
}

export function GroupList() {
  const document = useEditorState(state => state.document);
  const listRef = useRef<HTMLUListElement>(null);
  const groups = [...document.groups].sort(compareByOrder);
  return (
    <>
      <AddGroupForm />
      {groups.length === 0 ? (
        <p className="text-pretty text-ink-muted">
          No groups yet. Add one for friends, work or a club, then choose it for
          each person.
        </p>
      ) : (
        <ul
          ref={listRef}
          tabIndex={-1}
          aria-label="Groups"
          className="flex flex-col gap-3 focus:outline-none"
        >
          {groups.map((group, index) => (
            <GroupRow
              key={group.id}
              group={group}
              index={index}
              groups={groups}
              onRemoved={() => listRef.current?.focus()}
            />
          ))}
        </ul>
      )}
    </>
  );
}
