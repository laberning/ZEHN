// Umriss des Gehäuses der Bildschirmtastatur, aus den Daten der Tastatur: Flächen in Tastengrößen von der Ecke links oben der Tasten aus
// (wie `cornerOf`). `KeyboardCase` zeichnet sie; nichts hängt an der Kennung einer Tastatur.

import { KEY_SIZE, type KeyboardLayout, type Place } from '../../domain/keyboard.ts';
import { gridOf, placesOf, round, rowsOf } from './keyGrid.ts';

/** Eine Fläche des Umrisses: ein Vieleck oder ein abgerundetes Rechteck, um seine Mitte gedreht (`rot` in Grad) */
export type CaseShape =
  | { kind: 'polygon'; points: readonly (readonly [number, number])[] }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; rot?: number };

export interface KeyCase {
  /** Breite und Höhe der Tasten in Tastengrößen (`gridOf`); die Flächen dürfen darüber hinausragen */
  cols: number;
  rows: number;
  /** Zusammen ergeben sie den Umriss; sie überlappen sich */
  shapes: readonly CaseShape[];
  /** Schrauben im Rand */
  screws: readonly (readonly [number, number])[];
  /** Plätze von Krümels drei runden Lampen: bei der normalen Form oben in der Mitte, bei einer freien Form nur auf der linken Hälfte */
  lamps: readonly (readonly [number, number])[];
}

/** Rand des Gehäuses um die Tasten der normalen Form (so viel wie der Innenabstand des Rahmens, `--kb-pad` in `keyboard.css`) */
export const CASE_MARGIN = 0.26;
/** Schräge Ecken der normalen Form */
const CHAMFER = 0.36;
/** Flache Erhebung oben in der Mitte: halbe Breite oben, Höhe (zugleich Länge ihrer Schrägen) */
const BUMP = { half: 1.75, height: 0.2 };
/** Rand und Rundung um jede Taste einer freien Form */
const KEY_MARGIN = 0.24;
const KEY_RADIUS = 0.16;
/** Erhöhung einer Hälfte über ihrer innersten, nicht gedrehten Spalte: Breite und wie weit sie über deren oberste Taste reicht */
const HUMP = { w: 1.48, rise: 0.6, h: 1 };
/** Abstand der Lampen voneinander; Höhe in der Erhebung der normalen Form (von den Tasten aus), über der obersten Taste einer Hälfte */
const LAMPS = { plate: { gap: 0.435, y: 0.02 - CASE_MARGIN }, hump: { gap: 0.304, above: 0.31 } };

const lampRow = (x: number, y: number, gap: number): [number, number][] => [-1, 0, 1].map((n) => [round(x + n * gap), round(y)]);

export function caseOf(layout: KeyboardLayout): KeyCase {
  const { cols, rows } = gridOf(layout, layout.shape ? [] : rowsOf(layout));
  return { cols, rows, ...(layout.shape ? freeShapes(layout, cols) : plate(cols, rows)) };
}

/** Die normale Form: eine Platte mit schrägen Ecken, Erhebung oben in der Mitte und vier Schrauben */
function plate(cols: number, rows: number): Pick<KeyCase, 'shapes' | 'screws' | 'lamps'> {
  const [left, top, right, bottom] = [-CASE_MARGIN, -CASE_MARGIN, cols + CASE_MARGIN, rows + CASE_MARGIN];
  const mid = cols / 2;
  const { half, height } = BUMP;
  const points: [number, number][] = [
    [left + CHAMFER, top],
    [mid - half - height, top],
    [mid - half, top - height],
    [mid + half, top - height],
    [mid + half + height, top],
    [right - CHAMFER, top],
    [right, top + CHAMFER],
    [right, bottom - CHAMFER],
    [right - CHAMFER, bottom],
    [left + CHAMFER, bottom],
    [left, bottom - CHAMFER],
    [left, top + CHAMFER],
  ];
  const screws = [top, bottom].flatMap((y) => [0.25, 0.75].map((x): [number, number] => [round(cols * x), round(y + (y === top ? 0.13 : -0.1))]));
  return { shapes: [{ kind: 'polygon', points: points.map(([x, y]) => [round(x), round(y)] as const) }], screws, lamps: lampRow(mid, LAMPS.plate.y, LAMPS.plate.gap) };
}

/** Eine freie Form: um jede Taste ein Rechteck, dazu über der innersten Spalte jeder Hälfte eine Erhöhung, damit beide gleich geformt sind */
function freeShapes(layout: KeyboardLayout, cols: number): Pick<KeyCase, 'shapes' | 'screws' | 'lamps'> {
  const boxes = placesOf(layout).map((at: Place) => ({
    x: at.x / KEY_SIZE,
    y: at.y / KEY_SIZE,
    w: at.w ?? 1,
    h: at.h ?? 1,
    rot: at.rot ?? 0,
  }));
  const center = (b: { x: number; w: number }) => b.x + b.w / 2;
  const keys = boxes.map(({ x, y, w, h, rot }): CaseShape => rect(x - KEY_MARGIN, y - KEY_MARGIN, w + 2 * KEY_MARGIN, h + 2 * KEY_MARGIN, rot));
  const inners = [-1, 1].map((side) => {
    // nicht gedrehte Tasten dieser Hälfte, die innerste zuerst (side: -1 links, 1 rechts)
    const half = boxes.filter((b) => !b.rot && Math.sign(center(b) - cols / 2) === side).sort((a, b) => side * (center(a) - center(b)));
    const inner = half[0];
    if (!inner) return undefined;
    const column = half.filter((b) => Math.abs(center(b) - center(inner)) < 0.5);
    const top = Math.min(...column.map((b) => b.y));
    return { x: center(inner), top };
  });
  const humps = inners.flatMap((i) => (i ? [rect(i.x - HUMP.w / 2, i.top - HUMP.rise, HUMP.w, HUMP.h)] : []));
  const [left] = inners;
  return { shapes: [...keys, ...humps], screws: [], lamps: left ? lampRow(left.x, left.top - LAMPS.hump.above, LAMPS.hump.gap) : [] };
}

const rect = (x: number, y: number, w: number, h: number, rot = 0): CaseShape => ({
  kind: 'rect',
  x: round(x),
  y: round(y),
  w: round(w),
  h: round(h),
  r: KEY_RADIUS,
  ...(rot && { rot }),
});
