import { useEffect, useRef } from 'react';
import { useActions } from '../app/game.ts';

const SOUNDS = ['lamp1', 'lamp2', 'lamp3'] as const;

/**
 * Spielt den Lampenton, wenn die Zahl der leuchtenden Lampen steigt. `undefined`: keine Lampen zu sehen; was beim Erscheinen schon leuchtet,
 * klingt nicht.
 */
export function useLampSound(lamps: number | undefined) {
  const { sfx } = useActions();
  const before = useRef(lamps);
  useEffect(() => {
    const was = before.current;
    before.current = lamps;
    if (lamps !== undefined && was !== undefined && lamps > was) sfx(SOUNDS[lamps - 1]!);
  }, [lamps, sfx]);
}
