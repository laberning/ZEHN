import { describe, expect, it } from 'vitest';
import { UMLAUTE_GROSS } from '../../domain/keyboard.ts';
import type { Seal } from '../../domain/mastery.ts';
import type { PlaceLabel } from '../../domain/keynikState.ts';
import { keyFace, type FaceView } from './keyFace.ts';
import type { Cell } from './keyCells.ts';
import { layerLevel } from './keyLevel.ts';

const seal = (key: string, secured = false): Seal => ({ key, training: { value: 1, open: true }, precision: { value: 0, open: secured }, tempo: { value: 0, open: secured }, secured }) as Seal;
const rings = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, seal(k)]));

const ue: Cell = { code: 'BracketLeft', row: 1, base: 'ü', shift: 'Ü', finger: 'rPinky' };
const sz: Cell = { code: 'Minus', row: 0, base: 'ß', shift: '?', finger: 'rPinky' };
/** Die Rücktaste der Keynik-Tastatur: ein Zeichen nur mit Umschalt */
const rubout: Cell = { code: 'Backspace', row: 0, base: '', shift: '!', label: '⟵', finger: 'rPinky' };
const space: Cell = { code: 'Space', row: 4, base: ' ', finger: 'lThumb' };
const shift: Cell = { code: 'ShiftLeft', label: '⇧' };
const tab: Cell = { code: 'Tab', label: 'Tab', layerNames: { LayerNumbers: 'Tab' } };

const view = (more: Partial<FaceView> = {}): FaceView => ({ level: 'base', hold: false, ...more });
const live = (label: Partial<PlaceLabel>, more: Partial<FaceView> = {}): FaceView => view({ shown: { kind: 'char', text: '', active: false, finger: 'rPinky', ...label }, ...more });

describe('keyFace: die Siegel hängen an der Taste', () => {
  it('Ä Ö Ü (gemeinsames Siegel) und ? auf ß: derselbe Ring mit und ohne Verbindung, in Ruhe und mit Shift', () => {
    const r = rings(UMLAUTE_GROSS, '?');
    for (const [cell, plain, shifted] of [[ue, 'ü', 'Ü'], [sz, 'ß', '?']] as const) {
      const expected = keyFace(cell, view({ rings: r })).seal;
      expect(expected).toBeDefined();
      expect(keyFace(cell, view({ rings: r, level: 'shift' })).seal).toBe(expected);
      expect(keyFace(cell, live({ text: plain }, { rings: r })).seal).toBe(expected);
      expect(keyFace(cell, live({ text: shifted }, { rings: r })).seal).toBe(expected);
    }
  });

  it('auf einer anderen Ebene gilt nur das Siegel des Zeichens dort', () => {
    const cell: Cell = { ...sz, layers: { LayerNumbers: ':' } };
    const r = rings('ß', ':');
    expect(keyFace(cell, view({ rings: r, level: layerLevel('LayerNumbers') })).seal?.key).toBe(':');
    expect(keyFace(cell, live({ text: ':', onLayer: true }, { rings: r })).seal?.key).toBe(':');
    expect(keyFace(cell, live({ text: ':', onLayer: true }, { rings: rings('ß') })).seal).toBeUndefined();
  });

  it('das erste offene Siegel geht vor dem gesicherten', () => {
    expect(keyFace(sz, view({ rings: { ß: seal('ß', true), '?': seal('?') } })).seal?.key).toBe('?');
  });
});

describe('keyFace: benannte Tasten ohne tippbares Zeichen sind grau, mit und ohne Verbindung', () => {
  const learned = new Set(['!']);

  it('die Rücktaste ist in Ruhe grau (das ! steht klein darüber, sein Ring bleibt), mit Shift eine Zeichentaste', () => {
    const rest = keyFace(rubout, view({ learned, rings: rings('!') }));
    expect(rest).toMatchObject({ kind: 'name', main: '⟵', shift: '!', tone: 'deco', seal: { key: '!' } });
    expect(rest.finger).toBeUndefined();
    expect(keyFace(rubout, live({ kind: 'name', text: '⟵' }, { learned, rings: rings('!') }))).toMatchObject({ kind: 'name', tone: 'deco', seal: { key: '!' } });
    expect(keyFace(rubout, view({ learned, level: 'shift' }))).toMatchObject({ kind: 'char', main: '!', tone: 'learned', finger: 'rPinky' });
    expect(keyFace(rubout, live({ text: '!' }, { learned }))).toMatchObject({ tone: 'learned', finger: 'rPinky' });
  });

  it('die Wärmekarte färbt die Rücktaste weiter aus dem !, sobald es gemessen wird', () => {
    expect(keyFace(rubout, view({ heat: { '!': 0.5 } })).tone).toEqual({ heat: 0.5 });
    expect(keyFace(rubout, view({ heat: { '!': null } })).tone).toBe('measuring');
    expect(keyFace(rubout, view({ heat: {} })).tone).toBe('deco');
  });

  it('Tab, auch auf einer Ebene', () => {
    expect(keyFace(tab, view({ level: layerLevel('LayerNumbers') }))).toMatchObject({ kind: 'name', main: 'Tab', tone: 'deco' });
    expect(keyFace(tab, live({ kind: 'name', text: 'Tab', onLayer: true }))).toMatchObject({ kind: 'name', tone: 'deco' });
  });

  it('die Umschalttaste leuchtet mit ihrer Lerneinheit, mit und ohne Verbindung gleich', () => {
    const more = { learnedUnits: new Set(['shift-left']), rings: rings('shift-left') };
    for (const face of [keyFace(shift, view(more)), keyFace(shift, live({ kind: 'name', text: '⇧' }, more))]) expect(face).toMatchObject({ kind: 'name', main: '⇧', tone: 'deco-learned', seal: { key: 'shift-left' } });
  });

  it('die Leertaste schreibt ein Zeichen: sie ist auch ohne Aufschrift keine graue Taste', () => {
    const learnedNothing = new Set<string>();
    expect(keyFace(space, view({ learned: learnedNothing }))).toMatchObject({ tone: 'learned' });
    expect(keyFace(space, live({ kind: 'name', text: '' }, { learned: learnedNothing }))).toMatchObject({ tone: 'learned' });
  });
});

describe('keyFace: Schloss und „halten“', () => {
  it('ohne Verbindung: offen auf jeder Taste, die einrastet, außer auf der Haltetaste der gezeigten Ebene (wie mit Verbindung)', () => {
    const cell: Cell = { code: 'LayerNumbers', label: 'Zahlen', layerLocks: ['LayerNumbers', 'LayerSymbols'] };
    expect(keyFace(cell, view({ level: layerLevel('LayerSymbols') })).lock).toBe('open');
    expect(keyFace(cell, view({ level: layerLevel('LayerNumbers') })).lock).toBeUndefined();
    expect(keyFace(cell, view({})).lock).toBeUndefined();
  });

  it('mit Verbindung: an und eingerastet zeigt das geschlossene Schloss; „halten“ entfällt, sobald die Ebene an ist', () => {
    const cell: Cell = { code: 'LayerNumbers', label: 'Zahlen' };
    expect(keyFace(cell, live({ kind: 'name', text: 'Zahlen', active: true, locked: true }))).toMatchObject({ lock: 'closed', active: true });
    expect(keyFace(cell, live({ kind: 'name', text: 'Zahlen', lockKey: true }))).toMatchObject({ lock: 'open' });
    expect(keyFace(cell, live({ kind: 'name', text: 'Zahlen' }, { hold: true })).hold).toBe(true);
    expect(keyFace(cell, live({ kind: 'name', text: 'Zahlen', active: true }, { hold: true })).hold).toBe(false);
  });
});
