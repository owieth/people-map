'use client';

import { Printer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  Button,
  Dialog,
  DialogClose,
  type DialogProps,
  usePending,
} from '@/ui';
import type { Drawing } from './drawing';
import { PageFields, type PageFieldsProps } from './page-fields';
import { ORIENTATION_NAMES, PAPER_NAMES } from './page-names';
import { usePrintSheet } from './print-sheet';

export interface PrintDialogProps
  extends PageFieldsProps, Pick<DialogProps, 'attributes'> {
  /** What the user has to know about the map on this page. */
  readonly notice?: ReactNode;
  /** The latest map. Called at the moment of printing. */
  readonly createDrawing: () => Drawing;
}

/** While it is mounted, printing from the browser's menu prints the map too. */
export function PrintDialog({
  page,
  onPageChange,
  notice,
  createDrawing,
  attributes,
}: PrintDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [, run] = usePending();
  const { sheet, print } = usePrintSheet(createDrawing);
  const paper = `${PAPER_NAMES[page.paper]} ${ORIENTATION_NAMES[page.orientation].toLowerCase()}`;
  return (
    <>
      {sheet}
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
        trigger={
          <Button variant="quiet" className="px-3 font-normal">
            <Printer aria-hidden className="size-5" />
            <span className="max-sm:sr-only">Print</span>
          </Button>
        }
        title="Print this map"
        attributes={attributes}
      >
        <PageFields page={page} onPageChange={onPageChange} />
        <p role="status" className="text-sm text-pretty empty:-mt-4">
          {notice}
        </p>
        <div className="flex flex-col gap-3 text-pretty text-ink-muted">
          <p>
            In the print window, choose{' '}
            <strong className="font-semibold text-ink">{paper}</strong>, a scale
            of 100% and no margins, if it asks. You can also save the page as a
            PDF there.
          </p>
          <p>
            The page contains the details and photos of other people. Share it
            only with someone you trust.
          </p>
        </div>
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <DialogClose render={<Button />}>Close</DialogClose>
          <Button variant="primary" onClick={() => run(print)}>
            Print
          </Button>
        </div>
      </Dialog>
    </>
  );
}
