'use client';

import type { ReactNode } from 'react';
import type { MapDocument } from '@/model';
import { TextField } from '@/ui';
import { useEditorStore } from '../editor-context';
import { useFieldDraft } from './use-field-draft';

export interface EditedTextFieldProps {
  readonly label: string;
  readonly labelClassName?: string;
  readonly description?: ReactNode;
  /** Names the field for undo: typing in it is one step. */
  readonly field: string;
  readonly value: string;
  readonly change: (document: MapDocument, text: string) => MapDocument;
  /** For a value the model rejects, such as an empty name. */
  readonly problem: string;
  readonly maxLength: number;
  readonly multiline?: boolean;
  readonly className?: string;
}

/** Saves while typing. An invalid value is explained, and dropped on leaving. */
export function EditedTextField({
  field,
  value,
  change,
  problem,
  ...props
}: EditedTextFieldProps) {
  const store = useEditorStore();
  const [draft, setDraft] = useFieldDraft<string>(value);
  return (
    <TextField
      {...props}
      value={draft ?? value}
      error={draft === undefined ? undefined : problem}
      onValueChange={text => {
        const error = store.edit(map => change(map, text), { field });
        setDraft(error ? text : undefined);
      }}
      // A select in Safari never had the focus, so its step may still be open.
      onFocus={store.endField}
      onBlur={() => {
        if (draft === undefined) store.endField();
        else store.revertField();
        setDraft(undefined);
      }}
    />
  );
}
