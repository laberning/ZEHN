// Was die Tastatur über ihre Ebenen meldet (ADR-0010): der Zustand aus dem Store, `null` ohne Verbindung (oder wenn niemand mehr bestellt). Außerhalb eines Spiels (einzelne
// Komponententests und Bilder ohne Store) gibt es keinen Zustand.

import { useContext, useEffect } from 'react';
import type { KeyboardState, LinkStatus } from '../../domain/keyboardState.ts';
import { GameContext, useOptionalGame } from '../app/game.ts';

/**
 * Wer den Zustand liest, zeichnet ein Bild, das ihm folgt, oder zeigt den Hinweis zur eingerasteten Ebene (im Blindflug ohne Bild): Solange er
 * eingehängt ist, bestellt die Verbindung Meldungen (`wantKeyboard`); danach läuft die Bestellung aus.
 */
export function useKeyboardState(): KeyboardState | null {
  const store = useContext(GameContext);
  useEffect(() => store?.getState().wantKeyboard(), [store]);
  return useOptionalGame((s) => s.keyboardState, null);
}

/** Wie es der Verbindung geht (ADR-0010); ohne Store `off`: dann ist nichts anzubieten */
export function useLinkStatus(): LinkStatus {
  return useOptionalGame((s) => s.keyboardLink, 'off');
}
