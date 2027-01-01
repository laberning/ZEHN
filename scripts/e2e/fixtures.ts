// Schreibt die Profil-Sicherungen für die Browser-Tests nach e2e/fixtures/. Aufruf: `npm run e2e:fixture`.
// Nötig nach Änderungen am Kurs oder an den Inhalten, wenn src/test/e2eFixtures.test.ts meldet, dass eine Sicherung nicht mehr passt.

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

// Geladen über Vite statt direkt: Das Spiel holt die Tastaturdaten Feld für Feld aus JSON-Dateien, das kann Node allein nicht.
const source = fileURLToPath(new URL('../../src/test/finalFixtures.ts', import.meta.url));
const { FIXTURE_FILES, buildFixtures } = (await runnerImport<typeof import('../../src/test/finalFixtures.ts')>(source)).module;

const dir = new URL('../../e2e/fixtures/', import.meta.url);
mkdirSync(dir, { recursive: true });
const files = await buildFixtures();
for (const key of Object.keys(FIXTURE_FILES) as (keyof typeof FIXTURE_FILES)[]) {
  writeFileSync(new URL(FIXTURE_FILES[key], dir), files[key]);
  console.log(`e2e/fixtures/${FIXTURE_FILES[key]} geschrieben.`);
}
