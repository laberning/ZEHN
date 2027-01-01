// Alle eingebauten Tastaturen (ADR-0009). Eigene Datei, weil die Datensätze `createLayout` aus `keyboard.ts` brauchen.

import { BUILT_LAYOUTS, builtFor } from './keynikBoard.ts';
import { STANDARD, type KeyboardId, type KeyboardLayout } from './keyboard.ts';
import type { KeyboardIdentity } from './keyboardState.ts';
import type { Profile } from './profile.ts';

/** Alle eingebauten Tastaturen, jede Belegung des Registers einzeln (die Tests prüfen die Bedingungen des Kurses an jeder) */
export const ALL_KEYBOARD_LAYOUTS: readonly KeyboardLayout[] = [STANDARD, ...BUILT_LAYOUTS.map((b) => b.layout)];

/** Was zu jeder Kennung gehört: die Tastatur (`identity`: womit sie sich ausgewiesen hat) und ob sie ihre Ebenen meldet (ADR-0010) */
const BY_ID: Readonly<Record<KeyboardId, { layout: (identity: Pick<KeyboardIdentity, 'hash'> | null) => KeyboardLayout; reportsLayers: boolean }>> = {
  standard: { layout: () => STANDARD, reportsLayers: false },
  corne: { layout: (identity) => builtFor(identity).layout, reportsLayers: true },
};

/** Ist das die Kennung einer eingebauten Tastatur? (für gespeicherte Werte) */
export const isKeyboardId = (v: unknown): v is KeyboardId => typeof v === 'string' && Object.hasOwn(BY_ID, v);

/** Meldet diese Tastatur ihre Ebenen (ADR-0010)? Dann lohnt es, nach ihr zu suchen. */
export const reportsLayers = (id: KeyboardId): boolean => BY_ID[id].reportsLayers;

/**
 * Die Tastatur eines Agenten: die einzige Quelle für Domain, Ansichten und Bildschirme. Die Tastatur mit Ebenen hat die Belegung, mit der sich die Tastatur ausgewiesen
 * hat (`identity`, Kennzahl im Register). `null` heißt **keine Verbindung**: Dann, wie bei einer unbekannten Kennzahl, gilt die Standardbelegung des Registers.
 * Der Parameter ist Pflicht (ADR-0009, kein stiller Vorgabewert): Jede Aufrufstelle sagt, woher sie den Ausweis nimmt.
 */
export function layoutOf(p: Pick<Profile, 'keyboard'>, identity: Pick<KeyboardIdentity, 'hash'> | null): KeyboardLayout {
  if (!isKeyboardId(p.keyboard)) throw new Error(`Unbekannte Tastatur: ${String(p.keyboard)}`);
  return BY_ID[p.keyboard].layout(identity);
}

/** Haltetaste der Ebene, auf der ein Zeichen liegt (leer: Grundebene; Umschalt und Alt Gr zählen nicht) – die Gruppen für die Codes der Spielhalle */
export function holdGroups(layout: KeyboardLayout, chars: readonly string[]): Record<string, string> {
  return Object.fromEntries(chars.map((c) => [c, layout.keystrokeFor(c)?.layer?.code ?? '']));
}
