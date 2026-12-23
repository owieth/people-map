'use client';

import { type FocusEvent, useId, useState } from 'react';
import { type Birthday, type PersonId, updatePerson } from '@/model';
import { SelectField, TextField } from '@/ui';
import { useEditorStore } from '../editor-context';
import { type BirthdayDraft, readDraft, toDraft } from './birthday-draft';
import { MONTHS } from './person-names';
import { useFieldDraft } from './use-field-draft';

const keyOf = (birthday: Birthday | undefined) =>
  JSON.stringify(birthday ?? null);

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
  const [draft, setDraft] = useFieldDraft<BirthdayDraft>(keyOf(birthday));
  const [hasLeft, setHasLeft] = useState(false);
  const shown = draft ?? toDraft(birthday);
  const result = readDraft(shown);
  const problem = !result.ok && hasLeft ? result.problem : undefined;

  const field = `person:${personId}:birthday`;

  function change(part: Partial<BirthdayDraft>) {
    const next = { ...shown, ...part };
    const read = readDraft(next);
    setHasLeft(false);
    if (!read.ok) {
      setDraft(next);
      store.holdInvalidText({ field, discard: () => setDraft(undefined) });
      return;
    }
    setDraft(undefined);
    store.edit(
      map => updatePerson(map, personId, { birthday: read.birthday }),
      { field }
    );
  }

  function leave(event: FocusEvent<HTMLFieldSetElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setHasLeft(true);
    // On the way to "31", the "3" was already saved. This takes it back.
    store.endField();
    if (result.ok) return;
    const { people } = store.getState().document;
    setDraft(shown, keyOf(people.find(({ id }) => id === personId)?.birthday));
  }

  return (
    <fieldset
      // Safari may not focus a list on a click, and then there is no blur either.
      onChange={({ target }) => {
        if (target instanceof HTMLElement) target.focus();
      }}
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
          invalid={problem !== undefined}
          value={shown.day}
          onValueChange={day => change({ day })}
        />
        <SelectField
          label="Month"
          labelClassName="sr-only"
          invalid={problem !== undefined}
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
          invalid={problem !== undefined}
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
          {problem} It is not saved.
        </p>
      )}
    </fieldset>
  );
}
