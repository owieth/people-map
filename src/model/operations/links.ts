import { assertRules } from '../rules';
import {
  parentLinkSchema,
  partnerLinkSchema,
  siblingLinkSchema,
} from '../schema';
import type {
  LinkId,
  MapDocument,
  ParentLink,
  ParentLinkType,
  PartnerLink,
  PartnerLinkType,
  SiblingLink,
} from '../types';
import { assertExists, validate } from './validate';

export function addParentLink(
  document: MapDocument,
  link: ParentLink
): MapDocument {
  const added = validate(parentLinkSchema, link);
  return assertRules({
    ...document,
    parentLinks: [...document.parentLinks, added],
  });
}

export function updateParentLink(
  document: MapDocument,
  linkId: LinkId,
  type: ParentLinkType
): MapDocument {
  assertExists(document.parentLinks, linkId, 'parent link');
  return {
    ...document,
    parentLinks: document.parentLinks.map(link =>
      link.id === linkId ? validate(parentLinkSchema, { ...link, type }) : link
    ),
  };
}

export function removeParentLink(
  document: MapDocument,
  linkId: LinkId
): MapDocument {
  assertExists(document.parentLinks, linkId, 'parent link');
  return {
    ...document,
    parentLinks: document.parentLinks.filter(link => link.id !== linkId),
  };
}

export function addPartnerLink(
  document: MapDocument,
  link: PartnerLink
): MapDocument {
  const added = validate(partnerLinkSchema, link);
  return assertRules({
    ...document,
    partnerLinks: [...document.partnerLinks, added],
  });
}

export function updatePartnerLink(
  document: MapDocument,
  linkId: LinkId,
  type: PartnerLinkType
): MapDocument {
  assertExists(document.partnerLinks, linkId, 'partner link');
  return {
    ...document,
    partnerLinks: document.partnerLinks.map(link =>
      link.id === linkId ? validate(partnerLinkSchema, { ...link, type }) : link
    ),
  };
}

export function removePartnerLink(
  document: MapDocument,
  linkId: LinkId
): MapDocument {
  assertExists(document.partnerLinks, linkId, 'partner link');
  return {
    ...document,
    partnerLinks: document.partnerLinks.filter(link => link.id !== linkId),
  };
}

export function addSiblingLink(
  document: MapDocument,
  link: SiblingLink
): MapDocument {
  const added = validate(siblingLinkSchema, link);
  return assertRules({
    ...document,
    siblingLinks: [...document.siblingLinks, added],
  });
}

export function removeSiblingLink(
  document: MapDocument,
  linkId: LinkId
): MapDocument {
  assertExists(document.siblingLinks, linkId, 'sibling link');
  return {
    ...document,
    siblingLinks: document.siblingLinks.filter(link => link.id !== linkId),
  };
}
