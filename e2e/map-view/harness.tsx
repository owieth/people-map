import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { LayoutResult } from '@/layout';
import { EXAMPLE_LAYOUT } from '@/layout/example-layout';
import { MapAnchor, MapSvg, MapView, type PhotoUrls } from '@/map-view';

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

const photos: PhotoUrls = new Map([['photo', PHOTO]]);
const layout: LayoutResult = {
  ...EXAMPLE_LAYOUT,
  cards: EXAMPLE_LAYOUT.cards.map(card =>
    card.isDeceased || card.isCenter
      ? { ...card, portrait: { ...card.portrait, photoId: 'photo' } }
      : card
  ),
};

function Screen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [firstCard] = layout.cards;
  return (
    <div className="absolute inset-0">
      <MapView
        layout={layout}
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
const theme = new URLSearchParams(window.location.search).get('still');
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
