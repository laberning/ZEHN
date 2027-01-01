// Das Register der Belegungen (ADR-0009): was es kennt, die Suche nach der Kennzahl, die Wahl der Belegung nach dem Ausweis der Tastatur und was ein Register verlangt.
// Ein Test-Register aus der Standardbelegung und einer abgewandelten steht für ein Spiel mit mehreren Belegungen. Kennungen, Namen und Kennzahlen kommen aus den Ausweisen.

import { describe, expect, it } from 'vitest';
import { identityOf, textOf } from '../test/keynikFiles.ts';
import { BUILT_LAYOUTS, buildKeynik, builtFor, builtOf, type BuiltLayout } from './keynikBoard.ts';
import { layoutOf } from './keyboards.ts';
import { createRegistry, DEFAULT_LAYOUT, layoutByHash, KEYNIK_LAYOUTS } from './layoutRegistry.ts';
import { type KeynikData } from './keynikData.ts';

/** Eine Kennzahl, die keine Belegung trägt */
const UNKNOWN = Math.max(...KEYNIK_LAYOUTS.map((l) => l.identity.hash)) + 1;
/** Eine zweite Belegung der Tastatur der Standardbelegung: eigene Kennung, eigener Name, eigene Kennzahl, und q und w tauschen die Plätze */
const data: KeynikData = (() => {
  const base = DEFAULT_LAYOUT.layers.find((l) => l.id === DEFAULT_LAYOUT.base)!;
  const tokens = base.tokens.map((t) => (t === 'q' ? 'w' : t === 'w' ? 'q' : t));
  return {
    ...DEFAULT_LAYOUT,
    id: 'zwilling',
    name: 'Zwilling',
    identity: { name: 'Zwilling', revision: 1, hash: UNKNOWN + 1 },
    layers: DEFAULT_LAYOUT.layers.map((l) => (l === base ? { ...l, tokens } : l)),
    typing: { ...DEFAULT_LAYOUT.typing, q: DEFAULT_LAYOUT.typing.w!, w: DEFAULT_LAYOUT.typing.q! },
  };
})();
const own = data.identity;
const built: BuiltLayout = { ...buildKeynik(data), data };
/** Ein Register, wie es ein Spiel mit zwei Belegungen hätte */
const registry = createRegistry([DEFAULT_LAYOUT, data]);
const both = [BUILT_LAYOUTS[0]!, built];

describe('das Register des Spiels', () => {
  it('jede Belegung steht mit Kennzahl, Name, Fassungsnummer und Tastatur so da wie im Ausweis der Kopie, nicht als Zahl im Code', () => {
    for (const l of KEYNIK_LAYOUTS) {
      const raw = JSON.parse(textOf(`${l.id}.identity.json`)) as { layout: { id: string }; this_layout: { layout_name: string; layout_revision: number; layout_hash: number } };
      expect(l.id).toBe(raw.layout.id);
      expect(l.name, l.id).toBe(raw.this_layout.layout_name); // der Name ist der, den die Firmware meldet
      expect(l.identity, l.id).toEqual({ name: raw.this_layout.layout_name, revision: raw.this_layout.layout_revision, hash: raw.this_layout.layout_hash });
      expect(l.keyboard.id).toBe(identityOf(l.id).keyboard.id);
      expect(l.keyboard.name).toBe(identityOf(l.id).keyboard.name);
    }
  });

  it('die erste Belegung ist die Standardbelegung; die Suche findet jede nach ihrer Kennzahl', () => {
    expect(KEYNIK_LAYOUTS[0]).toBe(DEFAULT_LAYOUT);
    for (const l of KEYNIK_LAYOUTS) expect(layoutByHash(l.identity.hash)).toBe(l);
  });

  it('jede andere Kennzahl ist unbekannt: Standardbelegung, keine Meldung; die Tastatur `standard` bleibt, wie sie ist', () => {
    const corne = layoutOf({ keyboard: 'corne' }, null);
    expect(corne).toBe(BUILT_LAYOUTS[0]!.layout);
    for (const hash of [UNKNOWN, 0, 1]) {
      expect(layoutByHash(hash), String(hash)).toBeUndefined();
      expect(layoutOf({ keyboard: 'corne' }, { hash })).toBe(corne);
    }
    expect(layoutOf({ keyboard: 'corne' }, { hash: DEFAULT_LAYOUT.identity.hash })).toBe(corne);
    expect(layoutOf({ keyboard: 'standard' }, { hash: DEFAULT_LAYOUT.identity.hash }).id).toBe('standard');
  });
});

describe('ein Register mit mehreren Belegungen', () => {
  it('findet beide nach der Kennzahl; die erste ist die Standardbelegung', () => {
    expect(layoutByHash(own.hash, registry)).toBe(data);
    expect(layoutByHash(DEFAULT_LAYOUT.identity.hash, registry)).toBe(DEFAULT_LAYOUT);
    expect(layoutByHash(UNKNOWN, registry)).toBeUndefined();
    expect(registry[0]).toBe(DEFAULT_LAYOUT);
  });

  it('verlangt eigene Namen und Kennzahlen und ist nie leer', () => {
    expect(() => createRegistry([])).toThrow('leer');
    expect(() => createRegistry([data, data])).toThrow('denselben Namen, dieselbe Kennzahl');
    expect(() => createRegistry([data, { ...DEFAULT_LAYOUT, identity: { ...DEFAULT_LAYOUT.identity, hash: own.hash } }])).toThrow('denselben Namen, dieselbe Kennzahl');
  });

  it('die Wahl nach dem Ausweis: die Belegung mit der gemeldeten Kennzahl; unbekannt oder ohne Ausweis die erste', () => {
    expect(builtFor({ hash: own.hash }, both)).toBe(built);
    expect(builtFor({ hash: DEFAULT_LAYOUT.identity.hash }, both)).toBe(both[0]);
    expect(builtFor({ hash: UNKNOWN }, both)).toBe(both[0]);
    expect(builtFor(null, both)).toBe(both[0]);
    expect(builtFor(undefined, both)).toBe(both[0]);
  });

  it('builtOf findet die gebaute Belegung zu einer Tastatur', () => {
    expect(builtOf(built.layout, both)).toBe(built);
    expect(builtOf(layoutOf({ keyboard: 'standard' }, null), both)).toBeUndefined();
  });
});

describe('zwei Belegungen auf einer Tastatur', () => {
  it('das Register nimmt beide, findet jede nach ihrer Kennzahl, und beide haben dieselbe Tastatur', () => {
    const r = createRegistry([DEFAULT_LAYOUT, data]);
    expect(layoutByHash(data.identity.hash, r)).toBe(data);
    expect(layoutByHash(DEFAULT_LAYOUT.identity.hash, r)).toBe(DEFAULT_LAYOUT);
    expect(data.keyboard).toBe(DEFAULT_LAYOUT.keyboard);
  });

  it('beide werden gebaut, mit derselben Form und jede mit ihrer eigenen Belegung', () => {
    const a = { ...buildKeynik(DEFAULT_LAYOUT), data: DEFAULT_LAYOUT };
    const b = { ...buildKeynik(data), data: data };
    expect(b.board.shape!.width).toBe(a.board.shape!.width);
    expect(b.places.map((p) => p.finger)).toEqual(a.places.map((p) => p.finger));
    // q liegt, wo in der anderen Belegung w liegt, mit dem Finger dieses Platzes
    expect(b.layout.keystrokeFor('q')?.key.at).toEqual(a.layout.keystrokeFor('w')?.key.at);
    expect(b.layout.keystrokeFor('q')?.key.finger).toBe(a.layout.keystrokeFor('w')?.key.finger);
    expect(b.layout.keystrokeFor('q')?.key.at).not.toEqual(a.layout.keystrokeFor('q')?.key.at);
    expect(builtFor(data.identity, [a, b])).toBe(b);
    expect(builtFor(DEFAULT_LAYOUT.identity, [a, b])).toBe(a);
  });

  it('nennen zwei Belegungen dieselbe Kennung, aber die Dateien beschreiben die Tastatur verschieden, lehnt das Register ab', () => {
    const different = { ...data, keyboard: { ...data.keyboard, name: 'Anders' } };
    expect(() => createRegistry([DEFAULT_LAYOUT, different])).toThrow(`nennen dieselbe Tastatur (${DEFAULT_LAYOUT.keyboard.id}), aber ihre Dateien beschreiben sie verschieden`);
    // mit eigener Kennung ist es eine andere Tastatur: Das Register nimmt beide
    const other = { ...different, keyboard: { ...different.keyboard, id: 'andere-tastatur' } };
    expect(createRegistry([DEFAULT_LAYOUT, other])).toEqual([DEFAULT_LAYOUT, other]);
  });
});
