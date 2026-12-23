import type { ParentLinkType, PartnerLinkType } from '@/model';
import type { RelationKind } from './family-links';

export const PARENT_TYPE_OPTIONS: readonly {
  readonly value: ParentLinkType;
  readonly label: string;
}[] = [
  { value: 'biological', label: 'Biological' },
  { value: 'adoptive', label: 'Adoptive' },
  { value: 'step', label: 'Step' },
  { value: 'unknown', label: 'Not known' },
];

export const PARTNER_TYPE_OPTIONS: readonly {
  readonly value: PartnerLinkType;
  readonly label: string;
}[] = [
  { value: 'partner', label: 'Partners' },
  { value: 'married', label: 'Married' },
  { value: 'separated', label: 'Separated' },
  { value: 'divorced', label: 'Divorced' },
  { value: 'widowed', label: 'Widowed' },
];

export const RELATION_OPTIONS: readonly {
  readonly value: RelationKind;
  readonly label: string;
}[] = [
  { value: 'parent', label: 'Parent' },
  { value: 'child', label: 'Child' },
  { value: 'partner', label: 'Partner' },
  { value: 'sibling', label: 'Sibling' },
];
