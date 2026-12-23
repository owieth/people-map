'use client';

import type { CardLayout, LayoutResult, Point } from '@/layout';
import { MapAnchor, type MapAnchorAlignment, useMapViewport } from '@/map-view';
import type { PersonId } from '@/model';
import { useEditorState } from '../editor-context';
import { AddButton } from './add-button';
import { type Relation, relationsToAdd } from './add-person';
import { NameForm } from './name-form';
import { nameOf, placeOf, RELATION_NAMES, type Target } from './target';
import { type AddPeople, useAddPeople } from './use-add-people';

/** In screen pixels: from here the buttons fit around a card, then their text. */
const MIN_CARD_WIDTH = 96;
const MIN_CARD_WIDTH_WITH_TEXT = 170;

/** The "+" buttons on the map, and the input that opens in their place. */
export function AddPeopleOverlay({
  layout,
}: {
  readonly layout: LayoutResult;
}) {
  const adding = useAddPeople();
  const { target } = adding;
  const map = useEditorState(state => state.document);
  const selection = useEditorState(state => state.selection);
  const { scale } = useMapViewport();

  const selectedId =
    selection?.kind === 'person' ? selection.personId : map.centerPersonId;
  const personId = target?.kind === 'relative' ? target.personId : selectedId;
  const card = findFamilyCard(layout, personId);
  const isDocked =
    target?.kind === 'relative'
      ? target.isDocked
      : !card || card.rect.width * scale < MIN_CARD_WIDTH;
  // The layout can still show someone who was just removed.
  const isOnMap = map.people.some(({ id }) => id === personId);
  const relations = card && isOnMap ? relationsToAdd(map, personId) : [];

  return (
    <>
      <p role="status" className="sr-only">
        {adding.message}
      </p>
      {/* On small screens there is no room around the card. */}
      <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-start gap-3 *:pointer-events-auto">
        {card &&
          isDocked &&
          relations.map(relation => (
            <div key={relation}>
              <AddRelative
                adding={adding}
                card={card}
                relation={relation}
                isDocked
              />
            </div>
          ))}
        <div>
          <AddHere
            adding={adding}
            target={{ kind: 'group' }}
            text="Group"
            label="Add group"
          />
        </div>
      </div>
      {card && !isDocked && (
        <AddAroundCard
          adding={adding}
          card={card}
          relations={relations}
          isAlone={layout.cards.length === 1}
        />
      )}
      {layout.clusters.map(
        ({ groupId, name, rect }) =>
          groupId !== undefined && (
            <MapAnchor
              key={groupId}
              at={{ x: rect.x + rect.width, y: rect.y }}
              align="above"
              className="focus-within:z-10"
            >
              <AddHere
                adding={adding}
                target={{ kind: 'member', groupId, isNewGroup: false }}
                text="Person"
                label={`Add person to ${name}`}
                showsText={false}
              />
            </MapAnchor>
          )
      )}
    </>
  );
}

/** Relatives of friends have no place on the map, so friends get no buttons. */
function findFamilyCard(
  { cards, clusters }: LayoutResult,
  personId: PersonId
): CardLayout | undefined {
  const cluster = clusters.find(entry => entry.personIds.includes(personId));
  if (cluster && cluster.kind !== 'more-family') return undefined;
  return cards.find(entry => entry.personId === personId);
}

/**
 * The input opens on the side where nobody is added, so it hides neither the
 * person nor the new relatives.
 */
function AddAroundCard({
  adding,
  card,
  relations,
  isAlone,
}: {
  readonly adding: AddPeople;
  readonly card: CardLayout;
  readonly relations: readonly Relation[];
  readonly isAlone: boolean;
}) {
  const { scale } = useMapViewport();
  const { target } = adding;
  const open = target?.kind === 'relative' ? target.relation : undefined;
  const { x, y, width, height } = card.rect;
  const isAbove = open === 'child';
  return (
    <>
      {relations
        .filter(relation => !isCovered(relation, open))
        .map(relation => {
          const { at, outside } = placeButton(card, relation, isAlone);
          return (
            <MapAnchor
              key={relation}
              at={at}
              align={isAlone || relation === 'child' ? outside : 'center'}
              className="focus-within:z-10"
            >
              <AddRelative
                adding={adding}
                card={card}
                relation={relation}
                isDocked={false}
                showsText={isAlone || width * scale >= MIN_CARD_WIDTH_WITH_TEXT}
              />
            </MapAnchor>
          );
        })}
      {open && (
        <MapAnchor
          key={`input ${open}`}
          at={{ x: x + width / 2, y: isAbove ? y : y + height }}
          align={isAbove ? 'above' : 'below'}
          className="z-10 py-2"
        >
          <AddRelative
            adding={adding}
            card={card}
            relation={open}
            isDocked={false}
          />
        </MapAnchor>
      )}
    </>
  );
}

/** By the input, which also takes the place of the button that opened it. */
function isCovered(relation: Relation, open: Relation | undefined): boolean {
  if (open === undefined) return false;
  const isParent = relation === 'father' || relation === 'mother';
  return (
    relation === open || (open === 'child' ? isParent : relation === 'child')
  );
}

function placeButton(
  { rect, portrait }: CardLayout,
  relation: Relation,
  isAlone: boolean
): { readonly at: Point; readonly outside: MapAnchorAlignment } {
  const right = rect.x + rect.width;
  // The corners leave room for text, but are close to the buttons on the sides.
  const inset = isAlone ? 0 : rect.width / 4;
  switch (relation) {
    case 'father':
      return { at: { x: rect.x + inset, y: rect.y }, outside: 'above' };
    case 'mother':
      return { at: { x: right - inset, y: rect.y }, outside: 'above' };
    case 'sibling':
      return { at: { x: rect.x, y: portrait.cy }, outside: 'before' };
    case 'partner':
      return { at: { x: right, y: portrait.cy }, outside: 'after' };
    case 'child':
      return {
        at: { x: rect.x + rect.width / 2, y: rect.y + rect.height },
        outside: 'below',
      };
  }
}

function AddRelative({
  adding,
  card: { personId, name },
  relation,
  isDocked,
  showsText,
}: {
  readonly adding: AddPeople;
  readonly card: CardLayout;
  readonly relation: Relation;
  readonly isDocked: boolean;
  readonly showsText?: boolean;
}) {
  return (
    <AddHere
      adding={adding}
      target={{ kind: 'relative', personId, relation, isDocked }}
      text={RELATION_NAMES[relation]}
      label={`Add ${relation} of ${name}`}
      showsText={showsText}
    />
  );
}

/** A button, or the input it has opened. */
function AddHere({
  adding,
  target,
  text,
  label,
  showsText = true,
}: {
  readonly adding: AddPeople;
  readonly target: Target;
  readonly text: string;
  readonly label: string;
  readonly showsText?: boolean;
}) {
  const map = useEditorState(state => state.document);
  const place = placeOf(target);
  if (adding.target && placeOf(adding.target) === place) {
    return (
      <NameForm
        label={nameOf(adding.target, map)}
        placeholder={
          adding.target.kind === 'group' ? 'Name of the group' : 'Name'
        }
        name={adding.draft}
        error={adding.error}
        onNameChange={adding.type}
        onSubmit={adding.submit}
        onCancel={adding.cancel}
        onLeave={adding.leave}
      />
    );
  }
  return (
    <AddButton
      text={text}
      label={label}
      showsText={showsText}
      takesFocus={adding.returnTo === place}
      onBlur={adding.forgetReturn}
      onClick={() => adding.switchTo(target)}
    />
  );
}
