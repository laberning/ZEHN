import { describe, expect, it } from 'vitest';
import { stateLabels, type PlaceLabel } from './keynikState.ts';
import { KEYNIK, KEYNIK_PLACES, LAYERS, layerState } from '../test/keyboard.ts';
import { keyLabel } from './keynikLabels.ts';
import { keyAt, type KeynikData, type KeynikLayer } from './keynikData.ts';
import type { KeyboardState } from './keyboardState.ts';

/** Die Nummern der Ebenen aus den Daten: Pfeile, Zahlen, Symbole, Medien */
const [A, N, S, M] = [LAYERS.arrows.number, LAYERS.numbers.number, LAYERS.symbols.number, LAYERS.media.number];
/** Zustand mit diesen Ebenen gehalten */
const on = (...layers: number[]): KeyboardState => layerState(layers);
const REST = on();

/** Platz → Beschriftung, nach dem Code der Taste auf der Grundebene */
const at = (labels: ReadonlyMap<string, PlaceLabel>, code: string): PlaceLabel => labels.get(code)!;
/** Die Beschriftung der Standardbelegung nach dem Zustand */
const labelsFor = (state: KeyboardState, shift: boolean) => stateLabels(KEYNIK, KEYNIK_PLACES, state, shift);
const textAt = (state: KeyboardState, code: string, shift = false): string => at(labelsFor(state, shift), code).text;

describe('Beschriftung nach dem Zustand der Tastatur: alle Plätze', () => {
  it('alle 46 Plätze haben eine Beschriftung, in jedem Zustand', () => {
    expect(KEYNIK_PLACES).toHaveLength(46);
    for (const layers of [[], [A], [N], [S], [M], [N, S], [A, N, S, M]]) {
      const labels = labelsFor(on(...layers), false);
      expect(labels.size, `Ebenen ${layers.join(',')}`).toBe(46);
      for (const p of KEYNIK_PLACES) expect(labels.get(p.code), p.code).toBeDefined();
    }
  });
  it('die Plätze tragen den Finger ihrer Taste', () => {
    expect(at(labelsFor(REST, false), 'KeyF').finger).toBe('lIndex');
    expect(at(labelsFor(REST, false), 'Space').finger).toBe('lThumb');
  });
});

describe('Grundebene (nichts gehalten)', () => {
  it('Buchstaben klein, mit Shift groß; Rücktaste mit Shift ein !', () => {
    expect(textAt(REST, 'KeyQ')).toBe('q');
    expect(textAt(REST, 'KeyQ', true)).toBe('Q');
    expect(textAt(REST, 'Backspace')).toBe('⟵');
    expect(at(labelsFor(REST, true), 'Backspace')).toMatchObject({ kind: 'char', text: '!' });
  });
  it('ß wird mit Shift zum ?, Komma zum Semikolon', () => {
    expect(textAt(REST, 'Minus', true)).toBe('?');
    expect(textAt(REST, 'Comma', true)).toBe(';');
  });
  it('Tasten ohne Zeichen zeigen Namen; die Ebenentasten sind nicht aktiv', () => {
    expect(at(labelsFor(REST, false), 'Tab')).toMatchObject({ kind: 'name', text: 'Tab', active: false });
    expect(at(labelsFor(REST, false), 'LayerNumbers')).toMatchObject({ kind: 'name', text: 'Zahlen', active: false });
    expect(at(labelsFor(REST, false), 'LayerSymbols')).toMatchObject({ kind: 'name', text: 'Symbole', active: false });
  });
});

describe('Zahlen gehalten', () => {
  const state = on(N);
  it('die Ziffern liegen auf den Plätzen der rechten Hand; Shift ändert sie nicht', () => {
    expect(textAt(state, 'KeyU')).toBe('7');
    expect(textAt(state, 'KeyU', true)).toBe('7');
    expect(textAt(state, 'KeyM')).toBe('1');
  });
  it('der Doppelpunkt liegt auf dem Platz des T, das Komma auf dem des G', () => {
    expect(textAt(state, 'KeyT')).toBe(':');
    expect(textAt(state, 'KeyG')).toBe(',');
  });
  it('die Haltetaste leuchtet, die durchlässigen Tasten zeigen die Buchstaben-Ebene (die linke Hand bleibt, wie sie ist)', () => {
    expect(at(labelsFor(state, false), 'LayerNumbers')).toMatchObject({ text: 'Zahlen', kind: 'name', active: true });
    expect(at(labelsFor(state, false), 'LayerNumbers').lockKey).toBeUndefined();
    expect(textAt(state, 'KeyQ')).toBe('q');
  });
});

describe('Medien gehalten', () => {
  it('jeder Platz mit einer benannten Taste der Medien-Ebene zeigt ihren Namen aus den Daten; die der Pfeile ebenso', () => {
    for (const layer of [LAYERS.media, LAYERS.arrows]) {
      const labels = labelsFor(on(layer.number), false);
      const named = KEYNIK_PLACES.flatMap((p) => {
        const key = keyAt(KEYNIK, layer, p.index);
        return key.kind === 'named' ? [{ code: p.code, text: keyLabel(KEYNIK, key) }] : [];
      });
      expect(named.length, layer.title).toBeGreaterThan(5);
      for (const n of named) expect(at(labels, n.code), n.code).toMatchObject({ kind: 'name', text: n.text });
    }
  });
});

describe('gehalten oder eingerastet', () => {
  it('die Taste einer eingerasteten Ebene trägt `locked`, die einer nur gehaltenen nicht', () => {
    const labels = labelsFor(layerState([S], [N]), false);
    expect(at(labels, 'LayerNumbers')).toMatchObject({ active: true, locked: true });
    expect(at(labels, 'LayerSymbols')).toMatchObject({ active: true });
    expect(at(labels, 'LayerSymbols').locked).toBeUndefined(); // Symbole sind nur gehalten
    expect(at(labelsFor(layerState([N]), false), 'LayerNumbers').locked).toBeUndefined();
  });
  it('eingerastete Medien (über `when`) zeigen die Haltetasten von Symbolen und Pfeilen als an und eingerastet; gehaltene nicht', () => {
    const locked = labelsFor(layerState([], [M]), false);
    for (const code of ['LayerSymbols', 'ThumbArrows']) expect(at(locked, code), code).toMatchObject({ active: true, locked: true });
    expect(at(locked, 'LayerNumbers')).toMatchObject({ active: false });
    expect(at(locked, 'LayerNumbers').locked).toBeUndefined();
    const held = labelsFor(layerState([S, A, M]), false);
    for (const code of ['LayerSymbols', 'ThumbArrows']) {
      expect(at(held, code), code).toMatchObject({ active: true });
      expect(at(held, code).locked, code).toBeUndefined();
    }
    // ohne `double_tap_lock` löst keine Haltetaste die Ebene
    const without = stateLabels({ ...KEYNIK, doubleTapLock: false }, KEYNIK_PLACES, layerState([], [M]), false);
    expect(without.get('LayerSymbols')!.locked).toBeUndefined();
    expect(without.get('LayerSymbols')!.active).toBe(false);
  });
  it('auch die Symbole lassen sich einrasten: ihre Taste trägt `locked`', () => {
    expect(at(labelsFor(layerState([], [S]), false), 'LayerSymbols')).toMatchObject({ active: true, locked: true });
  });
  it('eine eingerastete Ebene beschriftet die Tasten wie eine gehaltene', () => {
    expect(textAt(layerState([], [N]), 'KeyJ')).toBe(textAt(layerState([N]), 'KeyJ'));
  });
  it('eine Ebene, die nicht aktiv ist, trägt nie `locked`', () => {
    expect(at(labelsFor({ ...REST, lockedLayers: 1 << N }, false), 'LayerNumbers').locked).toBeUndefined();
  });
});

describe('Symbole', () => {
  it('gehalten: Sonderzeichen auf der linken und rechten Hand, ! auf dem Platz des L', () => {
    const state = on(S);
    expect(textAt(state, 'KeyQ')).toBe('@');
    expect(textAt(state, 'KeyD')).toBe('(');
    expect(textAt(state, 'KeyF')).toBe(')');
    expect(textAt(state, 'KeyL')).toBe('!');
  });
  it('die Leertaste ist dort aus: sichtbar leer', () => {
    expect(at(labelsFor(on(S), false), 'Space')).toMatchObject({ kind: 'off', text: '' });
  });
  it('die Haltetaste der Symbole leuchtet', () => {
    expect(at(labelsFor(on(S), false), 'LayerSymbols').active).toBe(true);
  });
});

describe('zwei Ebenen zugleich: je Platz die oberste, durchlässige Tasten von der nächsttieferen aktiven', () => {
  /** Die Daten, in denen diese Ebene die höhere der beiden Nummern trägt: welche oben liegt, sagt allein die Nummer der Firmware */
  const above = (top: KeynikLayer, bottom: KeynikLayer): KeynikData => {
    const number = (l: KeynikLayer): number => (l.id === top.id ? Math.max(top.number, bottom.number) : l.id === bottom.id ? Math.min(top.number, bottom.number) : l.number);
    return { ...KEYNIK, layers: KEYNIK.layers.map((l) => ({ ...l, number: number(l) })) };
  };
  const state = on(N, S);
  const labelled = (data: KeynikData) => stateLabels(data, KEYNIK_PLACES, state, false);

  it('Symbole über Zahlen: die Symbole decken die Zahlen dort, wo sie etwas tragen', () => {
    const labels = labelled(above(LAYERS.symbols, LAYERS.numbers));
    expect([at(labels, 'KeyQ').text, at(labels, 'KeyD').text]).toEqual(['@', '(']);
    expect(at(labels, 'KeyU').text).toBe('"'); // nicht die 7
  });
  it('Zahlen über Symbolen: dieselben Tasten gehalten, und die 7 liegt oben', () => {
    expect(at(labelled(above(LAYERS.numbers, LAYERS.symbols)), 'KeyU').text).toBe('7');
  });
  it('jeder Platz zeigt die Taste der obersten Ebene, die dort etwas trägt: nach der Nummer der Firmware, nicht nach der Stelle in der Liste', () => {
    const base = KEYNIK.layers.find((l) => l.id === KEYNIK.base)!;
    for (const [top, bottom] of [[LAYERS.symbols, LAYERS.numbers], [LAYERS.numbers, LAYERS.symbols]] as const) {
      const labels = labelled(above(top, bottom));
      const from = new Set<string>();
      for (const p of KEYNIK_PLACES) {
        const layer = [top, bottom, base].find((l) => keyAt(KEYNIK, l, p.index).kind !== 'transparent')!;
        const key = keyAt(KEYNIK, layer, p.index);
        from.add(layer.id);
        if (key.kind === 'char') expect(at(labels, p.code).text, p.code).toBe(key.token);
      }
      expect([...from]).toEqual(expect.arrayContaining([top.id, base.id]));
    }
  });
  it('beide Haltetasten leuchten', () => {
    const labels = labelsFor(state, false);
    expect(at(labels, 'LayerNumbers').active).toBe(true);
    expect(at(labels, 'LayerSymbols').active).toBe(true);
  });
});

describe('Pfeile und Medien', () => {
  it('Pfeile gehalten: Pfeiltasten und Namen; Enter ist dort aus', () => {
    const labels = labelsFor(on(A), false);
    expect(at(labels, 'KeyJ')).toMatchObject({ kind: 'name', text: '←' });
    expect(at(labels, 'KeyI')).toMatchObject({ kind: 'name', text: '↑' });
    expect(at(labels, 'Enter')).toMatchObject({ kind: 'off', text: '' });
    expect(at(labels, 'Backspace')).toMatchObject({ text: '⟵' });
  });
  it('Namen stehen ganz da: Programm, Desktop←', () => {
    const arrows = labelsFor(on(A), false);
    expect([...arrows.values()].map((l) => l.text)).toContain('Programm');
    const media = labelsFor(on(M), false);
    expect([...media.values()].map((l) => l.text)).toEqual(expect.arrayContaining(['Desktop←', 'F7', 'Lauter']));
  });
  it('Medien: die Plätze ohne Funktion sind leer', () => {
    expect([...labelsFor(on(M), false).values()].filter((l) => l.kind === 'off').length).toBeGreaterThan(0);
  });
  it('kein Name enthält einen Trennstrich mit Leerzeichen dahinter', () => {
    for (const layers of [[A], [M]]) for (const l of labelsFor(on(...layers), false).values()) expect(l.text).not.toMatch(/- /);
  });
});

describe('stateLabels mit eigenen Daten', () => {
  it('ohne Ebenenbits gilt die Grundebene; Bits unbekannter Ebenen ändern nichts', () => {
    const odd: KeyboardState = { ...REST, layers: 0, defaultLayers: 0 };
    expect(stateLabels(KEYNIK, KEYNIK_PLACES, odd, false).get('KeyQ')?.text).toBe('q');
    expect(stateLabels(KEYNIK, KEYNIK_PLACES, { ...REST, layers: 1 << 9 }, false).get('KeyQ')?.text).toBe('q');
  });
});
