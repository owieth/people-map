'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Button, ConfirmDialog } from '@/ui';
import { useEditorState, useEditorStore } from './editor-context';

const CONTENT = (
  <>
    <ArrowLeft aria-hidden className="size-5" />
    <span className="max-sm:sr-only">All maps</span>
  </>
);

/** Saves before leaving, and asks when that fails. */
export function LeaveLink({ onLeave }: { readonly onLeave: () => void }) {
  const store = useEditorStore();
  const hasFailed = useEditorState(
    ({ saveStatus }) => saveStatus.state === 'failed'
  );

  async function saveAndLeave() {
    const status = await store.flush();
    if (status.state === 'saved') onLeave();
  }

  if (hasFailed) {
    return (
      <ConfirmDialog
        trigger={
          <Button variant="quiet" className="px-3 font-normal">
            {CONTENT}
          </Button>
        }
        title="Leave without saving?"
        description="Your latest changes to this map could not be saved. They are lost when you leave."
        confirmLabel="Leave"
        onConfirmed={onLeave}
      />
    );
  }
  return (
    <Link
      href="/"
      onNavigate={event => {
        if (!store.hasUnsavedEdits()) return;
        event.preventDefault();
        void saveAndLeave();
      }}
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md px-3 text-ink-muted hover:bg-line/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {CONTENT}
    </Link>
  );
}
