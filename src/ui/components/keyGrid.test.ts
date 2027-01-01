import { describe, expect, it } from 'vitest';
import { BOARD_STANDARD, GERMAN, KEY_SIZE, STANDARD, createLayout, type Board } from '../../domain/keyboard.ts';
import { widthOf } from './keyCells.ts';
import { cornerOf, gridOf, rowsOf } from './keyGrid.ts';
import { ALL_KEYBOARD_LAYOUTS } from '../../domain/keyboards.ts';
import { KEYNIK_KEYBOARD } from '../../test/keyboard.ts';

const gridFor = (layout: Parameters<typeof rowsOf>[0]) => gridOf(layout, layout.shape ? [] : rowsOf(layout));

describe('gridOf: Spalten und Reihen aus den Daten der Tastatur', () => {
  it('normale Form: die breiteste Reihe in Tastenbreiten und fünf Reihen', () => {
    expect(gridFor(STANDARD)).toEqual({ cols: 15, rows: 5, names: 0 });
  });

  it('keine Reihe der normalen Form ist breiter als die Spalten, die Zahl der Reihen ist die der Reihen', () => {
    const rows = rowsOf(STANDARD);
    const widths = rows.map((r) => r.cells.reduce((sum, c) => sum + widthOf(c), 0));
    expect(Math.max(...widths)).toBe(gridFor(STANDARD).cols);
    expect(rows).toHaveLength(gridFor(STANDARD).rows);
  });

  it('freie Form: die Maße der Form in Tastengrößen, ohne dass die Kennung der Tastatur zählt', () => {
    const shape = KEYNIK_KEYBOARD.shape!;
    expect(gridFor(KEYNIK_KEYBOARD)).toEqual({ cols: Math.round((shape.width / KEY_SIZE) * 1000) / 1000, rows: Math.round((shape.height / KEY_SIZE) * 1000) / 1000, names: shape.nameWord });
    // eine andere freie Form (breiter, flacher) gibt andere Zahlen: alles kommt aus der Form
    const board: Board = { keys: BOARD_STANDARD.keys.map((k, i) => ({ ...k, at: { x: i, y: 0 } })), home: BOARD_STANDARD.home, shape: { width: 60, height: 1.86, extras: [] } };
    const wide = createLayout('standard', board, GERMAN);
    expect(gridFor(wide)).toEqual({ cols: 64.516, rows: 2, names: 0 });
  });
});

describe('cornerOf: die freie Ecke rechts unten', () => {
  it('eine normale Form hat keine', () => {
    expect(cornerOf(STANDARD)).toBeUndefined();
  });

  it('jede eingebaute Tastatur mit freier Form hat Platz für „Tastatur verbinden“: mindestens 3 × 1,2 Tasten', () => {
    const free = ALL_KEYBOARD_LAYOUTS.filter((k) => k.shape);
    expect(free.length).toBeGreaterThan(0);
    for (const k of free) {
      const corner = cornerOf(k)!;
      expect(corner.w, k.id).toBeGreaterThanOrEqual(3);
      expect(corner.h, k.id).toBeGreaterThanOrEqual(1.2);
    }
  });

  it('das größte Rechteck neben und unter den Tasten, gedrehte zählen mit ihrem Umriss', () => {
    const at = (x: number, y: number, rot = 0) => ({ x: x * KEY_SIZE, y: y * KEY_SIZE, rot });
    const make = (rot: number) => {
      // alle Tasten oben, eine reicht links unten tiefer
      const keys = BOARD_STANDARD.keys.map((k, i) => ({ ...k, at: i === 0 ? at(0, 1, rot) : at(i % 6, 0) }));
      return createLayout('standard', { keys, home: BOARD_STANDARD.home, shape: { width: 6 * KEY_SIZE, height: 3 * KEY_SIZE, extras: [] } }, GERMAN);
    };
    expect(cornerOf(make(0))).toEqual({ x: 1, y: 1, w: 5, h: 2 });
    expect(cornerOf(make(45))!.x).toBeCloseTo(0.5 + Math.SQRT1_2, 2);
  });
});
