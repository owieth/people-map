import { useEffectEvent, useLayoutEffect, useState } from 'react';
import type { MapDocument } from '@/model';
import { useEditorState, useEditorStore } from '../editor-context';
import {
  addMember,
  addNamedGroup,
  addRelative,
  findGroup,
  nextRelation,
} from './add-person';
import { buttonOf, canAddTo, type Target } from './target';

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
  /** What is typed in the open input. */
  readonly draft: string;
  /** Why the name could not be added. */
  readonly error: string | undefined;
  readonly type: (draft: string) => void;
  /** For Enter: adds the name, or closes the input when there is none. */
  readonly submit: () => void;
  /** For Escape: drops what is typed. */
  readonly cancel: () => void;
  /** When the focus moves away: adds the name first. */
  readonly leave: () => void;
  /** Opens another input: adds the name first. */
  readonly switchTo: (target: Target) => void;
  /** Call when that button loses the focus, so it takes it only once. */
  readonly forgetReturn: () => void;
}

/** Opens one input at a time and keeps it ready for the next name. */
export function useAddPeople(): AddPeople {
  const store = useEditorStore();
  const [target, setTarget] = useState<Target | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const isGone = useEditorState(
    state => target !== null && !canAddTo(target, state.document)
  );
  if (isGone) setTarget(null);

  function type(next: string) {
    setDraft(next);
    setError(undefined);
  }

  function open(next: Target) {
    setTarget(next);
    setReturnTo(null);
    type('');
  }

  function close(returnFocus: boolean) {
    if (!target) return;
    setTarget(null);
    setReturnTo(returnFocus ? buttonOf(target) : null);
  }

  function openGroup(name: string): string | undefined {
    const known = findGroup(store.getState().document, name);
    const groupId = known?.id ?? createId();
    const problem =
      !known && store.edit(map => addNamedGroup(map, groupId, name));
    if (problem) return 'This group cannot be added.';
    open({ kind: 'member', groupId, from: 'new-group' });
    setMessage(`Now add people to ${known?.name ?? name}.`);
    return undefined;
  }

  /** Returns a message when the name cannot be used. */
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

  /** False when there is a name that cannot be added. */
  function addDraft(): boolean {
    const name = draft.trim();
    if (name === '') return true;
    const problem = add(name);
    if (problem === undefined) type('');
    else setError(problem);
    return problem === undefined;
  }

  /** Like `addDraft`, for when the input does not stay open. */
  function finishDraft(): boolean {
    const name = draft.trim();
    if (!addDraft()) return false;
    if (target?.kind === 'group' && name !== '')
      setMessage(`Group ${name} is ready.`);
    return true;
  }

  function leave() {
    if (finishDraft()) close(false);
  }

  const leaveMap = useEffectEvent(leave);
  // The editor also saves and asks here, but may do so before the name is added.
  const leavePage = useEffectEvent((event: Event) => {
    leave();
    if (!store.hasUnsavedEdits()) return;
    void store.flush();
    event.preventDefault();
  });
  // A layout effect, so on the way to another page of the app it runs before the
  // editor closes the map.
  useLayoutEffect(() => {
    const handleLeave = (event: Event) => leavePage(event);
    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
      leaveMap();
    };
  }, []);

  return {
    target: isGone ? null : target,
    returnTo,
    message,
    draft,
    error,
    type,
    submit: () => {
      if (draft.trim() === '') close(true);
      else addDraft();
    },
    cancel: () => close(true),
    leave,
    switchTo: next => {
      if (finishDraft()) open(next);
    },
    forgetReturn: () => setReturnTo(null),
  };
}
