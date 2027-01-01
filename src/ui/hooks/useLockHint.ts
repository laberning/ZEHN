// Welche eingerastete Ebene ist dem Kind im Weg? Ohne Verbindung sagen es die letzten Anschläge (`nextLockHint`, auch verworfene Ziffernblock-Anschläge);
// passen sie zu mehreren Ebenen, nennt der Hinweis alle. Mit Verbindung sagt es die Tastatur: eine einrastbare Ebene steht in `lockedLayers` und das erwartete
// Zeichen liegt unter ihr (`lockInTheWay`); der Hinweis kommt sofort, geht sofort, wenn die Ebene gelöst ist, und kommt nie bei einer nur gehaltenen Ebene.

import { useState } from 'react';
import { NO_LOCK_HINT, lockInTheWay, nextLockHint, type LayerLock } from '../../domain/layerLock.ts';
import type { KeyboardLayout } from '../../domain/keyboard.ts';
import type { KeyboardState } from '../../domain/keyboardState.ts';
import { expectedChar, type TypingState } from '../../domain/typing.ts';

/** Die Ebenen, die der Hinweis nennt (keine: kein Hinweis) */
export function useLockHint(typing: TypingState, layout: KeyboardLayout, keyboardState: KeyboardState | null): readonly LayerLock[] {
  const locks = layout.locks;

  // ohne Verbindung (`nextLockHint`); mit Verbindung steht der Hinweis aus den Anschlägen nicht mehr da, gezählt bleibt er bis zur nächsten Runde
  const [shown, setShown] = useState(NO_LOCK_HINT);
  const dropped = { count: typing.recent.length === 0 ? 0 : shown.count, locks: [] };
  const next = keyboardState ? dropped : nextLockHint(shown, locks, typing.recent, typing.mode === 'flow' ? typing.text : undefined);
  if (next !== shown && (next.count !== shown.count || next.locks.length !== shown.locks.length)) setShown(next);

  if (!keyboardState) return next.locks;
  const live = lockInTheWay(locks, keyboardState, expectedChar(typing));
  return live ? [live] : [];
}
