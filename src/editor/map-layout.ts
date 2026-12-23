import { useDeferredValue, useState } from 'react';
import { type LayoutResult, layoutMap, textMeasurer } from '@/layout';
import type { MapDocument } from '@/model';
import { deriveRelationshipLabels } from '@/relationships';
import { useEditorState } from './editor-context';

const layouts = new WeakMap<MapDocument, LayoutResult>();

/** The map view, the notices and print share one layout per document. */
export function layoutDocument(document: MapDocument): LayoutResult {
  const layout =
    layouts.get(document) ??
    layoutMap({
      document,
      labels: deriveRelationshipLabels(document),
      measurer: textMeasurer,
    });
  layouts.set(document, layout);
  return layout;
}

/** What the layout reads. The title and the revision move nothing. */
const LAYOUT_FIELDS = [
  'centerPersonId',
  'page',
  'people',
  'parentLinks',
  'partnerLinks',
  'siblingLinks',
  'groups',
  'memberships',
] as const satisfies readonly (keyof MapDocument)[];

/** Deferred, so typed text appears before a large map is laid out again. */
export function useLayout(): LayoutResult {
  const latest = useDeferredValue(useEditorState(state => state.document));
  const [document, setDocument] = useState(latest);
  if (LAYOUT_FIELDS.some(field => document[field] !== latest[field]))
    setDocument(latest);
  return layoutDocument(document);
}
