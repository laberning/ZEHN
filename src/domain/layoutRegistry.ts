// Das Register der Belegungen, die das Spiel kennt (ADR-0009). Je Belegung des Projekts Keynik liest eine Datei unter `layouts/` (neben dieser hier) die drei
// JSON-Dateien ihres Ordners `share`; hier werden sie nur aufgelistet, geprüft und gesucht. Alles andere im Spiel bekommt die Belegung als Wert von hier. Name,
// Fassungsnummer und Kennzahl (`layout_hash`) jeder Belegung kommen aus dem Ausweis (`this_layout` in `<Belegung>.identity.json`).
// Mehrere Belegungen dürfen dieselbe Tastatur nennen (gleiche Kennung): Ihr Wert `keyboard` ist dann in allen derselbe.
// Eine neue Belegung: Kopien des Ordners `share` nach `layouts/keynik/`, `npm run keyboards:check` (prüft die Kopien), eine Datei unter `layouts/` anlegen und hier in
// `KEYNIK_LAYOUTS` eintragen. Eine Belegung, die nur kopiert, aber nicht eingetragen ist, kennt das Spiel nicht.

import type { KeynikData } from './keynikData.ts';
import keynikQwertz46 from './layouts/keynik-qwertz-46.ts';

/** Ein Register: Belegungen mit eigenem Namen und eigener Kennzahl; die erste gilt, wenn sich eine Tastatur mit einer unbekannten Kennzahl meldet (oder gar nicht) */
export function createRegistry(entries: readonly KeynikData[]): readonly KeynikData[] {
  if (entries.length === 0) throw new Error('Register der Belegungen: leer');
  for (const [i, e] of entries.entries()) {
    const twin = entries.findIndex((o, j) => j < i && (o.identity.hash === e.identity.hash || o.identity.name === e.identity.name || o.id === e.id));
    if (twin >= 0) throw new Error(`Register der Belegungen: ${e.id} und ${entries[twin]!.id} haben denselben Namen, dieselbe Kennzahl oder dieselbe Kennung`);
    const sameKeyboard = entries.find((o, j) => j < i && o.keyboard.id === e.keyboard.id);
    if (sameKeyboard && JSON.stringify(sameKeyboard.keyboard) !== JSON.stringify(e.keyboard)) {
      throw new Error(`Register der Belegungen: ${e.id} und ${sameKeyboard.id} nennen dieselbe Tastatur (${e.keyboard.id}), aber ihre Dateien beschreiben sie verschieden`);
    }
  }
  return entries;
}

/** Die Belegungen, die das Spiel kennt; die erste ist die Standardbelegung */
export const KEYNIK_LAYOUTS: readonly KeynikData[] = createRegistry([keynikQwertz46]);

/** Die Kennung am USB (`keyboard.usb` aus den Ausweisen) jeder Tastatur der Belegungen, ohne Doppelte: daran filtert WebHID die Auswahl des Browsers */
export function usbIdsOf(registry: readonly KeynikData[] = KEYNIK_LAYOUTS): readonly { vendorId: number; productId: number }[] {
  const found = new Map<string, { vendorId: number; productId: number }>();
  for (const { keyboard } of registry) if (keyboard.usb) found.set(`${keyboard.usb.vendorId}:${keyboard.usb.productId}`, keyboard.usb);
  return [...found.values()];
}

/** Die Belegung mit dieser Kennzahl (`layout_hash` aus dem Ausweis der Tastatur), oder `undefined` */
export const layoutByHash = (hash: number, registry: readonly KeynikData[] = KEYNIK_LAYOUTS): KeynikData | undefined => registry.find((l) => l.identity.hash === hash);

/** Die Standardbelegung: die erste im Register. Sie gilt, solange sich keine Tastatur ausgewiesen hat und bei einer unbekannten Kennzahl. */
export const DEFAULT_LAYOUT: KeynikData = KEYNIK_LAYOUTS[0]!;
