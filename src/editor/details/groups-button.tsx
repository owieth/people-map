'use client';

import { Users } from 'lucide-react';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { GROUPS_BUTTON_ID } from '../focus-when-shown';

export function GroupsButton() {
  const { select } = useEditorStore();
  const isOpen = useEditorState(state => state.selection?.kind === 'groups');
  return (
    <Button
      id={GROUPS_BUTTON_ID}
      variant="quiet"
      className="px-3"
      aria-label="Groups"
      aria-expanded={isOpen}
      onClick={() => select(isOpen ? null : { kind: 'groups' })}
    >
      <Users aria-hidden className="size-5" />
      <span className="font-normal compact:hidden">Groups</span>
    </Button>
  );
}
