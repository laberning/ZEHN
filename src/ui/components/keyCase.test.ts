import { describe, expect, it } from 'vitest';
import { KEY_SIZE, type KeyboardLayout, type Place } from '../../domain/keyboard.ts';
import { ALL_KEYBOARD_LAYOUTS } from '../../domain/keyboards.ts';
import { CASE_MARGIN, caseOf, type CaseShape } from './keyCase.ts';
import { gridOf, placesOf, rowsOf } from './keyGrid.ts';

type Rect = Extract<CaseShape, { kind: 'rect' }>;
type Point = readonly [number, number];

const turn = ([x, y]: Point, [cx, cy]: Point, deg: number): Point => {
  const a = (deg * Math.PI) / 180;
  return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
};

const corners = (x: number, y: number, w: number, h: number, rot = 0): Point[] =>
  ([[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Point[]).map((p) => turn(p, [x + w / 2, y + h / 2], rot));

const inside = (shape: CaseShape, point: Point): boolean => {
  if (shape.kind === 'rect') {
    const [x, y] = turn(point, [shape.x + shape.w / 2, shape.y + shape.h / 2], -(shape.rot ?? 0));
    return x >= shape.x - 1e-3 && x <= shape.x + shape.w + 1e-3 && y >= shape.y - 1e-3 && y <= shape.y + shape.h + 1e-3;
  }
  // Strahl nach rechts: ungerade Zahl von Schnitten heißt innen
  const [px, py] = point;
  return (
    shape.points.filter(([x1, y1], i) => {
      const [x2, y2] = shape.points[(i + 1) % shape.points.length]!;
      return y1 > py !== y2 > py && px < x1 + ((py - y1) / (y2 - y1)) * (x2 - x1);
    }).length %
      2 ===
    1
  );
};

/** Die Ecken aller Tasten in Tastengrößen */
const keyCorners = (layout: KeyboardLayout): Point[] => {
  if (layout.shape) return placesOf(layout).flatMap((at: Place) => corners(at.x / KEY_SIZE, at.y / KEY_SIZE, at.w ?? 1, at.h ?? 1, at.rot));
  const rows = rowsOf(layout);
  const { cols } = gridOf(layout, rows);
  return rows.flatMap((_, y) => [...corners(0, y, cols, 1)]);
};

const covered = (layout: KeyboardLayout) => keyCorners(layout).filter((p) => !caseOf(layout).shapes.some((s) => inside(s, p)));

/** Zu jeder Fläche eine gespiegelte an der senkrechten Achse `axis`? */
const unmirrored = (shapes: readonly Rect[], axis: number) =>
  shapes.filter(
    (a) => !shapes.some((b) => Math.abs(a.x + a.w / 2 + b.x + b.w / 2 - 2 * axis) < 0.02 && [a.y - b.y, a.w - b.w, a.h - b.h, (a.rot ?? 0) + (b.rot ?? 0)].every((d) => Math.abs(d) < 0.02)),
  );

const STANDARD_LAYOUT = ALL_KEYBOARD_LAYOUTS.find((l) => !l.shape)!;
const SPLIT = ALL_KEYBOARD_LAYOUTS.find((l) => l.shape)!;

describe('caseOf: normale Form', () => {
  const { shapes, screws, cols, rows } = caseOf(STANDARD_LAYOUT);

  it('ist ein Vieleck mit schrägen Ecken und einer flachen Erhebung oben in der Mitte', () => {
    expect(shapes).toHaveLength(1);
    const plate = shapes[0]!;
    if (plate.kind !== 'polygon') throw new Error('kein Vieleck');
    const ys = plate.points.map(([, y]) => y);
    const top = Math.min(...ys);
    expect(top).toBeLessThan(-CASE_MARGIN);
    const raised = plate.points.filter(([, y]) => y === top).map(([x]) => x);
    expect((raised[0]! + raised[1]!) / 2).toBeCloseTo(cols / 2);
    // die Ecken sind schräg: keine liegt in der Ecke des Rechtecks
    expect(inside(plate, [-CASE_MARGIN + 0.01, -CASE_MARGIN + 0.01])).toBe(false);
    expect(inside(plate, [cols + CASE_MARGIN - 0.01, rows + CASE_MARGIN - 0.01])).toBe(false);
  });

  it('umschließt alle Tasten und hat die Schrauben im Rand', () => {
    expect(covered(STANDARD_LAYOUT)).toEqual([]);
    expect(screws).toHaveLength(4);
    for (const screw of screws) expect(inside(shapes[0]!, screw)).toBe(true);
  });
});

describe('caseOf: Krümels Lampen', () => {
  /** Halber Durchmesser der Fassung einer Lampe in Tastengrößen (`.kb-lamp-socket`) */
  const R = 0.126;
  const around = ([x, y]: Point): Point[] => [[x - R, y], [x + R, y], [x, y - R], [x, y + R]];
  const onKey = (layout: KeyboardLayout, p: Point) => placesOf(layout).some((at) => inside({ kind: 'rect', x: at.x / KEY_SIZE, y: at.y / KEY_SIZE, w: at.w ?? 1, h: at.h ?? 1, r: 0 }, p));

  it('drei im Gehäuse, keine ragt über den Rand', () => {
    for (const layout of ALL_KEYBOARD_LAYOUTS) {
      const { lamps, shapes } = caseOf(layout);
      expect(lamps, layout.id).toHaveLength(3);
      for (const p of lamps.flatMap(around)) expect(shapes.some((s) => inside(s, p)), `${layout.id} ${p.join()}`).toBe(true);
    }
  });

  it('normale Form: oben in der Mitte, über den Tasten', () => {
    const { lamps, cols } = caseOf(STANDARD_LAYOUT);
    expect(lamps[1]![0]).toBeCloseTo(cols / 2);
    for (const [, y] of lamps) expect(y + R).toBeLessThan(0);
  });

  it('freie Form: nur auf der linken Hälfte, mittig in ihrer Erhöhung, auf keiner Taste', () => {
    const { lamps, cols, shapes } = caseOf(SPLIT);
    const left = (shapes as Rect[]).slice(placesOf(SPLIT).length)[0]!;
    expect(lamps[1]![0]).toBeCloseTo(left.x + left.w / 2, 2);
    for (const p of lamps.flatMap(around)) {
      expect(p[0]).toBeLessThan(cols / 2);
      expect(onKey(SPLIT, p)).toBe(false);
    }
  });

  it('eine freie Form ohne gerade Taste links hat keine', () => {
    const layout: KeyboardLayout = { ...SPLIT, keys: [], shape: { width: 10, height: 3, extras: [{ code: 'a', label: 'a', name: 'a', at: { x: 7, y: 1 } }] } };
    expect(caseOf(layout).lamps).toEqual([]);
  });
});

describe('caseOf: freie Form', () => {
  it('jede eingebaute freie Form umschließt alle Tasten und hat keine Schrauben', () => {
    for (const layout of ALL_KEYBOARD_LAYOUTS.filter((l) => l.shape)) {
      expect(covered(layout), layout.id).toEqual([]);
      expect(caseOf(layout).screws).toEqual([]);
    }
  });

  it('zwei Hälften mit spiegelgleichem Umriss, je eine Erhöhung über der innersten nicht gedrehten Spalte', () => {
    const shapes = caseOf(SPLIT).shapes as Rect[];
    const axis = (Math.min(...shapes.map((s) => s.x)) + Math.max(...shapes.map((s) => s.x + s.w))) / 2;
    expect(unmirrored(shapes, axis)).toEqual([]);
    const humps = shapes.slice(placesOf(SPLIT).length);
    expect(humps).toHaveLength(2);
    expect(humps.map((h) => h.x + h.w / 2 < axis)).toEqual([true, false]);
    // die Hälften berühren sich nicht
    expect(shapes.filter((s) => s.x < axis && s.x + s.w > axis)).toEqual([]);
  });

  it('eine erfundene freie Form: gedrehte Tasten zählen nicht zur innersten Spalte, eine Hälfte ohne gerade Taste bekommt keine Erhöhung', () => {
    const key = (code: string, at: Place) => ({ code, label: code, name: code, at });
    const layout: KeyboardLayout = {
      ...SPLIT,
      keys: [],
      shape: { width: 10, height: 3, extras: [key('a', { x: 0, y: 1 }), key('b', { x: 2, y: 0.5 }), key('c', { x: 2, y: 1.5 }), key('d', { x: 4, y: 1, rot: 20 }), key('e', { x: 7, y: 1, rot: -20 })] },
    };
    expect(covered(layout)).toEqual([]);
    const humps = (caseOf(layout).shapes as Rect[]).slice(5);
    expect(humps).toHaveLength(1);
    expect(humps[0]!.x + humps[0]!.w / 2).toBeCloseTo(2 / KEY_SIZE + 0.5, 2);
    expect(humps[0]!.y).toBeCloseTo(0.5 / KEY_SIZE - 0.6, 2);
  });
});
