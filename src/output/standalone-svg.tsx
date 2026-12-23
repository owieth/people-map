// The markup is needed at once, and the element never joins the page.
// react-doctor-disable-next-line react-doctor/no-flush-sync
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MapSvg, type PhotoUrls } from '@/map-view';
import { type Drawing, getPaperArea } from './drawing';

export interface StandaloneSvgOptions {
  readonly drawing: Pick<Drawing, 'layout' | 'title'>;
  /** Data URLs. */
  readonly photos: PhotoUrls;
  readonly fontStyles: string;
  readonly width: number;
  readonly height: number;
}

/** The map as an SVG file that needs nothing from outside. */
export function createStandaloneSvg({
  drawing: { layout, title },
  photos,
  fontStyles,
  width,
  height,
}: StandaloneSvgOptions): string {
  const container = document.createElement('div');
  const root = createRoot(container);
  flushSync(() =>
    root.render(
      <MapSvg
        layout={layout}
        photos={photos}
        title={title}
        area={getPaperArea(layout)}
        theme="print"
        width={width}
        height={height}
      >
        <style>{fontStyles}</style>
      </MapSvg>
    )
  );
  const svg = container.firstElementChild;
  if (!svg) throw new Error('The map was not drawn.');
  const markup = new XMLSerializer().serializeToString(svg);
  root.unmount();
  return removeInvalidCharacters(markup);
}

/** Pasted text can hold characters that HTML accepts and XML does not. */
export function removeInvalidCharacters(markup: string): string {
  return markup.replace(
    /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu,
    ''
  );
}
