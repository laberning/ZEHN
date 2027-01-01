// Ebene der Bildschirmtastatur: Welche Zeichen die Tasten gerade zeigen, je nachdem, ob Umschalt oder Alt Gr gehalten wird.

import { SHIFT_CODE, type PhysicalKey } from '../../domain/keyboard.ts';

/** Welche Zeichen die Tasten zeigen: die normalen, die mit Umschalt oder die mit Alt Gr, oder die einer Ebene mit Haltetaste (`layer:` und ihre Kennung) */
export type Level = 'base' | 'shift' | 'altGr' | `layer:${string}`;

/** Die Ebene mit Haltetaste für diese Kennung */
export const layerLevel = (code: string): Level => `layer:${code}`;

/** Kennung der Ebene mit Haltetaste, wenn diese Ebene gezeigt wird */
export const heldLayerCode = (level: Level): string | undefined => (level.startsWith('layer:') ? level.slice('layer:'.length) : undefined);

/**
 * Die gezeigte Ebene aus den gehaltenen Tasten (`KeyboardEvent.code`) und den hervorgehobenen Haltetasten eines Dialogs.
 * Alt Gr geht vor Umschalt. Der Code `AltRight` entscheidet: Windows meldet Alt Gr als `ControlLeft` plus `AltRight`,
 * Strg und das linke Alt allein ändern nichts.
 */
export function shownLevel(down: ReadonlySet<string>, highlightCodes: readonly string[] = []): Level {
  const held = (code: string) => down.has(code) || highlightCodes.includes(code);
  if (held('AltRight')) return 'altGr';
  if (Object.values(SHIFT_CODE).some(held)) return 'shift';
  return 'base';
}

/** Beschriftung einer Taste: das große Zeichen und, auf der Grundebene, die kleinen Beizeichen */
export interface KeyLabel {
  main: string;
  /** Umschaltzeichen klein über dem Grundzeichen (nur Grundebene, nicht bei Buchstaben) */
  shift?: string;
  /** Alt-Gr-Zeichen klein unten rechts (nur Grundebene; ob es schon gelernt ist, entscheidet die Taste) */
  altGr?: string;
}

/**
 * Was die Taste auf dieser Ebene zeigt. Grundebene: Buchstaben klein, sonst das Grundzeichen mit dem Umschaltzeichen darüber und dem
 * Alt-Gr-Zeichen unten rechts. Umschalt und Alt Gr: nur das große Zeichen, leer, wenn die Taste dort nichts tippt.
 */
export function labelFor(key: PhysicalKey, level: Level): KeyLabel {
  if (level === 'shift') return { main: key.shift ?? '' };
  if (level === 'altGr') return { main: key.altGr ?? '' };
  const layer = heldLayerCode(level);
  if (layer !== undefined) return { main: key.layers?.[layer] ?? '' };
  const main = key.base === ' ' ? '' : key.base || key.label || '';
  const letter = /^[a-zäöü]$/.test(key.base);
  return { main, ...(key.shift && !letter ? { shift: key.shift } : {}), ...(key.altGr ? { altGr: key.altGr } : {}) };
}

/** Taste zur gehaltenen Menge hinzufügen; ist sie schon darin (Wiederholung beim Halten), kommt dieselbe Menge zurück: kein Neuzeichnen */
export function withKey(down: ReadonlySet<string>, code: string): ReadonlySet<string> {
  return down.has(code) ? down : new Set(down).add(code);
}

/** Taste aus der gehaltenen Menge nehmen; ist sie nicht darin, kommt dieselbe Menge zurück */
export function withoutKey(down: ReadonlySet<string>, code: string): ReadonlySet<string> {
  if (!down.has(code)) return down;
  const next = new Set(down);
  next.delete(code);
  return next;
}
