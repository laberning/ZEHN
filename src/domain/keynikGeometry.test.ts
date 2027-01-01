// Die Lage der Tasten kommt aus der Tastatur-Datei des Projekts Keynik (Corne, 46 Tasten). Dieser Test hält die Zahlen als Soll-Tabelle fest: Lage, Größe
// und Drehung jeder der 46 Tasten, ihre Reihe und ihr Finger, die Grundstellungstasten und das Maß des Bildes, und dass alles im Bild liegt und sich spiegelt.
// Weicht die Quelle ab, wird nichts angepasst: Dann stimmt der Bau oder die Quelle nicht.

import { describe, expect, it } from 'vitest';
import { KEYNIK, KEYNIK_BOARD, KEYNIK_PLACES } from '../test/keyboard.ts';

/** x und y sind in den Daten auf Tausendstel gerundet: so viel Abweichung ist Rauschen der Gleitkommazahlen */
const NOISE = 1e-9;

/** Code, Reihe (0 Zahlenreihe bis 4 Daumen), Finger, dann x, y, Drehung (Grad), Höhe (Tasten): Tasten mit Zeichen auf der Grundebene, wie `KEYNIK_BOARD.keys` sie ordnet */
const EXPECTED_KEYS: readonly (readonly [string, number, string, number, number, number, number])[] = [
  ['KeyQ', 1, 'lPinky', 1, 0.38, 0, 1],
  ['KeyW', 1, 'lRing', 2, 0.13, 0, 1],
  ['KeyE', 1, 'lMiddle', 3, 0, 0, 1],
  ['KeyR', 1, 'lIndex', 4, 0.13, 0, 1],
  ['KeyT', 1, 'lIndex', 5, 0.25, 0, 1],
  ['KeyA', 2, 'lPinky', 1, 1.38, 0, 1],
  ['KeyS', 2, 'lRing', 2, 1.13, 0, 1],
  ['KeyD', 2, 'lMiddle', 3, 1, 0, 1],
  ['KeyF', 2, 'lIndex', 4, 1.13, 0, 1],
  ['KeyG', 2, 'lIndex', 5, 1.25, 0, 1],
  ['KeyZ', 3, 'lPinky', 1, 2.38, 0, 1],
  ['KeyX', 3, 'lRing', 2, 2.13, 0, 1],
  ['KeyC', 3, 'lMiddle', 3, 2, 0, 1],
  ['KeyV', 3, 'lIndex', 4, 2.13, 0, 1],
  ['KeyB', 3, 'lIndex', 5, 2.25, 0, 1],
  ['Tab', 1, 'lPinky', 0, 0.38, 0, 1],
  ['Space', 4, 'lThumb', 5.75, 3.2, 30, 1.5],
  ['KeyY', 1, 'rIndex', 8.96, 0.25, 0, 1],
  ['KeyU', 1, 'rIndex', 9.96, 0.13, 0, 1],
  ['KeyI', 1, 'rMiddle', 10.96, 0, 0, 1],
  ['KeyO', 1, 'rRing', 11.96, 0.13, 0, 1],
  ['KeyP', 1, 'rPinky', 12.96, 0.38, 0, 1],
  ['BracketLeft', 1, 'rPinky', 13.96, 0.38, 0, 1],
  ['Minus', 2, 'rIndex', 7.98, 1.755, 0, 1],
  ['KeyH', 2, 'rIndex', 8.96, 1.25, 0, 1],
  ['KeyJ', 2, 'rIndex', 9.96, 1.13, 0, 1],
  ['KeyK', 2, 'rMiddle', 10.96, 1, 0, 1],
  ['KeyL', 2, 'rRing', 11.96, 1.13, 0, 1],
  ['Semicolon', 2, 'rPinky', 12.96, 1.38, 0, 1],
  ['Quote', 2, 'rPinky', 13.96, 1.38, 0, 1],
  ['KeyN', 3, 'rIndex', 8.96, 2.25, 0, 1],
  ['KeyM', 3, 'rIndex', 9.96, 2.13, 0, 1],
  ['Comma', 3, 'rMiddle', 10.96, 2, 0, 1],
  ['Period', 3, 'rRing', 11.96, 2.13, 0, 1],
  ['Slash', 3, 'rPinky', 12.96, 2.38, 0, 1],
  ['ThumbArrows', 4, 'rThumb', 9.360000000000001, 3.27, -15, 1],
  ['Backspace', 4, 'rThumb', 10.45, 3.16, 0, 1],
];

/** Code, Beschriftung, dann x, y, Drehung, Höhe: Tasten ohne Zeichen (`KEYNIK_BOARD.shape.extras`) */
const EXPECTED_EXTRAS: readonly (readonly [string, string, number, number, number, number])[] = [
  ['Escape', 'Esc', 5.98, 0.755, 0, 1],
  ['ControlLeft', 'Strg', 0, 1.38, 0, 1],
  ['LayerNumbers', 'Zahlen', 3.51, 3.16, 0, 1],
  ['ShiftLeft', '⇧', 0, 2.38, 0, 1],
  ['AltLeft', 'Alt', 5.98, 1.755, 0, 1],
  ['MetaLeft', 'Win', 7.98, 0.755, 0, 1],
  ['LayerSymbols', 'Symbole', 4.6, 3.27, 15, 1],
  ['ShiftRight', '⇧', 13.96, 2.38, 0, 1],
  ['Enter', '⏎', 8.21, 3.2, -30, 1.5],
];

const EXPECTED_HOME = { lPinky: 'KeyA', lRing: 'KeyS', lMiddle: 'KeyD', lIndex: 'KeyF', lThumb: 'Space', rIndex: 'KeyJ', rMiddle: 'KeyK', rRing: 'KeyL', rPinky: 'Semicolon', rThumb: 'Enter' };

describe('Lage der Tasten der Corne: aus den Daten, gegen die Soll-Tabelle', () => {
  it('die Maße des Bildes', () => {
    expect(KEYNIK_BOARD.shape).toMatchObject({ width: 14.96, height: 4.85 });
  });

  it('46 Tasten, 37 mit Zeichen und 9 ohne', () => {
    expect(EXPECTED_KEYS.length + EXPECTED_EXTRAS.length).toBe(46);
    expect(KEYNIK_BOARD.keys).toHaveLength(EXPECTED_KEYS.length);
    expect(KEYNIK_BOARD.shape!.extras).toHaveLength(EXPECTED_EXTRAS.length);
    expect(KEYNIK_PLACES).toHaveLength(46);
  });

  it.each(EXPECTED_KEYS)('%s: Reihe %i, Finger %s, Lage %f %f, Drehung %f, Höhe %f', (code, row, finger, x, y, rot, h) => {
    const key = KEYNIK_BOARD.keys.find((k) => k.code === code)!;
    expect(key.row).toBe(row);
    expect(key.finger).toBe(finger);
    expect(Math.abs(key.at!.x - x)).toBeLessThan(NOISE);
    expect(Math.abs(key.at!.y - y)).toBeLessThan(NOISE);
    expect(key.at!.rot ?? 0).toBe(rot);
    expect(key.at!.h ?? 1).toBe(h);
  });

  it.each(EXPECTED_EXTRAS)('%s (%s): Lage %f %f, Drehung %f, Höhe %f', (code, label, x, y, rot, h) => {
    const extra = KEYNIK_BOARD.shape!.extras.find((e) => e.code === code)!;
    expect(extra.label).toBe(label);
    expect(Math.abs(extra.at.x - x)).toBeLessThan(NOISE);
    expect(Math.abs(extra.at.y - y)).toBeLessThan(NOISE);
    expect(extra.at.rot ?? 0).toBe(rot);
    expect(extra.at.h ?? 1).toBe(h);
  });

  it('die Grundstellungstasten der Finger', () => {
    expect(KEYNIK_BOARD.home).toEqual(EXPECTED_HOME);
  });

  it('die Daten tragen die Lage aller 46 Tasten und rechnen mit Tausendsteln; die Reihenfolge der Plätze ist die der Dateien', () => {
    expect(KEYNIK.keyboard.keys).toHaveLength(46);
    for (const k of KEYNIK.keyboard.keys) {
      expect(Math.round(k.x * 1000) / 1000).toBe(k.x);
      expect(Math.round(k.y * 1000) / 1000).toBe(k.y);
    }
    expect(KEYNIK_PLACES.map((p) => p.index)).toEqual(KEYNIK.keyboard.keys.map((_, i) => i));
  });

  it('je Hälfte 3 Reihen mit 6 Spalten, zwei Innentasten und drei Daumentasten: jeder Code nur einmal', () => {
    const codes = [...KEYNIK_BOARD.keys.map((k) => k.code), ...KEYNIK_BOARD.shape!.extras.map((x) => x.code)];
    expect(new Set(codes).size).toBe(46);
    expect(KEYNIK_BOARD.keys.filter((k) => k.finger === 'lThumb' || k.finger === 'rThumb').map((k) => k.code).sort()).toEqual(['Backspace', 'Space', 'ThumbArrows']);
  });

  it('alle Plätze liegen im Bild, die rechte Hälfte spiegelt die linke, nur die inneren Daumentasten sind gedreht und höher', () => {
    const { width, height } = KEYNIK_BOARD.shape!;
    const all = [...KEYNIK_BOARD.keys.map((k) => k.at!), ...KEYNIK_BOARD.shape!.extras.map((x) => x.at)];
    for (const p of all) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + 0.93).toBeLessThanOrEqual(width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y + 0.93 * (p.h ?? 1)).toBeLessThanOrEqual(height);
    }
    const at = (code: string) => [...KEYNIK_BOARD.keys.map((k) => ({ code: k.code, at: k.at! })), ...KEYNIK_BOARD.shape!.extras].find((k) => k.code === code)!.at;
    expect(at('KeyF').x + at('KeyJ').x).toBeCloseTo(13.96, 5); // F und J liegen gespiegelt (Spalte 4 von außen)
    expect(at('Space')).toMatchObject({ rot: 30, h: 1.5 }); // links innen
    expect(at('Enter')).toMatchObject({ rot: -30, h: 1.5 }); // rechts innen
    expect(at('Space').x + at('Enter').x).toBeCloseTo(13.96, 5);
    expect(at('KeyA').rot).toBeUndefined();
    expect(at('KeyF').y).toBeLessThan(at('KeyA').y); // der Mittelfinger steht am höchsten, der kleine Finger tiefer
    expect(at('KeyD').y).toBeLessThan(at('KeyF').y);
  });
});
