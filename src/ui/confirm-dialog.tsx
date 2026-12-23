'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
  useTransition,
} from 'react';
import { Button } from './button';
import { DIALOG_STYLES } from './dialog-styles';

export interface ConfirmDialogProps {
  /** The button that opens it. */
  readonly trigger: ReactElement;
  readonly title: string;
  /** Say what is lost. */
  readonly description: ReactNode;
  readonly confirmLabel: string;
  /** Resolve with a message to show it and keep the dialog open. */
  readonly onConfirm: () => Promise<string | undefined>;
  readonly onConfirmed?: () => void;
  /** Takes the focus afterwards when the trigger disappears with the deleted item. */
  readonly focusAfterConfirm?: RefObject<HTMLElement | null>;
}

/** For destructive actions. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  onConfirmed,
  focusAfterConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startConfirming] = useTransition();
  const [error, setError] = useState<string>();
  const wasConfirmed = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  function changeOpen(next: boolean) {
    if (isPending) return;
    if (next) {
      wasConfirmed.current = false;
      setError(undefined);
    }
    setOpen(next);
  }

  function confirm() {
    startConfirming(async () => {
      const problem = await onConfirm();
      setError(problem);
      if (problem !== undefined) return;
      wasConfirmed.current = true;
      setOpen(false);
      onConfirmed?.();
    });
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={next => changeOpen(next)}>
      <AlertDialog.Trigger render={trigger} />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={DIALOG_STYLES.backdrop} />
        <AlertDialog.Popup
          className={DIALOG_STYLES.popup}
          initialFocus={cancelRef}
          finalFocus={() =>
            (wasConfirmed.current && focusAfterConfirm?.current) || true
          }
        >
          <AlertDialog.Title className={DIALOG_STYLES.title}>
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="text-pretty text-ink-muted">
            {description}
          </AlertDialog.Description>
          {error !== undefined && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className={DIALOG_STYLES.actions}>
            <AlertDialog.Close
              render={<Button ref={cancelRef} disabled={isPending} />}
            >
              Cancel
            </AlertDialog.Close>
            <Button variant="danger" disabled={isPending} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
