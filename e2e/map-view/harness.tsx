import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { layoutMap, textMeasurer, type LayoutResult } from '@/layout';
import { EXAMPLE_LAYOUT } from '@/layout/example-layout';
import { MapAnchor, MapSvg, MapView, type PhotoUrls } from '@/map-view';
import { deriveRelationshipLabels } from '@/relationships';
import { SAMPLE_PHOTO_URLS } from '@/sample';
import { FIXTURES } from '@/sample/fixtures';

export interface HarnessEvents {
  selected: (string | null)[];
  drops: { names: string[]; personId: string | null }[];
}

declare global {
  interface Window {
    harness: HarnessEvents;
  }
}

const PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#8fa89b"/></svg>'
)}`;

const photos: PhotoUrls = new Map([...SAMPLE_PHOTO_URLS, ['photo', PHOTO]]);
const exampleLayout: LayoutResult = {
  ...EXAMPLE_LAYOUT,
  cards: EXAMPLE_LAYOUT.cards.map(card =>
    card.isDeceased || card.isCenter
      ? { ...card, portrait: { ...card.portrait, photoId: 'photo' } }
      : card
  ),
};

const params = new URLSearchParams(window.location.search);
const mapName = params.get('map');
const layout = mapName
  ? layoutFixture(mapName as keyof typeof FIXTURES)
  : exampleLayout;

function layoutFixture(name: keyof typeof FIXTURES): LayoutResult {
  const document = FIXTURES[name];
  return layoutMap({
    document,
    labels: deriveRelationshipLabels(document),
    measurer: textMeasurer,
  });
}

/** As when an edit moves everyone; the friend moves further. */
const movedLayout: LayoutResult = {
  ...layout,
  cards: layout.cards.map(card => {
    const x = card.rect.x + (card.personId === 'friend' ? 80 : 30);
    return { ...card, rect: { ...card.rect, x } };
  }),
};

function Screen() {
  const [isMoved, setIsMoved] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [firstCard] = layout.cards;
  return (
    <div className="absolute inset-0">
      <MapView
        layout={isMoved ? movedLayout : layout}
        photos={photos}
        title="Example map"
        selectedPersonId={selected}
        onSelectPerson={personId => {
          window.harness.selected.push(personId);
          setSelected(personId);
        }}
        onDropFiles={({ files, personId }) =>
          window.harness.drops.push({
            names: files.map(file => file.name),
            personId,
          })
        }
        notice={
          <button type="button" onClick={() => setIsMoved(true)}>
            Move everyone
          </button>
        }
        overlay={
          <MapAnchor at={firstCard.rect}>
            <button type="button">Overlay button</button>
          </MapAnchor>
        }
      />
    </div>
  );
}

window.harness = { selected: [], drops: [] };
const theme = params.get('still');
createRoot(document.getElementById('root') as HTMLElement).render(
  theme === 'screen' || theme === 'print' ? (
    <MapSvg
      layout={layout}
      photos={photos}
      title="Example map"
      theme={theme}
      width={layout.page.width}
      height={layout.page.height}
    />
  ) : (
    <Screen />
  )
);
