// Die Kopien des Ordners `share` des Projekts Keynik gegen ihre Ausweise, mit den rohen Bytes der Dateien (nur hier steht `node:fs`; die übrigen Tests lesen
// die Dateien als Text): Jede Prüfsumme stimmt, gerechnet mit SHA-256 aus Node; jede Datei gehört zu einer
// Belegung, eine geänderte oder fehlende Datei fällt auf; `.gitattributes` schützt die Bytes vor der Umwandlung der Zeilenenden.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { identityFileOf, readIdentityFile, shareFiles, layoutIdsIn, verifyChecksums, type KeynikFiles } from './domain/keynikReader.ts';

const ROOT = resolve(import.meta.dirname, '..');
const dir = join(ROOT, 'layouts/keynik');
const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const read = (dir: string) => (name: string): Uint8Array | undefined => (existsSync(join(dir, name)) ? readFileSync(join(dir, name)) : undefined);

describe('Kopien in layouts/keynik', () => {
  const layoutIds = layoutIdsIn(readdirSync(dir));

  it('es gibt mindestens eine Belegung, und jede Datei, die der Ausweis nennt, hat genau die Prüfsumme aus dem Ausweis (rohe Bytes)', () => {
    expect(layoutIds.length).toBeGreaterThan(0);
    for (const layoutId of layoutIds) {
      const id = readIdentityFile(JSON.parse(readFileSync(join(dir, `${layoutId}.identity.json`), 'utf8')) as unknown, `${layoutId}.identity.json`);
      expect(Object.keys(id.sha256).length).toBeGreaterThanOrEqual(5);
      for (const [file, expected] of Object.entries(id.sha256)) {
        const bytes = readFileSync(join(dir, file));
        expect(sha256Of(bytes), `${layoutId}: ${file}`).toBe(expected);
      }
    }
  });

  it('der Ausweis nennt jede Datei, die ZEHN liest; jede Datei des Ordners (außer der README des Ordners) gehört zu einer Belegung', () => {
    const all = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(d, e.name)).map((f) => `${e.name}/${f}`) : [e.name]));
    const identities = layoutIds.map((v) => [v, readIdentityFile(JSON.parse(readFileSync(join(dir, `${v}.identity.json`), 'utf8')) as unknown, `${v}.identity.json`)] as const);
    for (const [v, id] of identities) {
      const named = Object.keys(id.sha256).sort();
      for (const f of [id.files.keys, id.files.board, id.files.protocol, ...id.fileNames]) expect(named, `${v}: ${f}`).toContain(f);
      // genau die Dateien, die der Ausweis nennt (ohne ihn selbst); mehrere Belegungen liegen in einem Ordner, jede nennt nur ihre und die geteilten
      expect(named, v).toEqual([...id.fileNames].sort());
      expect(all(dir).filter((f) => f.startsWith(`${v}.`) && f !== `${v}.identity.json`).every((f) => named.includes(f)), v).toBe(true);
    }
    const claimed = new Set(identities.flatMap(([v, id]) => [`${v}.identity.json`, ...id.fileNames]));
    expect(all(dir).filter((f) => f !== 'README.md' && !claimed.has(f))).toEqual([]);
  });

  it('keine Kopie hat Wagenrücklauf: Die Bytes stammen aus der Quelle und bleiben', () => {
    const all = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(d, e.name)) : [join(d, e.name)]));
    for (const f of all(dir)) if (!f.endsWith('README.md') || f.endsWith('.README.md')) expect(readFileSync(f).includes(13), f).toBe(false);
  });
});

/** Die drei JSON-Dateien einer Belegung, wie `npm run keyboards:check` sie liest, mit geprüften Summen */
function load(dir: string, layoutId: string, readFile = read(dir)): KeynikFiles {
  const text = (name: string) => new TextDecoder().decode(readFile(name)!);
  verifyChecksums(readIdentityFile(JSON.parse(text(identityFileOf(layoutId))) as unknown, identityFileOf(layoutId)), readFile, sha256Of);
  return shareFiles(layoutId, text);
}

describe('Prüfen der Summen beim Lesen', () => {
  it('das Protokoll ist für alle Belegungen dieselbe Datei', () => {
    const bytes = layoutIdsIn(readdirSync(dir)).map((v) => readFileSync(join(dir, readIdentityFile(JSON.parse(readFileSync(join(dir, `${v}.identity.json`), 'utf8')) as unknown, `${v}.identity.json`).files.protocol), 'utf8'));
    expect(new Set(bytes).size).toBe(1);
  });

  it('eine geänderte Datei nennt Datei und beide Werte, eine fehlende ebenfalls, auch das README (veraltet ist veraltet); eine gelesene Datei ohne Prüfsumme ist ein Fehler', () => {
    const layoutId = layoutIdsIn(readdirSync(dir))[0]!;
    const file = identityFileOf(layoutId);
    const id = readIdentityFile(JSON.parse(readFileSync(join(dir, file), 'utf8')) as unknown, file);
    const changed = (name: string) => (n: string) => (n === name ? new Uint8Array([...readFileSync(join(dir, n)), 10]) : read(dir)(n));
    for (const name of [id.files.keys, Object.keys(id.sha256).find((f) => f.endsWith('.README.md'))!]) {
      expect(() => verifyChecksums(id, changed(name), sha256Of), name).toThrow(`${name}: Prüfsumme ${sha256Of(changed(name)(name)!)}, laut ${file} ${id.sha256[name]}`);
    }
    const missing = (n: string) => (n === id.files.board ? undefined : read(dir)(n));
    expect(() => verifyChecksums(id, missing, sha256Of)).toThrow(`die Datei ${id.files.board} fehlt (Prüfsumme laut Ausweis ${id.sha256[id.files.board]})`);
    for (const name of [id.files.keys, id.files.board, id.files.protocol]) {
      const unnamed = { ...id, sha256: Object.fromEntries(Object.entries(id.sha256).filter(([f]) => f !== name)) };
      expect(() => verifyChecksums(unnamed, read(dir), sha256Of), name).toThrow(`die Datei ${name} hat in sha256 keine Prüfsumme`);
    }
  });

  it('eine Prüfsumme, die nicht stimmt, bricht ab: ein Byte in der Kopie im Speicher genügt', () => {
    const [layoutId] = layoutIdsIn(readdirSync(dir));
    const file = readIdentityFile(JSON.parse(readFileSync(join(dir, `${layoutId}.identity.json`), 'utf8')) as unknown, `${layoutId}.identity.json`).files.keys;
    const changed = (name: string): Uint8Array | undefined => (name === file ? new Uint8Array([...readFileSync(join(dir, name)), 0x20]) : read(dir)(name));
    expect(() => load(dir, layoutId!, changed)).toThrow(`${file}: Prüfsumme`);
  });
});

describe('.gitattributes', () => {
  it('schützt nur den Pfad der Kopien vor der Umwandlung der Zeilenenden (-text)', () => {
    const lines = readFileSync(join(ROOT, '.gitattributes'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    expect(lines.sort()).toEqual(['layouts/keynik/** -text']);
  });
});
