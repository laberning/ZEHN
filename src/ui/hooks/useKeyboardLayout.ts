// Die Tastatur, auf der der Agent spielt (Form und Belegung, ADR-0009): die des ausgewählten Profils, bei der Keynik-Tastatur mit der Belegung, die die Tastatur meldet. Die Bildschirme fragen sie hier
// und reichen sie an Domain und Texte weiter.

import { useContext } from 'react';
import { STANDARD, type KeyboardLayout } from '../../domain/keyboard.ts';
import { layoutOf } from '../../domain/keyboards.ts';
import { GameContext, useOptionalGame } from '../app/game.ts';

/**
 * Im Spiel immer die Tastatur des Profils (ohne Profil ist der Aufruf ein Fehler wie bei `useProfile`). Nur außerhalb eines Spiels, also
 * in einzelnen Komponententests und Bildern ohne Store, gilt die normale Tastatur.
 */
export function useKeyboardLayout(): KeyboardLayout {
  const store = useContext(GameContext);
  const id = useOptionalGame((s) => s.current?.keyboard, undefined);
  // die Kennzahl der Belegung, mit der sich die Tastatur ausgewiesen hat (ADR-0010); `undefined` ohne Ausweis
  const hash = useOptionalGame((s) => s.keyboardIdentity?.hash, undefined);
  if (!store) return STANDARD;
  if (id === undefined) throw new Error('Kein Profil ausgewählt');
  return layoutOf({ keyboard: id }, hash === undefined ? null : { hash });
}
