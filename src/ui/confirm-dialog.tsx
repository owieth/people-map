'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from 'react';
import { Button } from './button';
import { DIALOG_STYLES } from './dialog-styles';
import { ErrorText } from './error-text';
import { usePending } from './use-pending';

export interface ConfirmDialogProps {
  /** The button that opens it. Without one, control it with `open`. */
  readonly trigger?: ReactElement;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title: string;
  /** Say what is lost. */
  readonly description: ReactNode;
  readonly confirmLabel: string;
  /** Resolve with a message to show it and keep the dialog open. */
  readonly onConfirm?: () => Promise<string | undefined>;
  readonly onConfirmed?: () => void;
  /** Takes the focus afterwards when the trigger disappears with the deleted item. */
  readonly focusAfterConfirm?: RefObject<HTMLElement | null>;
}

/** For destructive actions. */
export function ConfirmDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  onConfirmed,
  focusAfterConfirm,
}: ConfirmDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const [isPending, run] = usePending();
  const [error, setError] = useState<string>();
  const wasConfirmed = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  function setOpen(next: boolean) {
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  function changeOpen(next: boolean) {
    if (isPending) return;
    wasConfirmed.current = false;
    setError(undefined);
    setOpen(next);
  }

  function confirm() {
    run(async () => {
      const problem = await onConfirm?.().catch(reason => {
        console.error(reason);
        return 'Something went wrong. Please try again.';
      });
      setError(problem);
      if (problem !== undefined) return;
      wasConfirmed.current = true;
      setOpen(false);
      onConfirmed?.();
    });
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={next => changeOpen(next)}>
      {trigger && <AlertDialog.Trigger render={trigger} />}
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
          <ErrorText>{error}</ErrorText>
          <div className={DIALOG_STYLES.actions}>
            <AlertDialog.Close
              render={
                <Button
                  ref={cancelRef}
                  disabled={isPending}
                  focusableWhenDisabled
                />
              }
            >
              Cancel
            </AlertDialog.Close>
            <Button
              variant="danger"
              disabled={isPending}
              focusableWhenDisabled
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
