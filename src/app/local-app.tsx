'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { use, useEffect } from 'react';
import { browser } from 'react-dom';
import { EditorScreen } from '@/editor';
import { ignoreStrayFileDrops } from '@/photos';
import { StartScreen } from '@/start';

/** The maps are in the browser's own storage, so there is nothing to prerender. */
export function LocalApp() {
  use(browser('Maps are stored in the browser.'));
  const router = useRouter();
  const mapId = useSearchParams().get('map');
  useEffect(ignoreStrayFileDrops, []);
  if (mapId)
    return <EditorScreen mapId={mapId} onLeave={() => router.push('/')} />;
  return <StartScreen onOpenMap={id => router.push(`/?map=${id}`)} />;
}
