import type {
  DetailKey,
  GroupId,
  LinkId,
  MapDocument,
  Orientation,
  PageSettings,
  Paper,
  PersonId,
  PhotoId,
} from '@/model';
import type { RelationshipLabels } from '@/relationships';

/**
 * Every length is in points (1/72 inch), measured from the top left corner of
 * the page, with y pointing down.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect extends Point {
  readonly width: number;
  readonly height: number;
}

export interface Page {
  readonly paper: Paper;
  readonly orientation: Orientation;
  readonly width: number;
  readonly height: number;
  /** Kept free on every side, because printers cannot reach the edge. */
  readonly margin: number;
}

export interface TextStyle {
  /** `serif` exists only in weight 600. */
  readonly family: 'sans' | 'serif';
  readonly weight: 400 | 600;
  readonly size: number;
}

/** Must give the same answer in Node and in every browser, so it never uses the DOM. */
export interface TextMeasurer {
  width(text: string, style: TextStyle): number;
  /** Height above the baseline. */
  ascent(style: TextStyle): number;
  /** Depth below the baseline, as a positive number. */
  descent(style: TextStyle): number;
}

export type TextRole =
  'name' | 'relationship' | DetailKey | 'cluster-title' | 'initials';

/** One line, already wrapped or shortened to fit. */
export interface TextLine {
  readonly role: TextRole;
  readonly text: string;
  /** Where `anchor` sits on the baseline. */
  readonly x: number;
  readonly baseline: number;
  readonly anchor: 'start' | 'middle' | 'end';
  readonly style: TextStyle;
}

export interface Portrait {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  /** Without a photo, or while it loads, draw the initials. */
  readonly photoId?: PhotoId;
  readonly initials: TextLine;
}

export interface CardLayout {
  readonly personId: PersonId;
  /** The full name and relationship, for screen readers; `lines` may be shortened. */
  readonly name: string;
  readonly relationship?: string;
  readonly rect: Rect;
  readonly isCenter: boolean;
  /** Mark this inside the portrait circle; the text lines leave no room for it. */
  readonly isDeceased: boolean;
  readonly portrait: Portrait;
  /** Name, relationship and visible details, from top to bottom. */
  readonly lines: readonly TextLine[];
}

/** Horizontal or vertical. */
export interface Segment {
  readonly from: Point;
  readonly to: Point;
}

export interface ConnectorLayout {
  /** Unique within the layout and stable between runs. */
  readonly id: string;
  readonly kind: 'parent' | 'partner' | 'sibling';
  /**
   * The links this connector stands for; children of a couple can share one.
   * Links that need a different stroke never share a connector.
   */
  readonly linkIds: readonly LinkId[];
  /** Dashed for step-parents and for separated or divorced partners. */
  readonly stroke: 'solid' | 'dashed';
  readonly segments: readonly Segment[];
}

/** A labelled block of cards. Its members' cards lie inside `rect`. */
export interface ClusterLayout {
  /** Unique within the layout and stable between runs. */
  readonly id: string;
  readonly kind: 'group' | 'more-family' | 'others';
  /** Set when `kind` is `group`. */
  readonly groupId?: GroupId;
  /** The full name; `title` may be shortened. */
  readonly name: string;
  readonly rect: Rect;
  readonly title: TextLine;
  readonly personIds: readonly PersonId[];
}

export type FitSuggestion =
  'use-landscape' | 'use-portrait' | 'use-a3' | 'hide-details';

/** `suggestions` holds only what could still help, most useful first. */
export type LayoutWarning =
  | {
      /** Even at the smallest size the map is larger than the page. */
      readonly code: 'does-not-fit';
      readonly suggestions: readonly FitSuggestion[];
    }
  | {
      /** Some names end with "…", because nothing else made the map fit. */
      readonly code: 'names-cut';
      readonly suggestions: readonly FitSuggestion[];
    }
  | {
      /**
       * These details the user wanted to see were left out to save space. Can
       * appear together with `does-not-fit`.
       */
      readonly code: 'details-dropped';
      readonly details: readonly DetailKey[];
      readonly suggestions: readonly FitSuggestion[];
    };

export interface LayoutResult {
  readonly page: Page;
  /**
   * Encloses all cards, clusters and connectors. Inside the page margins unless
   * there is a `does-not-fit` warning; then it may extend past the page on any
   * side, still without overlaps, so the screen can show everything.
   */
  readonly bounds: Rect;
  /** Never below `MIN_NAME_SIZE`. */
  readonly smallestNameSize: number;
  /** Everyone on the map, exactly once, in reading and keyboard focus order. */
  readonly cards: readonly CardLayout[];
  readonly connectors: readonly ConnectorLayout[];
  readonly clusters: readonly ClusterLayout[];
  readonly warnings: readonly LayoutWarning[];
}

export interface LayoutInput {
  readonly document: MapDocument;
  readonly labels: RelationshipLabels;
  readonly measurer: TextMeasurer;
  /** Defaults to `document.page`; pass another to preview it. */
  readonly page?: PageSettings;
}

/** Pure: the same input gives the same result, whatever the order of the stored lists. */
export type LayoutMap = (input: LayoutInput) => LayoutResult;
