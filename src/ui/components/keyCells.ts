// Taste der Bildschirmtastatur als Zelle: Zeichen-Taste der Tastatur oder Taste ohne Zeichen; Farben und Breiten.

import type { Extra, Finger, PhysicalKey } from '../../domain/keyboard.ts';

export const FINGER_COLORS: Record<Finger, string> = {
  lPinky: 'var(--f-pinky)',
  lRing: 'var(--f-ring)',
  lMiddle: 'var(--f-middle)',
  lIndex: 'var(--f-index)',
  thumb: 'var(--f-thumb)',
  lThumb: 'var(--f-thumb)',
  rThumb: 'var(--f-thumb)',
  rIndex: 'var(--f-index)',
  rMiddle: 'var(--f-middle)',
  rRing: 'var(--f-ring)',
  rPinky: 'var(--f-pinky)',
};

/** Eine Taste ohne Zeichen (Tab, Umschalt, Strg …): eine Zusatztaste der Form (`Extra`) ohne ihren Platz, dazu die Breite in einer Reihe */
export type Deco = Pick<Extra, 'code' | 'label' | 'layerNames' | 'layerLocks'> & { w?: number };

export type Cell = PhysicalKey | Deco;
export const isKey = (c: Cell): c is PhysicalKey => 'finger' in c;

export const widthOf = (c: Cell): number => (isKey(c) ? (c.code === 'Space' ? 6.25 : 1) : (c.w ?? 1));
