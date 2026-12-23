import { ModelError } from '../errors';
import { nextOrder } from '../order';
import { assertRules } from '../rules';
import { personSchema } from '../schema';
import type { MapDocument, Person, PersonId } from '../types';
import { assertExists, validate } from './validate';

export type NewPerson = Omit<Person, 'order'>;

/** `undefined` or an empty text clears an optional field. */
export type PersonChanges = Partial<Omit<Person, 'id' | 'order'>>;

export function addPerson(
  document: MapDocument,
  person: NewPerson
): MapDocument {
  const added = validate(personSchema, {
    ...person,
    order: nextOrder(document.people),
  });
  return assertRules({ ...document, people: [...document.people, added] });
}

export function updatePerson(
  document: MapDocument,
  personId: PersonId,
  changes: PersonChanges
): MapDocument {
  assertExists(document.people, personId, 'person');
  return {
    ...document,
    people: document.people.map(person =>
      person.id === personId
        ? validate(personSchema, {
            ...person,
            ...changes,
            id: person.id,
            order: person.order,
          })
        : person
    ),
  };
}

/** Also removes the person's links and memberships. */
export function removePerson(
  document: MapDocument,
  personId: PersonId
): MapDocument {
  assertExists(document.people, personId, 'person');
  if (personId === document.centerPersonId) {
    throw new ModelError(
      'center-person',
      'The person in the middle cannot be removed.'
    );
  }
  return {
    ...document,
    people: document.people.filter(person => person.id !== personId),
    parentLinks: document.parentLinks.filter(
      link => link.parentId !== personId && link.childId !== personId
    ),
    partnerLinks: document.partnerLinks.filter(
      link => !link.personIds.includes(personId)
    ),
    siblingLinks: document.siblingLinks.filter(
      link => !link.personIds.includes(personId)
    ),
    memberships: document.memberships.filter(
      membership => membership.personId !== personId
    ),
  };
}
