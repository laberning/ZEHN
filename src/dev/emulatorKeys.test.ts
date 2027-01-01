import { describe, expect, it } from 'vitest';
import { EMPTY_STATE, convertReport, reportOf, type ConvertState, type KeySpec } from './emulatorKeys.ts';
import { pcFor, readPc } from './emulatorPc.ts';
import { DEFAULT_LAYOUT } from '../domain/layoutRegistry.ts';
import { identityOf, textOf } from '../test/keynikFiles.ts';

/** Was der Rechner aus dem Bericht macht: `pc` der Tasten-Datei der Standardbelegung; im Test steht keine eigene Tabelle */
const PC = pcFor(undefined);

const SHIFT = 0x02;
const RALT = 0x40;
const CTRL = 0x01;
const ALT = 0x04;

/** Spielt Berichte hintereinander ab und sammelt `type code key` */
function play(...reports: number[][]): string[] {
  let state: ConvertState = EMPTY_STATE;
  const out: KeySpec[] = [];
  for (const r of reports) {
    const next = convertReport(PC, state, reportOf(r));
    state = next.state;
    out.push(...next.events);
  }
  return out.map((e) => `${e.type} ${e.code} ${e.key}`);
}

describe('convertReport', () => {
  it('Buchstabe drücken und loslassen', () => {
    expect(play([0, 0, 4], [0, 0])).toEqual(['keydown KeyA a', 'keyup KeyA a']);
  });
  it('Y und Z: der Platz bleibt, das Zeichen ist deutsch', () => {
    expect(play([0, 0, 28])).toEqual(['keydown KeyY z']);
    expect(play([0, 0, 29])).toEqual(['keydown KeyZ y']);
  });
  it('Shift kommt vor der Taste und geht nach ihr', () => {
    expect(play([SHIFT, 0], [SHIFT, 0, 4], [SHIFT, 0], [0, 0])).toEqual(['keydown ShiftLeft Shift', 'keydown KeyA A', 'keyup KeyA A', 'keyup ShiftLeft Shift']);
  });
  it('Shift und Taste im selben Bericht', () => {
    const [a, b] = play([SHIFT, 0, 36]);
    expect([a, b]).toEqual(['keydown ShiftLeft Shift', 'keydown Digit7 /']);
  });
  it('AltGr (Alt rechts) schreibt das Zeichen der dritten Ebene', () => {
    expect(play([RALT, 0, 36])).toEqual(['keydown AltRight AltGraph', 'keydown Digit7 {']);
  });
  it('Strg + Alt zählt wie AltGr, Strg allein ist ein Kürzel', () => {
    expect(play([CTRL | ALT, 0, 20]).at(-1)).toBe('keydown KeyQ @');
    expect(play([CTRL, 0, 4]).at(-1)).toBe('keydown KeyA a');
  });
  it('Tottaste: Dead, dann mit Leertaste das fertige Zeichen', () => {
    expect(play([0, 0, 53], [0, 0], [0, 0, 44])).toEqual(['keydown Backquote Dead', 'keyup Backquote Dead', 'keydown Space ^']);
    expect(play([SHIFT, 0, 46], [0, 0], [0, 0, 44]).filter((s) => s.startsWith('keydown Space'))).toEqual(['keydown Space `']);
  });
  it('Shift + ^ ist keine Tottaste: ° kommt gleich', () => {
    expect(play([SHIFT, 0, 53], [SHIFT, 0], [0, 0, 44])).toEqual(['keydown ShiftLeft Shift', 'keydown Backquote °', 'keyup Backquote °', 'keyup ShiftLeft Shift', 'keydown Space  ']);
  });
  it('Shift geht und eine Taste kommt im selben Bericht: erst Shift los, dann die Taste ohne Shift', () => {
    expect(play([SHIFT, 0, 4], [0, 0, 5])).toEqual(['keydown ShiftLeft Shift', 'keydown KeyA A', 'keyup KeyA A', 'keyup ShiftLeft Shift', 'keydown KeyB b']);
  });
  it('nach einer Tottaste setzt ein Buchstabe sich mit ihr zusammen (NFC), jede andere Taste mit Zeichen schreibt erst das der Tottaste und dann ihr eigenes', () => {
    expect(play([0, 0, 53], [0, 0], [0, 0, 8]).filter((s) => s.startsWith('keydown')).slice(-1)).toEqual(['keydown KeyE ê']);
    expect(play([0, 0, 46], [0, 0], [0, 0, 8]).filter((s) => s.startsWith('keydown')).slice(-1)).toEqual(['keydown KeyE é']);
    expect(play([SHIFT, 0, 46], [0, 0], [0, 0, 8]).filter((s) => s.startsWith('keydown')).slice(-1)).toEqual(['keydown KeyE è']);
    // ein Zeichen, das sich nicht verbindet (^ und k): beide, nacheinander
    expect(play([0, 0, 53], [0, 0], [0, 0, 14]).filter((s) => s.startsWith('keydown')).slice(-2)).toEqual(['keydown KeyK ^', 'keydown KeyK k']);
    // eine Taste ohne Zeichen verwirft die Tottaste
    expect(play([0, 0, 53], [0, 0], [0, 0, 40], [0, 0], [0, 0, 44]).filter((s) => s.startsWith('keydown')).slice(-2)).toEqual(['keydown Enter Enter', 'keydown Space  ']);
  });
  it('die Tasten und Zeichen kommen aus pc: AltGr, Ziffernblock mit NumLock, Namen von Tasten ohne Zeichen', () => {
    expect(play([RALT, 0, 8]).at(-1)).toBe('keydown KeyE €');
    expect(play([RALT, 0, 16]).at(-1)).toBe('keydown KeyM µ');
    expect(play([RALT, 0, 31]).at(-1)).toBe('keydown Digit2 ²');
    expect(play([RALT, 0, 32]).at(-1)).toBe('keydown Digit3 ³');
    expect(play([RALT, 0, 5]).at(-1)).toBe('keydown KeyB Unidentified'); // `null` in pc: das System schreibt dort nichts, es kommt kein Zeichen an (kein Rückfall auf `b`)
    expect(play([0, 0, 98, 99, 87]).filter((s) => s.startsWith('keydown'))).toEqual(['keydown Numpad0 0', 'keydown NumpadDecimal ,', 'keydown NumpadAdd +']);
    expect(play([0, 0, 101, 70]).filter((s) => s.startsWith('keydown'))).toEqual(['keydown ContextMenu ContextMenu', 'keydown PrintScreen PrintScreen']);
  });
  it('jeder Eintrag von pc ist vollständig; ein fehlendes Feld nennt Datei und Stelle', () => {
    const keys = JSON.parse(textOf(identityOf(DEFAULT_LAYOUT.id).files.keys)) as { pc: { usages: Record<string, Record<string, unknown>>; dead: Record<string, unknown>[] } };
    expect(readPc(keys.pc).usages.size).toBe(Object.keys(keys.pc.usages).length);
    expect(readPc(keys.pc).dead.length).toBe(keys.pc.dead.length);
    const without = (field: string) => ({ ...keys.pc, usages: { ...keys.pc.usages, 4: Object.fromEntries(Object.entries(keys.pc.usages['4']!).filter(([k]) => k !== field)) } });
    expect(() => readPc(without('code'), 'x.keys.json')).toThrow('x.keys.json, pc > usages > 4 > code');
    expect(() => readPc({ ...keys.pc, dead: [{ code: 'Backquote' }] }, 'x.keys.json')).toThrow('x.keys.json, pc > dead > 0 > shift');
    expect(() => readPc({ usages: keys.pc.usages }, 'x.keys.json')).toThrow('x.keys.json, pc > dead');
    expect(() => readPc(null, 'x.keys.json')).toThrow('x.keys.json, pc');
  });
  it('Sondertasten, Pfeile, F-Tasten, Ziffernblock', () => {
    expect(play([0, 0, 40, 41, 42, 82, 58, 89]).filter((s) => s.startsWith('keydown'))).toEqual([
      'keydown Enter Enter',
      'keydown Escape Escape',
      'keydown Backspace Backspace',
      'keydown ArrowUp ArrowUp',
      'keydown F1 F1',
      'keydown Numpad1 1',
    ]);
  });
  it('gehaltene Taste meldet nichts doppelt; unbekannte Codes werden übergangen', () => {
    expect(play([0, 0, 4], [0, 0, 4], [0, 0, 4, 250])).toEqual(['keydown KeyA a']);
  });
});
