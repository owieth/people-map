'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ConfirmDialog, usePending } from '@/ui';
import { useEditorStore } from './editor-context';

/** Saves before leaving, and asks when that fails. */
export function LeaveLink({ onLeave }: { readonly onLeave: () => void }) {
  const store = useEditorStore();
  const [isAsking, setIsAsking] = useState(false);
  const [, run] = usePending();
  const linkRef = useRef<HTMLAnchorElement>(null);

  function saveAndLeave() {
    run(async isMounted => {
      await store.flush();
      if (!isMounted()) return;
      if (store.hasUnsavedEdits()) setIsAsking(true);
      else onLeave();
    });
  }

  async function discard() {
    await store.close();
    return undefined;
  }

  return (
    <>
      <Link
        ref={linkRef}
        href="/"
        onNavigate={event => {
          if (!store.hasUnsavedEdits()) return;
          event.preventDefault();
          saveAndLeave();
        }}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md px-3 text-ink-muted hover:bg-line/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeft aria-hidden className="size-5" />
        <span className="compact:sr-only">All maps</span>
      </Link>
      <ConfirmDialog
        open={isAsking}
        onOpenChange={open => {
          setIsAsking(open);
          if (!open) linkRef.current?.focus();
        }}
        title="Leave without saving?"
        description="Your latest changes to this map could not be saved. They are lost when you leave."
        confirmLabel="Leave"
        onConfirm={discard}
        onConfirmed={onLeave}
      />
    </>
  );
}
