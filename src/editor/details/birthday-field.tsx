'use client';

import { type FocusEvent, useId, useState } from 'react';
import { type Birthday, type PersonId, updatePerson } from '@/model';
import { SelectField, TextField } from '@/ui';
import { useEditorStore } from '../editor-context';
import { type BirthdayDraft, readDraft, toDraft } from './birthday-draft';
import { MONTHS } from './person-names';
import { useFieldDraft } from './use-field-draft';

const MONTH_OPTIONS = [
  { value: '', label: 'Month' },
  ...MONTHS.map((label, index) => ({ value: String(index + 1), label })),
];

export function BirthdayField({
  personId,
  birthday,
}: {
  readonly personId: PersonId;
  readonly birthday: Birthday | undefined;
}) {
  const store = useEditorStore();
  const problemId = useId();
  const [draft, setDraft] = useFieldDraft<BirthdayDraft>(
    JSON.stringify(birthday ?? null)
  );
  const [hasLeft, setHasLeft] = useState(false);
  const shown = draft ?? toDraft(birthday);
  const result = readDraft(shown);
  const problem = !result.ok && hasLeft ? result.problem : undefined;

  function change(part: Partial<BirthdayDraft>) {
    const next = { ...shown, ...part };
    const read = readDraft(next);
    setHasLeft(false);
    if (!read.ok) {
      setDraft(next);
      return;
    }
    setDraft(undefined);
    store.edit(
      map => updatePerson(map, personId, { birthday: read.birthday }),
      { field: `person:${personId}:birthday` }
    );
  }

  function leave(event: FocusEvent<HTMLFieldSetElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setHasLeft(true);
    store.endField();
  }

  return (
    <fieldset
      onBlur={leave}
      aria-describedby={problem === undefined ? undefined : problemId}
    >
      <legend className="text-sm font-semibold">Birthday</legend>
      <div className="mt-1.5 grid grid-cols-[4rem_minmax(0,1fr)_5.5rem] gap-2">
        <TextField
          label="Day"
          labelClassName="sr-only"
          placeholder="Day"
          inputMode="numeric"
          maxLength={2}
          value={shown.day}
          onValueChange={day => change({ day })}
        />
        <SelectField
          label="Month"
          labelClassName="sr-only"
          value={shown.month}
          options={MONTH_OPTIONS}
          onChange={month => change({ month })}
        />
        <TextField
          label="Year (optional)"
          labelClassName="sr-only"
          placeholder="Year"
          inputMode="numeric"
          maxLength={4}
          value={shown.year}
          onValueChange={year => change({ year })}
        />
      </div>
      {problem !== undefined && (
        <p
          id={problemId}
          role="alert"
          className="mt-1.5 text-sm text-pretty text-danger"
        >
          {problem} It is not saved yet.
        </p>
      )}
    </fieldset>
  );
}
