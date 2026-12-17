// Die Tastatur, auf der gespielt wird (Form und Belegung, ADR-0009). Vorerst immer die normale deutsche Tastatur;
// die Bildschirme fragen sie hier und reichen sie an Domain und Texte weiter.

import { STANDARD, type KeyboardLayout } from '../../domain/keyboard.ts';

export function useKeyboardLayout(): KeyboardLayout {
  return STANDARD;
}
