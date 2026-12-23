'use client';

import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ReactElement, ReactNode } from 'react';
import { DIALOG_STYLES } from './dialog-styles';

export interface DialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** The button that opens it. Focus returns there on closing. */
  readonly trigger: ReactElement;
  readonly title: string;
  readonly children: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  children,
}: DialogProps) {
  return (
    <BaseDialog.Root open={open} onOpenChange={next => onOpenChange(next)}>
      <BaseDialog.Trigger render={trigger} />
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={DIALOG_STYLES.backdrop} />
        <BaseDialog.Popup className={DIALOG_STYLES.popup}>
          <BaseDialog.Title className={DIALOG_STYLES.title}>
            {title}
          </BaseDialog.Title>
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/** A button inside a `Dialog` that closes it. */
export const DialogClose = BaseDialog.Close;
