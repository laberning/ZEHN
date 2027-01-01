// Gestalt der Bildschirmtastatur: die Reihen der normalen Form und wie viele Tastengrößen das Bild breit und hoch ist.
// Das Bild rechnet daraus seine Einheit (siehe `keyboard.css`, „Platz und Einheit“); nichts hängt an der Kennung einer Tastatur.

import { KEY_SIZE, SHIFT_CODE, type KeyboardLayout, type PhysicalKey, type Place } from '../../domain/keyboard.ts';
import { widthOf, type Cell } from './keyCells.ts';

/** Die Reihen der normalen Form: Zeichen-Tasten aus der Tastatur, dazu Tab, Umschalt, Strg … */
export function rowsOf(layout: KeyboardLayout): { cells: Cell[] }[] {
  const byCode = new Map(layout.keys.map((k) => [k.code, k]));
  const key = (code: string) => byCode.get(code) as PhysicalKey;
  const rowKeys = (row: number) => layout.keys.filter((k) => k.row === row);
  return [
    { cells: [...rowKeys(0), { code: 'Backspace', label: '⟵', w: 2 }] },
    { cells: [{ code: 'Tab', label: 'Tab', w: 1.5 }, ...rowKeys(1), { code: 'Enter', label: '⏎', w: 1.5 }] },
    { cells: [{ code: 'CapsLock', label: '⇪', w: 1.75 }, ...rowKeys(2), { code: 'Enter2', label: '', w: 1.25 }] },
    { cells: [{ code: SHIFT_CODE.left, label: '⇧', w: 1.25 }, ...rowKeys(3), { code: SHIFT_CODE.right, label: '⇧', w: 2.75 }] },
    {
      cells: [
        { code: 'ControlLeft', label: 'Strg', w: 1.5 },
        { code: 'MetaLeft', label: '', w: 1.25 },
        { code: 'AltLeft', label: 'Alt', w: 1.25 },
        key('Space'),
        { code: 'AltRight', label: 'Alt Gr', w: 1.25 },
        { code: 'MetaRight', label: '', w: 1.25 },
        { code: 'ControlRight', label: 'Strg', w: 1.5 },
      ],
    },
  ];
}

/** Wie viele Tastengrößen das Bild breit (`cols`) und hoch (`rows`) ist, ohne Abstände und Rand: breiteste Reihe und Zahl der Reihen, bei einer freien Form die Maße der Form */
export interface KeyGrid {
  cols: number;
  rows: number;
  /** Zeichen des längsten Namens ohne Trennstelle auf einer Taste ohne Zeichen (nur freie Formen, sonst 0); das Bild rechnet daraus, ab welcher Größe die Namen ihre Mindestschrift haben */
  names: number;
}

/** Spalten und Reihen einer Tastatur aus ihren Daten; `rows` sind ihre Reihen (`rowsOf`), bei einer freien Form leer */
export function gridOf(layout: KeyboardLayout, rows: readonly { cells: readonly Cell[] }[]): KeyGrid {
  const shape = layout.shape;
  if (shape) return { cols: round(shape.width / KEY_SIZE), rows: round(shape.height / KEY_SIZE), names: shape.nameWord ?? 0 };
  return { cols: Math.max(...rows.map((r) => r.cells.reduce((sum, c) => sum + widthOf(c), 0))), rows: rows.length, names: 0 };
}

/** Ein Rechteck im Bild in Tastengrößen, von der Ecke links oben der Form aus */
export interface Corner {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Die freie Ecke rechts unten einer freien Form: das größte Rechteck bis an ihren Rand, in dem keine Taste liegt (auf der Corne der Platz neben den
 * Daumentasten). Dort steht, was zum Bild gehört, aber keine Taste ist (`KeyboardLink`). Eine normale Form hat keine.
 */
export function cornerOf(layout: KeyboardLayout): Corner | undefined {
  const shape = layout.shape;
  if (!shape) return undefined;
  // Rechter und unterer Rand jeder Taste, gedrehte mit ihrem Umriss (gedreht wird um die Mitte)
  const edges = placesOf(layout).map((at) => {
    const [w, h, turn] = [KEY_SIZE * (at.w ?? 1), KEY_SIZE * (at.h ?? 1), ((at.rot ?? 0) * Math.PI) / 180];
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    return { right: at.x + w / 2 + (w * cos + h * sin) / 2, bottom: at.y + h / 2 + (w * sin + h * cos) / 2 };
  });
  // Das Rechteck beginnt unter einer Taste und rechts von allen, die tiefer reichen
  const free = edges.map(({ bottom: y }) => {
    const x = Math.max(0, ...edges.filter((e) => e.bottom > y).map((e) => e.right));
    return { x, y, w: shape.width - x, h: shape.height - y };
  });
  const best = free.filter((c) => c.w > 0 && c.h > 0).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return best && { x: round(best.x / KEY_SIZE), y: round(best.y / KEY_SIZE), w: round(best.w / KEY_SIZE), h: round(best.h / KEY_SIZE) };
}

/** Die Plätze aller Tasten einer freien Form, mit oder ohne Zeichen */
export const placesOf = (layout: KeyboardLayout): Place[] => [...layout.keys.map((k) => k.at as Place), ...(layout.shape?.extras.map((x) => x.at) ?? [])];

/** Auf drei Stellen: die Zahlen gehen als Variablen ins CSS und als Koordinaten ins Gehäuse */
export const round = (n: number) => Math.round(n * 1000) / 1000;
