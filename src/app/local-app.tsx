'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { use } from 'react';
import { browser } from 'react-dom';
import { StartScreen } from '@/start';
import { OpenMap } from './open-map';

/** The maps are in the browser's own storage, so there is nothing to prerender. */
export function LocalApp() {
  use(browser('Maps are stored in the browser.'));
  const router = useRouter();
  const mapId = useSearchParams().get('map');
  if (mapId) return <OpenMap key={mapId} mapId={mapId} />;
  return <StartScreen onOpenMap={id => router.push(`/?map=${id}`)} />;
}
