import { memo, useId, type ReactNode, type SVGProps } from 'react';
import type {
  CardLayout,
  ClusterLayout,
  ConnectorLayout,
  LayoutResult,
  Rect,
  TextLine,
} from '@/layout';
import type { PhotoId } from '@/model';
import { describeCard } from './card-label';
import { connectorPath, mourningBandPath } from './shapes';
import { MAP_THEMES, type MapTheme, type MapThemeName } from './theme';

const FONT_FAMILIES = {
  sans: "mapSans, 'Source Sans 3', sans-serif",
  serif: "mapSerif, 'Source Serif 4', serif",
} as const;

const NO_PHOTOS: PhotoUrls = new Map();

export type PhotoUrls = ReadonlyMap<PhotoId, string>;

/** Extra attributes and handlers for a card's button or image element. Keep it stable between renders. */
export type GetCardProps = (card: CardLayout) => SVGProps<SVGGElement>;

interface MapContentProps {
  layout: LayoutResult;
  photos?: PhotoUrls;
  theme?: MapThemeName;
  getCardProps?: GetCardProps;
}

export interface MapSvgProps
  extends MapContentProps, Omit<SVGProps<SVGSVGElement>, 'viewBox'> {
  /** The accessible name of the whole map. */
  title: string;
  /** The part of the layout to show, in points. The whole page by default. */
  area?: Rect;
  /** Drawn on top of the map. For the screen only; print and export leave it out. */
  children?: ReactNode;
}

/**
 * The one drawing of the map, for screen, print and PNG. It needs nothing from
 * the page around it except the two fonts, and also renders without a browser.
 */
export function MapSvg({
  layout,
  photos,
  theme,
  getCardProps,
  title,
  area = { x: 0, y: 0, width: layout.page.width, height: layout.page.height },
  children,
  ...svgProps
}: MapSvgProps) {
  const { background } = MAP_THEMES[theme ?? 'screen'];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      role="group"
      aria-label={title}
      {...svgProps}
      viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`}
    >
      {background !== 'none' && (
        <rect
          x={area.x}
          y={area.y}
          width={area.width}
          height={area.height}
          fill={background}
        />
      )}
      <MapContent
        layout={layout}
        photos={photos}
        theme={theme}
        getCardProps={getCardProps}
      />
      {children}
    </svg>
  );
}

/** Memoised, so that moving the visible area does not draw every card again. */
const MapContent = memo(function MapContent({
  layout,
  photos = NO_PHOTOS,
  theme: themeName = 'screen',
  getCardProps,
}: MapContentProps) {
  const theme = MAP_THEMES[themeName];
  const photoClipId = `${useId()}-photo`;
  const clusterOf = new Map(
    layout.clusters.flatMap(cluster =>
      cluster.personIds.map(personId => [personId, cluster] as const)
    )
  );
  return (
    <g textRendering="geometricPrecision">
      <defs>
        <clipPath id={photoClipId} clipPathUnits="objectBoundingBox">
          <circle cx={0.5} cy={0.5} r={0.5} />
        </clipPath>
      </defs>
      {theme.pageEdge !== 'none' && (
        <rect
          width={layout.page.width}
          height={layout.page.height}
          fill="none"
          stroke={theme.pageEdge}
          strokeWidth={0.5}
        />
      )}
      {layout.clusters.map(cluster => (
        <Cluster key={cluster.id} cluster={cluster} theme={theme} />
      ))}
      {layout.connectors.map(connector => (
        <Connector key={connector.id} connector={connector} theme={theme} />
      ))}
      {layout.cards.map(card => {
        const cluster = clusterOf.get(card.personId);
        const { photoId } = card.portrait;
        return (
          <g key={card.personId} data-person-id={card.personId}>
            <g
              role="img"
              aria-label={describeCard(card, cluster)}
              {...getCardProps?.(card)}
            >
              <CardSurface
                card={card}
                edge={cluster ? theme.clusterCardEdge : theme.cardEdge}
                theme={theme}
              />
            </g>
            {/* The label above already says all of this, in full. */}
            <g aria-hidden pointerEvents="none">
              <PortraitImage
                card={card}
                photoUrl={photoId && photos.get(photoId)}
                photoClipId={photoClipId}
                theme={theme}
              />
              {card.lines.map(line => (
                <Text
                  key={`${line.role}:${line.baseline}`}
                  line={line}
                  theme={theme}
                />
              ))}
            </g>
          </g>
        );
      })}
    </g>
  );
});

function Cluster({
  cluster,
  theme,
}: {
  cluster: ClusterLayout;
  theme: MapTheme;
}) {
  return (
    <g>
      <rect
        {...cluster.rect}
        rx={8}
        fill="none"
        stroke={theme.clusterEdge}
        strokeWidth={0.5}
      />
      <Text line={cluster.title} theme={theme} />
    </g>
  );
}

function Connector({
  connector,
  theme,
}: {
  connector: ConnectorLayout;
  theme: MapTheme;
}) {
  return (
    <path
      d={connectorPath(connector.segments)}
      fill="none"
      stroke={theme.connector}
      strokeWidth={0.75}
      strokeLinejoin="round"
      strokeDasharray={connector.stroke === 'dashed' ? '3 2.5' : undefined}
    />
  );
}

function CardSurface({
  card,
  edge,
  theme,
}: {
  card: CardLayout;
  edge: string;
  theme: MapTheme;
}) {
  return (
    <rect
      {...card.rect}
      rx={5}
      fill={theme.cardFill}
      // Without a fill the inside would not react to the pointer.
      pointerEvents="all"
      stroke={card.isCenter ? theme.centerEdge : edge}
      strokeWidth={card.isCenter ? 1 : 0.5}
    />
  );
}

function PortraitImage({
  card: { portrait, isCenter, isDeceased },
  photoUrl,
  photoClipId,
  theme,
}: {
  card: CardLayout;
  photoUrl: string | undefined;
  photoClipId: string;
  theme: MapTheme;
}) {
  const { cx, cy, radius } = portrait;
  const edgeWidth = isCenter ? 1 : 0.6;
  const edgeRadius = radius - edgeWidth / 2;
  // A narrow gap between photo and edge, like the mat of a framed picture.
  const photoRadius = edgeRadius - Math.max(1, radius * 0.06);
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r={edgeRadius}
        fill={photoUrl ? 'none' : theme.portraitFill}
        stroke={isCenter ? theme.centerEdge : theme.portraitEdge}
        strokeWidth={edgeWidth}
      />
      {photoUrl ? (
        <image
          href={photoUrl}
          x={cx - photoRadius}
          y={cy - photoRadius}
          width={photoRadius * 2}
          height={photoRadius * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${photoClipId})`}
        />
      ) : (
        <Text line={portrait.initials} theme={theme} />
      )}
      {isDeceased && (
        <path
          d={mourningBandPath(portrait, photoRadius)}
          fill={theme.mourningBand}
          stroke={theme.mourningBandEdge}
          strokeWidth={0.6}
        />
      )}
    </>
  );
}

/**
 * Chromium on Linux rounds the width of small letters to whole pixels. Drawing
 * them large and scaling down gives the same widths in every browser.
 */
const TEXT_SCALE = 10;

function Text({ line, theme }: { line: TextLine; theme: MapTheme }) {
  return (
    <text
      transform={`scale(${1 / TEXT_SCALE})`}
      x={line.x * TEXT_SCALE}
      y={line.baseline * TEXT_SCALE}
      textAnchor={line.anchor}
      fontFamily={FONT_FAMILIES[line.style.family]}
      fontSize={line.style.size * TEXT_SCALE}
      fontWeight={line.style.weight}
      fill={theme.text[line.role]}
    >
      {line.text}
    </text>
  );
}
