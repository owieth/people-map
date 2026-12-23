'use client';

import { Combobox } from '@base-ui/react/combobox';
import { Field } from '@base-ui/react/field';
import type { PersonName } from './person-names';

/** Finds a person by typing. The hint tells people with the same name apart. */
export function PersonPicker({
  label,
  people,
  value,
  onChange,
}: {
  readonly label: string;
  readonly people: readonly PersonName[];
  readonly value: PersonName | null;
  readonly onChange: (person: PersonName | null) => void;
}) {
  return (
    <Field.Root className="flex min-w-0 flex-col gap-1.5">
      <Combobox.Root
        items={people}
        value={value}
        onValueChange={onChange}
        itemToStringLabel={(person: PersonName) => person.full}
        isItemEqualToValue={(a: PersonName, b: PersonName) => a.id === b.id}
        autoHighlight
      >
        <Field.Label className="text-sm font-semibold">{label}</Field.Label>
        <Combobox.Input
          placeholder="Type a name"
          className="h-11 w-full rounded-md border border-line bg-card px-3 text-base text-ink placeholder:text-ink-muted focus:outline-2 focus:-outline-offset-1 focus:outline-accent"
        />
        <Combobox.Portal>
          <Combobox.Positioner sideOffset={4} className="z-50">
            <Combobox.Popup className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) overflow-y-auto rounded-md border border-line bg-card py-1 shadow-lg">
              <Combobox.Empty className="px-3 py-2 text-sm text-ink-muted empty:hidden">
                Nobody on this map has that name.
              </Combobox.Empty>
              <Combobox.List>
                {(person: PersonName) => (
                  <Combobox.Item
                    key={person.id}
                    value={person}
                    className="cursor-default px-3 py-2 wrap-anywhere data-highlighted:bg-line/50"
                  >
                    {person.name}
                    {person.hint && (
                      <span className="block text-sm text-ink-muted">
                        {person.hint}
                      </span>
                    )}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </Field.Root>
  );
}
