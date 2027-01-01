// Architektur-Regeln automatisch prüfen: Wer darf wen importieren? (siehe docs/technik/architektur.md)

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { layoutIdsIn } from './domain/keynikReader.ts';
import { emojisIn } from './test/emoji.ts';

const SRC = resolve(import.meta.dirname);

type Layer = 'dev' | 'domain' | 'content' | 'app' | 'platform' | 'features' | 'ui' | 'shell' | 'test' | 'main';

/** Wer darf welche Schichten importieren? */
const ALLOWED: Record<Layer, Layer[]> = {
  dev: ['dev', 'domain'],
  domain: ['domain'],
  content: ['content', 'domain'],
  app: ['app', 'content', 'domain'],
  platform: ['platform', 'app', 'domain'],
  ui: ['ui', 'app', 'content', 'domain'],
  features: ['features', 'ui', 'app', 'content', 'domain'],
  shell: ['shell', 'features', 'ui', 'app', 'content', 'domain'],
  test: ['test', 'app', 'content', 'domain', 'platform', 'ui', 'features', 'shell', 'dev'],
  main: ['shell', 'app', 'platform', 'ui', 'dev'],
};

const LAYERS = Object.keys(ALLOWED) as Layer[];

/** Welche Pakete (npm) eine Schicht benutzen darf */
const PACKAGES: Record<Layer, RegExp> = {
  dev: /^$/,
  domain: /^$/,
  content: /^$/,
  app: /^zustand\/vanilla$/,
  platform: /^dexie$/,
  ui: /^(react|zustand)$/,
  features: /^react$/,
  shell: /^react$/,
  test: /./,
  main: /^(react|react-dom\/client|@fontsource\/.+)$/,
};

/** Verbotene Seiteneffekte außerhalb der Plattform-Schicht (Uhr, Zufall, IDs, Datenbank) – auch als Referenz ohne Klammern */
const IMPURE = [/\bMath\.random\b/, /\bDate\.now\b/, /\bnew Date\(\)/, /\bperformance\.now\b/, /\bcrypto\./, /['"]dexie['"]/];
const PURE_LAYERS: Layer[] = ['domain', 'content', 'app', 'ui', 'features', 'shell'];

/** Der Kern und die Anwendungsschicht kennen keinen Browser */
const BROWSER = [
  /\bwindow\./,
  /\bdocument\./,
  /\bnavigator\b/,
  /\bglobalThis\b/,
  /\blocation\./,
  /\bfetch\(/,
  /\b(local|session)Storage\b/,
  /\b(set|clear)(Timeout|Interval)\(/,
  /\brequestAnimationFrame\b/,
  /\bindexedDB\b/,
  /\bAudioContext\b/,
];
const HEADLESS_LAYERS: Layer[] = ['domain', 'content', 'app'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

function layerOf(file: string): Layer | null {
  const rel = relative(SRC, file);
  if (rel === 'main.tsx') return 'main';
  const first = rel.split('/')[0] as Layer;
  return LAYERS.includes(first) ? first : null;
}

const isTest = (f: string) => /\.test\.tsx?$/.test(f) || layerOf(f) === 'test';
const sources = files(SRC).filter((f) => !isTest(f) && !f.endsWith('architecture.test.ts'));

/** Alle Importpfade: `import … from`, `export … from`, `import 'x'` und `import('x')`, mit ' oder " */
function specifiers(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\1/g;
  return [...text.matchAll(re)].map((m) => m[2]!);
}

/** Wie `specifiers`, aber ohne reine Typ-Importe (`import type …`) */
function valueSpecifiers(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\bimport\s+type\b[^;]*;/g, '');
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\1/g;
  return [...text.matchAll(re)].map((m) => m[2]!);
}

/**
 * Was Bildschirme (ui/, features/, shell/) direkt aus content/ holen dürfen: Oberflächentexte,
 * Listen fürs Menü und Grafik-Daten. Regeldaten (Kurs, Abzeichen, Belohnungen, Medaillen-Schwellen, Szenen, Dinge, Fälle, Objekte,
 * Bilderbuch, Beschriftungen, Fallakten, Garderobe) kommen nur über den Store (`useGame((s) => s.rules…)`, `s.story`, `s.wardrobe`), damit Tests eigene Sätze übergeben können.
 */
const CONTENT_FOR_SCREENS = [
  'content/texts/', // Oberflächentexte je Thema (Präfix: der ganze Ordner), Sprecher, Krümels Tipps, Überschriften
  'content/arcadeGames.ts', // Namen und Beschreibungen der Spielhallen-Spiele
  'content/codenames.ts', // Vorschläge zum Würfeln bei der Rekrutierung
  'content/credits.ts', // Lizenzhinweise
  'content/lpc.generated.json', // Grafik-Manifest
];

/** Alle Dateien unter einem Ordner, beliebiger Art (für docs/) */
function allFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? allFiles(p) : [p];
  });
}
const DOCS = resolve(SRC, '..', 'docs');

/**
 * Die Dateien des Projekts Keynik liegen als unveränderte Kopien des Ordners `share` unter `layouts/keynik/` (ADR-0009, ADR-0010). Je Belegung drei JSON-Dateien
 * (Ausweis, Tastatur-Datei, Tasten-Datei) liest nur ihre Datei unter `domain/layouts/`, die das Register (`domain/layoutRegistry.ts`) auflistet; `npm run keyboards:check`
 * prüft die Kopien, erzeugt aber nichts.
 * Das Protokoll (`layouts/keynik/protocol.json`, für alle Belegungen gleich) liest nur `domain/keyboardProtocol.ts`, unmittelbar: So stehen die
 * Dateinamen der Belegungen nur in `domain/layouts/` und Plätze, Längen und Nummern des Protokolls im Code nirgends sonst.
 */
const KEYNIK_COPIES = resolve(SRC, '../layouts/keynik');
/** Die Beschreibung des Protokolls liegt als unveränderte Kopie unter `layouts/keynik/`, nicht in `src/`; nur `keyboardProtocol.ts` importiert sie */
const PROTOCOL_DESCRIPTION = { reader: resolve(SRC, 'domain/keyboardProtocol.ts'), file: resolve(SRC, '../layouts/keynik/protocol.json') };
const READERS = { layouts: 'domain/layouts/', registry: 'domain/layoutRegistry.ts', protocol: 'domain/keyboardProtocol.ts', protocolFile: 'protocol.json' };

interface IdentityFile {
  layout: { id: string };
  this_layout: { layout_name: string };
  keyboard: { id: string; name: string };
  files: { keys: string; board: string; protocol: string };
}
/** Der Ausweis einer Belegung in einem Ordner `share` */
const identityIn = (dir: string, layoutId: string): IdentityFile => JSON.parse(readFileSync(join(dir, `${layoutId}.identity.json`), 'utf8')) as IdentityFile;
const layoutIdsOfFolder = (dir: string) => layoutIdsIn(readdirSync(dir));
const copiedLayoutIds = () => layoutIdsOfFolder(KEYNIK_COPIES);
/** Die Namen der Belegungen („layout_name“ in den Ausweisen) */
const KEYNIK_NAMES = copiedLayoutIds().map((v) => identityIn(KEYNIK_COPIES, v).this_layout.layout_name);
/** Die Dateien der Belegungen (`domain/layouts/`), je eine je Belegung */
const layoutModules = () => files(join(SRC, READERS.layouts)).filter((f) => !/\.test\.ts$/.test(f));
/** Die Belegungen, die das Spiel einführt (Importe von `layouts/keynik/<Belegung>.identity.json` in `domain/layouts/`) */
const registeredLayoutIds = () => layoutModules().flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/layouts\/keynik\/([^'.]+)\.identity\.json'/g)].map((m) => m[1]!));
const relativeImports = (file: string) => specifiers(file).filter((s) => s.startsWith('.')).map((s) => resolve(dirname(file), s));
const packageImports = (file: string) => specifiers(file).filter((s) => !s.startsWith('.'));

describe('Architektur', () => {
  it('jede Datei liegt in einer bekannten Schicht', () => {
    expect(files(SRC).filter((f) => layerOf(f) === null && !f.endsWith('architecture.test.ts') && !f.endsWith('pipeline.test.ts') && !f.endsWith('keynikCopies.test.ts')).map((f) => relative(SRC, f))).toEqual([]);
  });

  it('Schichten importieren nur erlaubte Schichten', () => {
    const violations: string[] = [];
    for (const f of sources) {
      const from = layerOf(f)!;
      for (const target of relativeImports(f)) {
        if (target === PROTOCOL_DESCRIPTION.file && f === PROTOCOL_DESCRIPTION.reader) continue;
        if (target.startsWith(`${KEYNIK_COPIES}/`) && target.endsWith('.json') && relative(SRC, f).startsWith(READERS.layouts)) continue; // jede Datei unter domain/layouts/ liest die drei Dateien ihrer Belegung
        const to = layerOf(target);
        if (!to || !ALLOWED[from].includes(to)) violations.push(`${relative(SRC, f)} → ${relative(SRC, target)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('dev/ (nur Entwicklung) lädt nur main.tsx, und zwar dynamisch hinter import.meta.env.DEV (außer Tests)', () => {
    const violations: string[] = [];
    for (const f of sources) {
      const from = layerOf(f)!;
      if (from === 'dev') continue;
      const text = readFileSync(f, 'utf8');
      for (const target of relativeImports(f)) {
        if (layerOf(target) !== 'dev') continue;
        const spec = relative(dirname(f), target);
        const lines = text.split('\n').filter((l) => l.includes(spec.replace(/^(?!\.)/, './')));
        const ok = from === 'main' && lines.length > 0 && lines.every((l) => /\bif \(import\.meta\.env\.DEV\)[^;]*\bimport\(/.test(l));
        if (!ok) violations.push(`${relative(SRC, f)} → ${relative(SRC, target)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keine Import-Kreise (auch nicht über reine Typ-Importe)', () => {
    const known = new Set(sources);
    const graph = new Map(sources.map((f) => [f, relativeImports(f).flatMap((t) => [t, `${t}.ts`, `${t}.tsx`].filter((c) => known.has(c)))]));
    const state = new Map<string, 'open' | 'done'>();
    const stack: string[] = [];
    const cycles: string[] = [];
    const visit = (f: string): void => {
      state.set(f, 'open');
      stack.push(f);
      for (const t of graph.get(f) ?? []) {
        if (state.get(t) === 'open') cycles.push([...stack.slice(stack.indexOf(t)), t].map((x) => relative(SRC, x)).join(' → '));
        else if (!state.has(t)) visit(t);
      }
      stack.pop();
      state.set(f, 'done');
    };
    for (const f of sources) if (!state.has(f)) visit(f);
    expect(cycles).toEqual([]);
  });

  it('Schichten benutzen nur erlaubte Pakete', () => {
    const violations: string[] = [];
    for (const f of sources) {
      const layer = layerOf(f)!;
      for (const pkg of packageImports(f)) if (!PACKAGES[layer].test(pkg)) violations.push(`${relative(SRC, f)} → ${pkg}`);
    }
    expect(violations).toEqual([]);
  });

  it('Kern, Inhalte und Anwendung kennen keinen Browser', () => {
    const violations: string[] = [];
    for (const f of sources.filter((x) => HEADLESS_LAYERS.includes(layerOf(x)!))) {
      const text = readFileSync(f, 'utf8');
      for (const re of BROWSER) if (re.test(text)) violations.push(`${relative(SRC, f)}: ${re}`);
    }
    expect(violations).toEqual([]);
  });

  it('ein Feature importiert kein anderes Feature', () => {
    const violations: string[] = [];
    for (const f of sources.filter((x) => layerOf(x) === 'features')) {
      const own = relative(SRC, f).split('/')[1];
      for (const target of relativeImports(f)) {
        const rel = relative(SRC, target).split('/');
        if (rel[0] === 'features' && rel[1] !== own) violations.push(`${relative(SRC, f)} → ${rel.join('/')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('Uhr, Zufall und Datenbank nur in platform/', () => {
    const violations: string[] = [];
    for (const f of sources.filter((x) => PURE_LAYERS.includes(layerOf(x)!))) {
      const text = readFileSync(f, 'utf8');
      for (const re of IMPURE) if (re.test(text)) violations.push(`${relative(SRC, f)}: ${re}`);
    }
    expect(violations).toEqual([]);
  });

  it('Komponenten greifen nicht am Store vorbei (kein getState() in features/ und shell/)', () => {
    // useActions() liefert nur Aktionen (Typ GameActions); Daten gibt es nur über useGame(selector)
    const violations = sources
      .filter((f) => ['features', 'shell'].includes(layerOf(f)!) && /\.getState\(\)/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f));
    expect(violations).toEqual([]);
  });

  it('gespeichert wird nur im Store (repo.save nur in app/store.ts)', () => {
    const violations = sources.filter((f) => relative(SRC, f) !== 'app/store.ts' && /\brepo\.save\b/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(violations).toEqual([]);
  });

  it('Bildschirme lesen Regeldaten nur über den Store (Inhaltsregel)', () => {
    const violations: string[] = [];
    for (const f of sources.filter((x) => ['ui', 'features', 'shell'].includes(layerOf(x)!))) {
      for (const s of valueSpecifiers(f).filter((x) => x.startsWith('.'))) {
        const target = relative(SRC, resolve(dirname(f), s));
        if (target.startsWith('content/') && !CONTENT_FOR_SCREENS.some((allowed) => (allowed.endsWith('/') ? target.startsWith(allowed) : target === allowed))) violations.push(`${relative(SRC, f)} → ${target}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('app/ holt echte Inhalte nur in rules.ts (und Oberflächentexte aus content/texts)', () => {
    const violations: string[] = [];
    for (const f of sources.filter((x) => layerOf(x) === 'app' && !x.endsWith('.test.ts'))) {
      for (const s of valueSpecifiers(f).filter((x) => x.startsWith('.'))) {
        const target = relative(SRC, resolve(dirname(f), s));
        if (target.startsWith('content/') && relative(SRC, f) !== 'app/rules.ts' && !target.startsWith('content/texts/')) violations.push(`${relative(SRC, f)} → ${target}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('die normale Tastatur (STANDARD, ihre Form und Belegung) nur in der Verdrahtung und in den Lerneinheiten (ADR-0009)', () => {
    // keyboards.ts wählt unter den eingebauten Tastaturen (die normale ist eine davon);
    // der Hook nimmt die normale Tastatur nur außerhalb eines Spiels (einzelne Komponententests).
    const allowed = ['domain/keyboard.ts', 'domain/keyboards.ts', 'ui/hooks/useKeyboardLayout.ts'];
    const violations = sources.filter((f) => !isTest(f) && !allowed.includes(relative(SRC, f)) && /\b(STANDARD|BOARD_STANDARD|GERMAN)\b/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(violations).toEqual([]);
  });

  it('der Name der Belegung kommt nur aus den Daten: Texte außerhalb von domain/ schreiben ihn nicht aus, die Rekrutierung liest die Konstante', () => {
    expect(readFileSync(join(SRC, 'features/profiles/Create.tsx'), 'utf8')).toMatch(/DEFAULT_LAYOUT\.name/);
    const names = KEYNIK_NAMES.filter((n) => n.length > 0);
    const written = sources.filter((f) => !relative(SRC, f).startsWith('domain/') && names.some((n) => readFileSync(f, 'utf8').includes(n))).map((f) => relative(SRC, f));
    expect(written).toEqual([]);
  });

  it('Kennungen der Ebenen (Arbeitsnamen der Quelle) stehen im Code nur in der Zuordnung `LAYER_PLACES` (domain/keynikLabels.ts, ADR-0009)', () => {
    const ids = new Set(copiedLayoutIds().flatMap((v) => (JSON.parse(readFileSync(join(KEYNIK_COPIES, identityIn(KEYNIK_COPIES, v).files.keys), 'utf8')) as { layers: { id: string; order: number }[] }).layers.filter((l) => l.order > 0).map((l) => l.id)));
    expect(ids.size).toBeGreaterThan(0);
    // als Zeichenkette (`'x'`) oder Eigenschaft (`.x`, `x:`) einer Ebene
    const uses = (text: string) => [...ids].filter((id) => new RegExp(`['"\`]${id}['"\`]`).test(text));
    // ohne content/: Spieltexte und ihre Kennungen sind gewöhnliche Wörter, die eine Ebene zufällig auch tragen kann
    const hits = sources.filter((f) => relative(SRC, f) !== 'domain/keynikLabels.ts' && !relative(SRC, f).startsWith('content/')).flatMap((f) => uses(readFileSync(f, 'utf8')).map((id) => `${relative(SRC, f)}: ${id}`));
    expect(hits).toEqual([]);
  });

  it('kein Code liest YAML: Das Spiel und die Skripte lesen nur die JSON-Dateien der Kopien (ADR-0009)', () => {
    const code = [...sources, ...files(resolve(SRC, '../scripts/keyboards'))];
    expect(code.filter((f) => /['"`][^'"`\n]*\.(yaml|yml)['"`]/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f))).toEqual([]);
  });

  it('der Schnitt der Keynik-Module (ADR-0009): Daten, Leser, Spielregeln und Beschriftung sind getrennt; der allgemeine Kern kennt das Format nicht', () => {
    // je Datei unter domain/: was sie aus domain/ importieren darf
    const mayImport: Readonly<Record<string, readonly string[]>> = {
      keynikJson: [],
      keynikData: ['keyboard', 'keyboardState'],
      keynikReader: ['keynikData', 'keynikJson', 'keyboard', 'keyboardState'],
      keynikRules: ['keynikData', 'keyboard', 'layerLock'],
      keynikLabels: ['keynikData', 'keyboard'],
      layerLock: ['keyboardState'],
    };
    const moduleOf = (specifier: string): string => specifier.replace(/^.*\//, '').replace(/\.ts$/, '');
    for (const [name, allowed] of Object.entries(mayImport)) {
      const imported = specifiers(join(SRC, `domain/${name}.ts`)).map(moduleOf);
      expect(imported.filter((m) => !allowed.includes(m)), name).toEqual([]);
    }
    // den Leser brauchen im Spiel nur die Dateien unter domain/layouts/, die Prüfungen der Felder nur die beiden Leser; keyboard.ts und typing.ts kennen nichts von Keynik
    const importers = (module: string): string[] => sources.filter((f) => !isTest(f) && specifiers(f).some((s) => moduleOf(s) === module)).map((f) => relative(SRC, f)).sort();
    expect(importers('keynikReader')).toEqual(layoutModules().map((f) => relative(SRC, f)).sort());
    expect(importers('keynikJson')).toEqual(['dev/emulatorPc.ts', 'domain/keynikReader.ts']);
    for (const core of ['domain/keyboard.ts', 'domain/typing.ts']) expect(specifiers(join(SRC, core)).filter((s) => moduleOf(s).startsWith('keynik')), core).toEqual([]);
  });

  it('die Dateien der Keynik-Belegungen lesen nur die Dateien unter domain/layouts/, die des Protokolls nur keyboardProtocol.ts', () => {
    const violations: string[] = [];
    for (const f of files(SRC).filter((x) => !x.endsWith('architecture.test.ts'))) {
      for (const s of specifiers(f).filter((x) => x.includes('layouts/keynik/') || /keynik\/[^/]+\.json$/.test(x))) {
        const isProtocol = s.endsWith(READERS.protocolFile);
        const reader = relative(SRC, f);
        if (isTest(f) && !reader.startsWith('domain/') && !reader.startsWith('test/')) violations.push(`${reader} → ${s}`);
        else if (!isTest(f) && !(isProtocol ? reader === READERS.protocol : reader.startsWith(READERS.layouts))) violations.push(`${reader} → ${s}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('das Feld `pc` der Tasten-Datei liest nur der Adapter für den Emulator (dev/emulatorPc.ts, nur Entwicklung); das Spiel führt die Tasten-Datei ohne dieses Feld ein', () => {
    expect(layoutModules().length).toBe(registeredLayoutIds().length);
    for (const module of layoutModules()) {
      const text = readFileSync(module, 'utf8');
      const layoutId = /layouts\/keynik\/([^'.]+)\.identity\.json'/.exec(text)![1]!;
      const keysFile = identityIn(KEYNIK_COPIES, layoutId).files.keys;
      const imported = new RegExp(`import \\{([^}]*)\\} from '[^']*/${keysFile.replace(/\./g, '\\.')}'`).exec(text);
      expect(imported, `${keysFile}: Einführung Feld für Feld, nicht als Ganzes`).not.toBeNull();
      const names = imported![1]!.split(',').map((n) => n.trim());
      expect(names).not.toContain('pc');
      const top = Object.keys(JSON.parse(readFileSync(join(KEYNIK_COPIES, keysFile), 'utf8')) as object);
      expect(top).toContain('pc');
      for (const n of names) expect(top, n).toContain(n);
    }
    const readers = sources.filter((f) => !isTest(f) && /import\.meta\.glob[^)]*layouts\/keynik/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(readers).toEqual(['dev/emulatorPc.ts']);
  });

  it('jede Belegung des Registers hat ihre Datei unter domain/layouts/ und ihre Kopien (Ausweis, Tastatur-Datei, Tasten-Datei, Protokoll)', () => {
    const registered = registeredLayoutIds();
    expect(registered.length).toBeGreaterThan(0);
    const registry = readFileSync(join(SRC, READERS.registry), 'utf8');
    for (const module of layoutModules()) expect(registry, relative(SRC, module)).toContain(`from './${relative(join(SRC, 'domain'), module)}'`);
    for (const module of layoutModules()) {
      const text = readFileSync(module, 'utf8');
      const layoutId = /layouts\/keynik\/([^'.]+)\.identity\.json'/.exec(text)![1]!;
      const id = identityIn(KEYNIK_COPIES, layoutId);
      expect(id.layout.id).toBe(layoutId);
      for (const f of [`${layoutId}.identity.json`, id.files.keys, id.files.board, id.files.protocol]) expect(existsSync(join(KEYNIK_COPIES, f)), f).toBe(true);
      for (const f of [`${layoutId}.identity.json`, id.files.keys, id.files.board]) expect(text, f).toContain(`layouts/keynik/${f}'`);
    }
    // die Beschreibung des Protokolls: eine Datei für alle, so heißt sie im Ausweis jeder Belegung
    for (const layoutId of copiedLayoutIds()) expect(identityIn(KEYNIK_COPIES, layoutId).files.protocol).toBe(READERS.protocolFile);
  });

  it('Kennungen, Namen und Dateinamen der Belegungen und Tastaturen stehen in keinem Dateinamen und keinem Code außer unter domain/layouts/, im Register und in den Kopien (Doku darf sie nennen)', () => {
    const layoutIds = copiedLayoutIds();
    expect(layoutIds.length).toBeGreaterThan(0);
    /** Kennungen der Tastaturen („keyboard.id“ der Ausweise): so geschrieben, wie sie heißen (der Name für Kinder in der Oberfläche schreibt sie anders) */
    const keyboards = layoutIds.map((v) => identityIn(KEYNIK_COPIES, v).keyboard.id);
    const root = resolve(SRC, '..');
    const skip = new Set([KEYNIK_COPIES, resolve(SRC, READERS.layouts), resolve(SRC, READERS.registry), resolve(root, 'node_modules'), resolve(root, 'dist'), resolve(root, 'coverage'), resolve(root, 'test-results'), resolve(root, 'playwright-report'), resolve(root, '.git'), resolve(root, '.cache'), resolve(root, 'docs'), resolve(root, 'layouts')]);
    const seen: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (skip.has(p)) continue;
        if (statSync(p).isDirectory()) {
          if (!name.startsWith('.') || name === '.github') walk(p);
        } else if (statSync(p).size < 2_000_000) seen.push(p);
      }
    };
    walk(root);
    // Doku (`*.md`, auch `AGENTS.md` und die READMEs der Kopien) darf die Belegung nennen
    const code = seen.filter((p) => !p.endsWith('.md') && !p.endsWith('package-lock.json'));
    const hits = code
      .filter((p) => {
        const text = readFileSync(p, 'utf8');
        const where = relative(root, p);
        return layoutIds.some((v) => new RegExp(v, 'i').test(where) || new RegExp(v, 'i').test(text)) || keyboards.some((k) => where.includes(k) || text.includes(k));
      })
      .map((p) => relative(root, p));
    expect(hits).toEqual([]);
  });

  it('keine unterstrichenen Textlinks mehr: Nebenaktionen sind Knöpfe der Klasse quiet', () => {
    const old = sources.filter((f) => /className="link\b/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(old).toEqual([]);
  });

  it('keine Emoji in den Quellen außer unter content/story/ (Funk, ADR-0006)', () => {
    const violations = sources
      .filter((f) => !relative(SRC, f).startsWith('content/story/'))
      .flatMap((f) => emojisIn(readFileSync(f, 'utf8')).map((e) => `${relative(SRC, f)}: ${e}`));
    expect(violations).toEqual([]);
  });

  it('Öffentliches Repository: keine Drehbücher unter docs/, kein Pfad auf ein Drehbuch', () => {
    const scripts = allFiles(DOCS)
      .filter((f) => /^story-(akt|auswertung)/.test(basename(f)))
      .map((f) => relative(DOCS, f));
    expect(scripts).toEqual([]);
    const path = ['docs', 'design', 'story-akt'].join('/'); // zusammengesetzt, damit diese Datei sich nicht selbst findet
    const mentions = [...files(SRC), ...allFiles(DOCS)].filter((f) => readFileSync(f, 'utf8').includes(path)).map((f) => relative(SRC, f));
    expect(mentions).toEqual([]);
  });
  it('die Erlaubnis wird nur aus dem Klick geholt: `request` nur in keyboardLink.ts (`connect`), das nur der Store-Aktion `connectKeyboard` dient, und die ruft nur der Knopf (ADR-0010)', () => {
    const using = (re: RegExp) => sources.filter((f) => !isTest(f) && re.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(using(/\.request\??\.?\(/)).toEqual(['app/keyboardLink.ts']);
    expect(using(/\bconnectKeyboard\b/)).toEqual(['app/store.ts', 'ui/components/KeyboardLink.tsx']);
    const button = readFileSync(join(SRC, 'ui/components/KeyboardLink.tsx'), 'utf8');
    expect([...button.matchAll(/\bconnectKeyboard\(\)/g)]).toHaveLength(1);
    expect(button).toMatch(/onClick=\{\(\) => void connectKeyboard\(\)\}/);
  });
  it('der Dialog des Browsers für Geräte (WebHID) steht nur in platform/webHid.ts: kein Dialog ohne Klick (ADR-0010)', () => {
    const hits = sources.filter((f) => !isTest(f) && /\brequestDevice\b/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f));
    expect(hits).toEqual(['platform/webHid.ts']);
  });
});
