import { useEffect } from 'react';
import type { KeyPress } from '../../domain/typing.ts';
import { useActions } from '../app/game.ts';

/** Spielt zu jedem neuen Anschlag den Tastenton (richtig; die Leertaste klingt tiefer) oder den Fehlerton (falsch) */
export function usePressSound(press: KeyPress | null) {
  const { sfx } = useActions();
  const n = press?.n;
  const ok = press?.ok;
  const space = press?.ch === ' ';
  useEffect(() => {
    if (n) sfx(ok ? (space ? 'space' : 'key') : 'error');
  }, [n, ok, space, sfx]);
}
