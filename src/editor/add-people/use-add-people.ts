import { useState } from 'react';
import type { MapDocument } from '@/model';
import { useEditorState, useEditorStore } from '../editor-context';
import {
  addMember,
  addNamedGroup,
  addRelative,
  findGroup,
  nextRelation,
} from './add-person';
import { canAddTo, placeOf, type Target } from './target';

const createId = () => crypto.randomUUID();

function addTo(
  map: MapDocument,
  target: Exclude<Target, { kind: 'group' }>,
  name: string
): MapDocument {
  return target.kind === 'member'
    ? addMember(map, target.groupId, name, createId)
    : addRelative(map, target.personId, target.relation, name, createId);
}

export interface AddPeople {
  /** The open input, if any. */
  readonly target: Target | null;
  /** The button that takes the focus back after its input has closed. */
  readonly returnTo: string | null;
  /** For screen readers. */
  readonly message: string;
  readonly open: (target: Target) => void;
  readonly close: (returnFocus: boolean) => void;
  /** Call when that button loses the focus, so it takes it only once. */
  readonly forgetReturn: () => void;
  /** Returns a message when the name cannot be used. */
  readonly add: (name: string) => string | undefined;
}

/** Opens one input at a time and keeps it ready for the next name. */
export function useAddPeople(): AddPeople {
  const store = useEditorStore();
  const [target, setTarget] = useState<Target | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const isGone = useEditorState(
    state => target !== null && !canAddTo(target, state.document)
  );
  if (isGone) setTarget(null);

  function open(next: Target) {
    setTarget(next);
    setReturnTo(null);
  }

  function close(returnFocus: boolean) {
    if (!target) return;
    setTarget(null);
    setReturnTo(returnFocus ? placeOf(target) : null);
  }

  function openGroup(name: string): string | undefined {
    const known = findGroup(store.getState().document, name);
    const groupId = known?.id ?? createId();
    const problem =
      !known && store.edit(map => addNamedGroup(map, groupId, name));
    if (problem) return 'This group cannot be added.';
    open({ kind: 'member', groupId, isNewGroup: true });
    setMessage(`Now add people to ${known?.name ?? name}.`);
    return undefined;
  }

  function add(name: string): string | undefined {
    if (!target) return undefined;
    if (target.kind === 'group') return openGroup(name);
    if (store.edit(map => addTo(map, target, name)))
      return 'This person cannot be added.';
    setMessage(`Added ${name}.`);
    if (target.kind === 'relative') {
      const { personId, relation } = target;
      const { document } = store.getState();
      open({ ...target, relation: nextRelation(document, personId, relation) });
    }
    return undefined;
  }

  return {
    target: isGone ? null : target,
    returnTo,
    message,
    open,
    close,
    forgetReturn: () => setReturnTo(null),
    add,
  };
}
