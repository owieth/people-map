'use client';

import {
  type Gender,
  LIMITS,
  type Person,
  type PersonId,
  removePerson,
  updatePerson,
} from '@/model';
import {
  deriveRelationshipLabels,
  type RelationshipLabels,
} from '@/relationships';
import { Button, ConfirmDialog, SelectField } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { MAP_ELEMENT_ID } from '../focus-when-shown';
import { BirthdayField } from './birthday-field';
import { EditedTextField } from './edited-text-field';
import { FamilySection } from './family-section';
import { MembershipSection } from './membership-section';
import { namePeople, type PersonName } from './person-names';
import { PhotoField } from './photo-field';
import { describeRemoval } from './removal';
import { Section } from './section';

type TextKey =
  | 'name'
  | 'nickname'
  | 'job'
  | 'workplace'
  | 'location'
  | 'note'
  | 'customLabel';

const GENDER_OPTIONS: readonly {
  readonly value: Gender;
  readonly label: string;
}[] = [
  { value: 'unspecified', label: 'Not set' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
];

function PersonTextField({
  person,
  textKey,
  ...props
}: {
  readonly person: Person;
  readonly textKey: TextKey;
  readonly label: string;
  readonly description?: string;
  readonly multiline?: boolean;
}) {
  return (
    <EditedTextField
      {...props}
      field={`person:${person.id}:${textKey}`}
      value={person[textKey] ?? ''}
      change={(map, text) => updatePerson(map, person.id, { [textKey]: text })}
      problem={
        textKey === 'name'
          ? 'Everyone needs a name.'
          : 'This text cannot be saved.'
      }
      maxLength={textKey === 'note' ? LIMITS.note : LIMITS.shortText}
    />
  );
}

function describeLabel(
  isCenter: boolean,
  derivedLabel: string | undefined
): string {
  if (isCenter)
    return 'The person in the middle has no label unless you write one.';
  if (derivedLabel === undefined)
    return 'The family links give no label for this person. You can write your own.';
  return `From the family links: “${derivedLabel}”. Write your own to replace it, or leave this empty.`;
}

export function PersonDetails({
  person,
  labels,
}: {
  readonly person: Person;
  readonly labels: RelationshipLabels;
}) {
  const store = useEditorStore();
  const document = useEditorState(state => state.document);
  const isCenter = person.id === document.centerPersonId;
  const names = namePeople(document, labels);
  const derivedLabel = person.customLabel
    ? deriveRelationshipLabels(
        updatePerson(document, person.id, { customLabel: undefined })
      ).get(person.id)
    : labels.get(person.id);

  return (
    <>
      <div className="flex flex-col gap-4">
        <PhotoField person={person} />
        <PersonTextField person={person} textKey="name" label="Name" />
        <PersonTextField person={person} textKey="nickname" label="Nickname" />
        <PersonTextField
          person={person}
          textKey="customLabel"
          label="Relationship label"
          description={describeLabel(isCenter, derivedLabel)}
        />
        <SelectField<Gender>
          label="Gender (optional)"
          description="Used for words like mother or brother."
          value={person.gender ?? 'unspecified'}
          options={GENDER_OPTIONS}
          onChange={gender =>
            store.edit(map =>
              updatePerson(map, person.id, {
                gender: gender === 'unspecified' ? undefined : gender,
              })
            )
          }
        />
        <BirthdayField personId={person.id} birthday={person.birthday} />
        <PersonTextField person={person} textKey="job" label="Job" />
        <PersonTextField
          person={person}
          textKey="workplace"
          label="Workplace"
        />
        <PersonTextField person={person} textKey="location" label="Location" />
        <PersonTextField
          person={person}
          textKey="note"
          label="Note"
          description="Only for you. It is not shown on the map."
          multiline
        />
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={person.deceased ?? false}
            onChange={event => {
              const deceased = event.target.checked || undefined;
              store.edit(map => updatePerson(map, person.id, { deceased }));
            }}
          />
          This person has died
        </label>
      </div>
      <FamilySection personId={person.id} names={names} />
      <MembershipSection personId={person.id} />
      <DeletePerson person={person} names={names} isCenter={isCenter} />
    </>
  );
}

const mapRef = {
  get current() {
    return window.document.getElementById(MAP_ELEMENT_ID);
  },
};

function DeletePerson({
  person,
  names,
  isCenter,
}: {
  readonly person: Person;
  readonly names: ReadonlyMap<PersonId, PersonName>;
  readonly isCenter: boolean;
}) {
  const store = useEditorStore();
  const document = useEditorState(state => state.document);
  const removed = describeRemoval(document, person.id, names);
  return (
    <Section title="Delete">
      {isCenter ? (
        <p className="text-pretty text-ink-muted">
          The person in the middle cannot be deleted.
        </p>
      ) : (
        <ConfirmDialog
          trigger={
            <Button size="small" className="self-start text-danger">
              Delete this person
            </Button>
          }
          title={`Delete ${names.get(person.id)?.distinct ?? person.name}?`}
          description={
            <>
              {removed.length > 0 && (
                <>
                  This also removes:
                  <span className="my-2 block">
                    {removed.map(part => (
                      <span key={part} className="block">
                        – {part}
                      </span>
                    ))}
                  </span>
                </>
              )}
              You can undo this.
            </>
          }
          confirmLabel="Delete"
          focusAfterConfirm={mapRef}
          onConfirmed={() => store.edit(map => removePerson(map, person.id))}
        />
      )}
    </Section>
  );
}
