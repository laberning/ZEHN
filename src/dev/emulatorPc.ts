// Nur Entwicklung: was ein Rechner mit dem Layout des Systems aus dem Tastaturbericht macht (`pc` der Tasten-Datei des Projekts Keynik): je USB-Usage der Tastencode
// und das Zeichen ohne Umschalter, mit Shift und mit AltGr, dazu die Tottasten. Der Adapter für den Emulator (`emulatorKeys.ts`) braucht dafür keine eigene Tabelle.
// Das Feld steht nur in den Kopien unter `layouts/keynik/`, nicht im Register des Spiels (`domain/layoutRegistry.ts` führt die Tasten-Datei ohne `pc` ein): Das gebaute
// Spiel enthält es nicht (`emulatorInput.dist.test.ts`). Gelesen wird es hier mit denselben Regeln wie die übrigen Dateien: ein fehlendes Feld nennt Datei und Stelle.

import { DEFAULT_LAYOUT } from '../domain/layoutRegistry.ts';
import { bool, list, obj, str, strOrNull } from '../domain/keynikJson.ts';

/** Eine Taste der Keyboard Page von USB, wie ein Rechner sie sieht */
export interface PcUsage {
  /** `KeyboardEvent.code` */
  code: string;
  /** `KeyboardEvent.key` bei Tasten, die kein Zeichen sind (Enter, Tab, Pfeile, F-Tasten, Umschalter); sonst `null` */
  key: string | null;
  /** was ein Textfeld ohne Umschalter, mit Shift und mit AltGr bekommt; `null`: Das System schreibt dort nichts */
  plain: string | null;
  shift: string | null;
  altgr: string | null;
}

/** Eine Tottaste des Layouts am Rechner: Taste, mit oder ohne Shift, ihr Zeichen und das verbindende Zeichen von Unicode */
export interface PcDead {
  code: string;
  shift: boolean;
  char: string;
  combining: string;
}

export interface Pc {
  /** nach der Nummer auf der Keyboard Page (dezimal) */
  usages: ReadonlyMap<number, PcUsage>;
  dead: readonly PcDead[];
}

/** Liest `pc` aus der Tasten-Datei (`file` nur für Meldungen) */
export function readPc(input: unknown, file = 'keys.json'): Pc {
  const pc = obj(input, `${file}, pc`);
  const usages = new Map<number, PcUsage>();
  for (const [number, raw] of Object.entries(obj(pc.usages, `${file}, pc > usages`))) {
    const at = `${file}, pc > usages > ${number}`;
    const u = obj(raw, at);
    usages.set(Number(number), {
      code: str(u.code, `${at} > code`),
      key: strOrNull(u.key, `${at} > key`),
      plain: strOrNull(u.plain, `${at} > plain`),
      shift: strOrNull(u.shift, `${at} > shift`),
      altgr: strOrNull(u.altgr, `${at} > altgr`),
    });
  }
  const dead = list(pc.dead, `${file}, pc > dead`).map((raw, n): PcDead => {
    const at = `${file}, pc > dead > ${n}`;
    const d = obj(raw, at);
    return { code: str(d.code, `${at} > code`), shift: bool(d.shift, `${at} > shift`), char: str(d.char, `${at} > char`), combining: str(d.combining, `${at} > combining`) };
  });
  return { usages, dead };
}

// Die Kopien (nur `pc` und die Ausweise); der Pfad ist der Ordner der Kopien, ein Dateiname steht nicht hier: Der Ausweis nennt die Tasten-Datei
const identities = import.meta.glob<{ this_layout: { layout_hash: number }; files: { keys: string } }>('../../layouts/keynik/*.identity.json', { import: 'default', eager: true });
const pcs = import.meta.glob<unknown>('../../layouts/keynik/*.keys.json', { import: 'pc', eager: true });

/**
 * `pc` der Belegung mit dieser Kennzahl (`layout_hash`, die `config.json` des Emulators meldet); ohne Kennzahl oder bei einer, die es unter den Kopien nicht gibt, die
 * der Standardbelegung. Das ist begründet: `pc` hängt nur am System (`system` der Tasten-Datei), nicht an der Belegung; ein Test belegt, dass alle Kopien dasselbe
 * System und dasselbe `pc` haben
 */
export function pcFor(hash: number | undefined): Pc {
  const find = (wanted: number) => Object.entries(identities).find(([, id]) => id.this_layout.layout_hash === wanted)?.[1];
  const identity = (hash === undefined ? undefined : find(hash)) ?? find(DEFAULT_LAYOUT.identity.hash);
  if (!identity) throw new Error('Keynik: keine Kopie mit der Kennzahl der Standardbelegung (layouts/keynik)');
  const [path, raw] = Object.entries(pcs).find(([p]) => p.endsWith(`/${identity.files.keys}`)) ?? [];
  if (!path) throw new Error(`Keynik: ${identity.files.keys} fehlt unter layouts/keynik`);
  return readPc(raw, identity.files.keys);
}
