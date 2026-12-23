'use client';

import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ReactElement, ReactNode } from 'react';
import { DIALOG_STYLES } from './dialog-styles';

type PopupProps = Pick<BaseDialog.Popup.Props, 'initialFocus' | 'finalFocus'>;

export interface DialogProps extends PopupProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** The button that opens it, if there is one. Focus returns there on closing. */
  readonly trigger?: ReactElement;
  readonly title: string;
  /** `data-` attributes for the dialog element. */
  readonly attributes?: Readonly<Record<`data-${string}`, string>>;
  readonly children: ReactNode;
}

/** A click outside does not close it, so nothing typed or cropped is lost by accident. */
export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  attributes,
  children,
  initialFocus,
  finalFocus,
}: DialogProps) {
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={next => onOpenChange(next)}
      disablePointerDismissal
    >
      {trigger && <BaseDialog.Trigger render={trigger} />}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={DIALOG_STYLES.backdrop} />
        <BaseDialog.Popup
          {...attributes}
          className={DIALOG_STYLES.popup}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          // React also passes the event to a form around the dialog.
          onSubmit={event => event.stopPropagation()}
        >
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
