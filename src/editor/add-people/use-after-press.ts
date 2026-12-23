import { useEffect, useRef } from 'react';

/**
 * Runs an action now or, while a mouse button or finger is down, at the click
 * that follows. It runs before anything handles that click, and by then the page
 * can move without the click landing somewhere else.
 */
export function useAfterPress(): (action: () => void) => void {
  const isPressed = useRef(false);
  const waiting = useRef<(() => void) | null>(null);

  useEffect(() => {
    const press = () => {
      isPressed.current = true;
    };
    const finish = () => {
      isPressed.current = false;
      const action = waiting.current;
      waiting.current = null;
      action?.();
    };
    // The click comes right after the release; a drag has none.
    const release = () => setTimeout(finish);
    const listeners = [
      ['mousedown', press],
      ['click', finish],
      ['mouseup', release],
      ['dragend', finish],
      ['contextmenu', finish],
      ['keydown', finish],
    ] as const;
    for (const [type, listener] of listeners)
      window.addEventListener(type, listener, { capture: true });
    return () => {
      for (const [type, listener] of listeners)
        window.removeEventListener(type, listener, { capture: true });
    };
  }, []);

  return action => {
    if (isPressed.current) waiting.current = action;
    else action();
  };
}
