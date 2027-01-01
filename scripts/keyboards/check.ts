// Prüft die Kopien des Ordners `share` des Projekts Keynik unter layouts/keynik/. Aufruf: `npm run keyboards:check`.
// Erzeugt nichts: Das Spiel liest die drei JSON-Dateien jeder Belegung (Ausweis, Tastatur-Datei, Tasten-Datei) und `protocol.json` unmittelbar.
// Eine Belegung ist jede `<Belegung>.identity.json` unter layouts/keynik/ (der Ausweis ist der Einstieg: er nennt die Dateien und ihre Prüfsummen).
// Der Befehl rechnet die Prüfsumme jeder Datei, die der Ausweis nennt, über die rohen Bytes nach (so zeigt sich eine veraltete oder geänderte Kopie), liest dann
// die drei Dateien so streng wie das Spiel (`readKeynik`: Format, Kennungen, Ebenen, jede Taste jeder Ebene) und nennt, was er gefunden hat.
// Welche Belegungen das Spiel kennt, steht im Register (src/domain/layoutRegistry.ts), nicht hier: Geprüft wird jede.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describeIdentity, identityFileOf, parseShare, readIdentityFile, layoutIdsIn, verifyChecksums } from '../../src/domain/keynikReader.ts';

const source = new URL('../../layouts/keynik/', import.meta.url);

/** Die Bytes einer Datei; `undefined` nur, wenn es sie nicht gibt */
const read = (name: string): Uint8Array | undefined => {
  try {
    return readFileSync(new URL(name, source));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
};
const text = (name: string): string => {
  const bytes = read(name);
  if (bytes === undefined) throw new Error(`Keynik: die Datei ${name} fehlt unter layouts/keynik/`);
  return new TextDecoder().decode(bytes);
};
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const layoutIds = layoutIdsIn(readdirSync(source));
if (layoutIds.length === 0) throw new Error('Keine Belegung unter layouts/keynik/ gefunden (kein <Belegung>.identity.json)');

for (const layoutId of layoutIds) {
  const identityFile = identityFileOf(layoutId);
  const identity = readIdentityFile(JSON.parse(text(identityFile)) as unknown, identityFile);
  verifyChecksums(identity, read, sha256);
  const data = parseShare(layoutId, text);
  console.log(`${layoutId}: ${describeIdentity(identity)}; ${Object.keys(identity.sha256).length} Prüfsummen stimmen, ${data.layers.length} Ebenen, ${data.keyboard.keys.length} Tasten, ${Object.keys(data.typing).length} Zeichen mit Griffen.`);
}
