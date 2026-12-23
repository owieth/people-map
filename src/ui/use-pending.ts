'use client';

import { useEffect, useRef, useState } from 'react';

type Work = (isMounted: () => boolean) => Promise<void>;

/**
 * Runs one asynchronous action at a time and ignores further calls until it ends.
 * It holds back no navigation, unlike a transition, so ask `isMounted` before
 * acting on a view the user may have left.
 */
export function usePending(): readonly [boolean, (work: Work) => void] {
  const [isPending, setIsPending] = useState(false);
  const isRunning = useRef(false);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  async function run(work: Work) {
    if (isRunning.current) return;
    isRunning.current = true;
    setIsPending(true);
    try {
      await work(() => isMounted.current);
    } finally {
      isRunning.current = false;
      setIsPending(false);
    }
  }

  return [isPending, work => void run(work)];
}
