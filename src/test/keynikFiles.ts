// Die Kopien des Ordners `share` des Projekts Keynik für Tests (`layouts/keynik/`, das, was das Spiel liest).
// `import.meta.glob` liest die Dateien als Text; die Tests ändern die gelesenen Werte von Hand, um die Fehlermeldungen zu prüfen. Die Prüfsummen über die
// rohen Bytes rechnet `src/keynikCopies.test.ts` (nur dort steht `node:fs`); hier werden die Texte als UTF-8 zurückgewandelt, was für diese Dateien dieselben Bytes ist.

import { parseShare, readIdentityFile, shareFiles, layoutIdsIn, type KeynikFiles, type KeynikIdentityFile } from '../domain/keynikReader.ts';
import { type KeynikData } from '../domain/keynikData.ts';

const PREFIX = '../../layouts/keynik/';
const files = import.meta.glob('../../layouts/keynik/**/*.{yaml,json,md}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Text einer Datei im Ordner `share` */
export function textOf(name: string): string {
  const text = files[`${PREFIX}${name}`];
  if (text === undefined) throw new Error(`Testdatei ${PREFIX}${name} fehlt`);
  return text;
}

/** Die Belegungen im Ordner: jede `<Belegung>.identity.json` */
export const layoutIdsOf = (): string[] => layoutIdsIn(Object.keys(files).map((p) => p.slice(PREFIX.length)));

/** Der Ausweis einer Belegung, gelesen */
export const identityOf = (layoutId: string): KeynikIdentityFile => readIdentityFile(JSON.parse(textOf(`${layoutId}.identity.json`)) as unknown, `${layoutId}.identity.json`);

/** Die drei gelesenen Dateien einer Belegung (frisch geparst, die Tests dürfen sie ändern); die Namen nennt der Ausweis */
export const sourcesOf = (layoutId: string): KeynikFiles => shareFiles(layoutId, textOf);

/** Die Belegung, gelesen wie das Register (ohne Prüfsummen: die rechnet `keynikCopies.test.ts` über die rohen Bytes) */
export const dataOf = (layoutId: string): KeynikData => parseShare(layoutId, textOf);
