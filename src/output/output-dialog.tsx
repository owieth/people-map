'use client';

import { Printer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  Button,
  Dialog,
  DialogClose,
  type DialogProps,
  downloadFile,
  ErrorText,
  toFileName,
  usePending,
} from '@/ui';
import type { Drawing } from './drawing';
import { PageFields, type PageFieldsProps } from './page-fields';
import { ORIENTATION_NAMES, PAPER_NAMES } from './page-names';
import { BEST_RESOLUTION, createPng, type Png } from './png';
import { usePrintSheet } from './print-sheet';

export interface OutputDialogProps
  extends PageFieldsProps, Pick<DialogProps, 'attributes'> {
  /** What the user has to know about the map on this page. */
  readonly notice?: ReactNode;
  /** The latest map. Called at the moment of printing or saving. */
  readonly createDrawing: () => Drawing;
}

/** What the user has to know about a saved image, or nothing when all went well. */
function describeProblems({
  resolution,
  lostPhotoCount,
  hasMapFonts,
}: Png): string | undefined {
  const problems = [
    resolution < BEST_RESOLUTION &&
      `It has ${resolution} instead of ${BEST_RESOLUTION} dots per inch, because this browser cannot make a larger image.`,
    lostPhotoCount > 0 &&
      `${lostPhotoCount === 1 ? 'One photo is' : `${lostPhotoCount} photos are`} missing from it, because this browser could not read ${lostPhotoCount === 1 ? 'it' : 'them'}.`,
    !hasMapFonts &&
      'Its letters look different, because this browser did not use the fonts of the map.',
  ].filter(problem => problem !== false);
  if (problems.length === 0) return undefined;
  return ['The image was saved.', ...problems].join(' ');
}

/** While it is mounted, printing from the browser's menu prints the map too. */
export function OutputDialog({
  page,
  onPageChange,
  notice,
  createDrawing,
  attributes,
}: OutputDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [isPending, run] = usePending();
  const [isSaving, setIsSaving] = useState(false);
  const { sheet, print } = usePrintSheet(createDrawing);
  const paper = `${PAPER_NAMES[page.paper]} ${ORIENTATION_NAMES[page.orientation].toLowerCase()}`;

  function changeOpen(open: boolean) {
    if (isPending) return;
    setProblem(undefined);
    setIsOpen(open);
  }

  async function saveImage(isMounted: () => boolean) {
    setProblem(undefined);
    setIsSaving(true);
    try {
      const drawing = createDrawing();
      const png = await createPng(drawing);
      if (!isMounted()) return;
      downloadFile(`${toFileName(drawing.title)}.png`, png.content);
      const problems = describeProblems(png);
      setProblem(problems);
      if (problems === undefined) setIsOpen(false);
    } catch (error) {
      console.error(error);
      setProblem('The image could not be made. Printing may still work.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      {sheet}
      <Dialog
        open={isOpen}
        onOpenChange={changeOpen}
        trigger={
          <Button variant="quiet" className="px-3 font-normal">
            <Printer aria-hidden className="size-5" />
            <span className="compact:sr-only">Print or image</span>
          </Button>
        }
        title="Print or save as an image"
        attributes={attributes}
      >
        <PageFields page={page} onPageChange={onPageChange} />
        <div
          role="status"
          tabIndex={-1}
          className="text-sm text-pretty outline-none empty:-mt-4"
        >
          {notice}
        </div>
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
        <ErrorText>{problem}</ErrorText>
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <DialogClose
            render={<Button disabled={isPending} focusableWhenDisabled />}
          >
            Close
          </DialogClose>
          <Button
            disabled={isPending}
            focusableWhenDisabled
            onClick={() => run(saveImage)}
          >
            {isSaving ? 'Saving…' : 'Save image'}
          </Button>
          <Button
            variant="primary"
            disabled={isPending}
            focusableWhenDisabled
            onClick={() => run(print)}
          >
            Print
          </Button>
        </div>
      </Dialog>
    </>
  );
}
