// Der Adapter für den Tastatur-Emulator gehört nur in den Dev-Server: Nach `npm run build` darf `dist/` keine Spur davon enthalten.
// Läuft nur, wenn `dist/` existiert; die Pipeline setzt `REQUIRE_DIST=1` und verlangt es damit.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADAPTER_MARK } from './emulatorMark.ts';

const DIST = resolve(import.meta.dirname, '..', '..', 'dist');

const all = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? all(join(dir, f)) : [join(dir, f)]));

describe('gebautes Spiel', () => {
  it.skipIf(!existsSync(DIST) && !process.env.REQUIRE_DIST)('enthält den Emulator-Adapter nicht', () => {
    expect(existsSync(DIST), 'dist/ fehlt: erst npm run build').toBe(true);
    const hits = all(DIST).filter((f) => /\.(js|html|css|map)$/.test(f) && readFileSync(f, 'utf8').includes(ADAPTER_MARK));
    expect(hits).toEqual([]);
    expect(all(DIST).filter((f) => /emulator/i.test(f))).toEqual([]);
  });

  // `pc` der Tasten-Datei (was ein Rechner aus dem Tastaturbericht macht) braucht nur der Emulator-Adapter: Das Register führt die Tasten-Datei ohne dieses Feld ein
  it.skipIf(!existsSync(DIST) && !process.env.REQUIRE_DIST)('enthält `pc` der Tasten-Datei nicht', () => {
    expect(existsSync(DIST), 'dist/ fehlt: erst npm run build').toBe(true);
    const hits = all(DIST).filter((f) => /\.(js|html|css|map|json)$/.test(f)).filter((f) => /without_numlock|"combining"|combining:/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
