'use client';

import { X } from 'lucide-react';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import {
  createFamilyIndex,
  type MapDocument,
  type ParentLinkType,
  type PartnerLinkType,
  type PersonId,
  removeParentLink,
  removePartnerLink,
  updateParentLink,
  updatePartnerLink,
} from '@/model';
import { Button, ErrorText, SelectField } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import {
  addRelation,
  explainRejectedLink,
  leaveSiblings,
  type NewRelation,
  type RelationKind,
} from './family-links';
import {
  PARENT_TYPE_OPTIONS,
  PARTNER_TYPE_OPTIONS,
  RELATION_OPTIONS,
} from './link-types';
import type { PersonName } from './person-names';
import { PersonPicker } from './person-picker';
import { Section } from './section';

type Names = ReadonlyMap<PersonId, PersonName>;

interface FamilySectionProps {
  readonly personId: PersonId;
  readonly names: Names;
}

export function FamilySection({ personId, names }: FamilySectionProps) {
  return (
    <Section title="Family">
      <FamilyLinks personId={personId} names={names} />
      <AddLinkForm personId={personId} names={names} />
    </Section>
  );
}

function LinkRow({
  name,
  removeLabel,
  onRemove,
  children,
}: {
  readonly name: PersonName | undefined;
  readonly removeLabel?: string;
  readonly onRemove?: () => void;
  readonly children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1 wrap-anywhere">
        {name?.name}
        <span className="block text-sm text-ink-muted">{name?.hint}</span>
      </div>
      {children}
      {onRemove && (
        <Button
          variant="quiet"
          size="icon"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <X aria-hidden className="size-4" />
        </Button>
      )}
    </li>
  );
}

function LinkList({
  title,
  children,
}: {
  readonly title: string;
  readonly children: readonly ReactNode[];
}) {
  if (children.length === 0) return null;
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="mt-1 flex flex-col gap-2">{children}</ul>
    </div>
  );
}

function FamilyLinks({ personId, names }: FamilySectionProps) {
  const store = useEditorStore();
  const document = useEditorState(state => state.document);
  const listRef = useRef<HTMLDivElement>(null);
  const family = createFamilyIndex(document);
  const parents = family.parentsOf(personId);
  const children = family.childrenOf(personId);
  const partners = family.partnersOf(personId);
  const siblings = family.siblingsOf(personId);
  const linkedSiblings = new Set(
    family.linkedSiblingsOf(personId).map(person => person.id)
  );
  const fullName = (id: PersonId) => names.get(id)?.full ?? '';

  function remove(change: Parameters<typeof store.edit>[0]) {
    store.edit(change);
    // The button is gone with its row.
    listRef.current?.focus();
  }

  const parentLinkRow = ({
    person,
    link,
  }: (typeof parents)[number]): ReactNode => (
    <LinkRow
      key={link.id}
      name={names.get(person.id)}
      removeLabel={`Remove the link to ${fullName(person.id)}`}
      onRemove={() => remove(map => removeParentLink(map, link.id))}
    >
      <SelectField<ParentLinkType>
        label={`Kind of link to ${fullName(person.id)}`}
        labelClassName="sr-only"
        className="w-32"
        value={link.type}
        options={PARENT_TYPE_OPTIONS}
        onChange={type =>
          store.edit(map => updateParentLink(map, link.id, type))
        }
      />
    </LinkRow>
  );

  const isEmpty =
    parents.length + children.length + partners.length + siblings.length === 0;
  return (
    <div
      ref={listRef}
      tabIndex={-1}
      role="group"
      aria-label="Family links"
      className="flex flex-col gap-4 focus:outline-none"
    >
      {isEmpty && <p className="text-ink-muted">No family links yet.</p>}
      <LinkList title="Parents">{parents.map(parentLinkRow)}</LinkList>
      <LinkList title="Partners">
        {partners.map(({ person, link }) => (
          <LinkRow
            key={link.id}
            name={names.get(person.id)}
            removeLabel={`Remove the link to ${fullName(person.id)}`}
            onRemove={() => remove(map => removePartnerLink(map, link.id))}
          >
            <SelectField<PartnerLinkType>
              label={`Kind of link to ${fullName(person.id)}`}
              labelClassName="sr-only"
              className="w-32"
              value={link.type}
              options={PARTNER_TYPE_OPTIONS}
              onChange={type =>
                store.edit(map => updatePartnerLink(map, link.id, type))
              }
            />
          </LinkRow>
        ))}
      </LinkList>
      <LinkList title="Siblings">
        {siblings.map(({ person, sharedParentIds }) => (
          <LinkRow
            key={person.id}
            name={names.get(person.id)}
            removeLabel={`Remove ${fullName(person.id)} from the siblings`}
            onRemove={
              linkedSiblings.has(person.id)
                ? () => remove(map => leaveSiblings(map, person.id))
                : undefined
            }
          >
            {sharedParentIds.length > 0 && (
              <span className="text-sm text-ink-muted">
                {sharedParentIds.length === 1
                  ? 'Shares a parent'
                  : 'Shares parents'}
              </span>
            )}
          </LinkRow>
        ))}
      </LinkList>
      <LinkList title="Children">{children.map(parentLinkRow)}</LinkList>
    </div>
  );
}

function AddLinkForm({ personId, names }: FamilySectionProps) {
  const store = useEditorStore();
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<RelationKind>('parent');
  const [parentType, setParentType] = useState<ParentLinkType>('biological');
  const [partnerType, setPartnerType] = useState<PartnerLinkType>('partner');
  const [otherId, setOtherId] = useState<PersonId | null>(null);
  const document = useEditorState(state => state.document);
  const [rejection, setRejection] = useState<{
    readonly text: string;
    readonly document: MapDocument;
  }>();
  // Out of date as soon as the map changes.
  const problem = rejection?.document === document ? rejection.text : undefined;
  const others = [...names.values()].filter(({ id }) => id !== personId);
  const other = otherId === null ? undefined : names.get(otherId);

  function newRelation(): NewRelation {
    if (kind === 'partner') return { kind, type: partnerType };
    if (kind === 'sibling') return { kind };
    return { kind, type: parentType };
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!other) {
      setRejection({ text: 'Choose a person first.', document });
      formRef.current?.querySelector('input')?.focus();
      return;
    }
    const error = store.edit(map =>
      addRelation(map, personId, other.id, newRelation())
    );
    if (error) {
      const person = names.get(personId)?.distinct ?? '';
      const text = explainRejectedLink(error, kind, person, other.distinct);
      setRejection({ text, document });
      return;
    }
    setRejection(undefined);
    setOtherId(null);
  }

  if (others.length === 0) {
    return (
      <p className="text-sm text-pretty text-ink-muted">
        Add another person to the map to link them here.
      </p>
    );
  }
  return (
    <form
      ref={formRef}
      onSubmit={add}
      aria-label="Add a family link"
      className="flex flex-col gap-3 rounded-md border border-line p-3"
    >
      <PersonPicker
        label="Link to someone on the map"
        people={others}
        value={other ?? null}
        onChange={person => {
          setOtherId(person?.id ?? null);
          setRejection(undefined);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          label="They are the"
          value={kind}
          options={RELATION_OPTIONS}
          onChange={next => {
            setKind(next);
            setRejection(undefined);
          }}
        />
        {(kind === 'parent' || kind === 'child') && (
          <SelectField
            label="Kind"
            value={parentType}
            options={PARENT_TYPE_OPTIONS}
            onChange={setParentType}
          />
        )}
        {kind === 'partner' && (
          <SelectField
            label="Kind"
            value={partnerType}
            options={PARTNER_TYPE_OPTIONS}
            onChange={setPartnerType}
          />
        )}
      </div>
      <ErrorText>{problem}</ErrorText>
      <Button type="submit" size="small" className="self-start">
        Add link
      </Button>
    </form>
  );
}
