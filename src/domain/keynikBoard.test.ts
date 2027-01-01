// Die Corne (ADR-0009): Plätze, Finger und Haltetasten gegen eine feste Soll-Tabelle; die Gemeinsamkeiten mit der normalen Tastatur; die Griffe, Finger,
// Ruhetasten und Plätze kommen aus den Dateien des Projekts Keynik, nicht aus Regeln im Spiel (geprüft, indem die Daten verändert werden).

import { describe, expect, it } from 'vitest';
import { keysUpTo } from './course.ts';
import { ALL_COURSE, ALL_LESSONS } from '../test/content.ts';
import { BUILT_LAYOUTS, buildKeynik } from './keynikBoard.ts';
import { LAYERS, LAYER_NUMBERS, LAYER_SYMBOLS, KEYNIK, KEYNIK_BOARD, KEYNIK_KEYBOARD, KEYNIK_PLACES, layerKeyToken, layerState, tokenFor, tokenOfKind } from '../test/keyboard.ts';
import { SYMBOL_LABELS, LAYER_PLACES, PLUS_BREAK, keyLabel, sentenceName, longestNameWord } from './keynikLabels.ts';
import { SHIFT_LEFT, SHIFT_RIGHT, STANDARD, handOf, learnKey, type Finger, type Layer } from './keyboard.ts';
import { ALL_KEYBOARD_LAYOUTS } from './keyboards.ts';
import { CHAINED, DATA_SETS, LOCK_TOKEN } from '../test/keynikVariants.ts';
import { baseLayerOf, keyAt, type KeynikData } from './keynikData.ts';
import { stateLabels } from './keynikState.ts';
import { isUsable } from './keynikRules.ts';

type Row = readonly [char: string, code: string, finger: Finger, hold: Layer | 'shift-left' | null];

/** Die Soll-Tabelle: Zeichen, Platz (nach dem Code der Grundebene), Finger und was gehalten wird (aus der Standardbelegung gelesen, von Hand eingetragen) */
const SOLL: readonly Row[] = [
  ['ß', 'Minus', 'rIndex', null],
  ['?', 'Minus', 'rIndex', 'shift-left'],
  ['!', 'Backspace', 'rThumb', 'shift-left'],
  ['7', 'KeyU', 'rIndex', LAYER_NUMBERS],
  ['8', 'KeyI', 'rMiddle', LAYER_NUMBERS],
  ['9', 'KeyO', 'rRing', LAYER_NUMBERS],
  ['4', 'KeyJ', 'rIndex', LAYER_NUMBERS],
  ['5', 'KeyK', 'rMiddle', LAYER_NUMBERS],
  ['6', 'KeyL', 'rRing', LAYER_NUMBERS],
  ['1', 'KeyM', 'rIndex', LAYER_NUMBERS],
  ['2', 'Comma', 'rMiddle', LAYER_NUMBERS],
  ['3', 'Period', 'rRing', LAYER_NUMBERS],
  ['0', 'ThumbArrows', 'rThumb', LAYER_NUMBERS],
  ['"', 'KeyU', 'rIndex', LAYER_SYMBOLS],
  ["'", 'KeyJ', 'rIndex', LAYER_SYMBOLS],
  ['\\', 'KeyN', 'rIndex', LAYER_SYMBOLS],
  ['|', 'KeyK', 'rMiddle', LAYER_SYMBOLS],
  ['€', 'BracketLeft', 'rPinky', LAYER_SYMBOLS], // steht auf beiden Ebenen; gleich kurze Griffe ordnet `order` der Ebenen, Symbole stehen vor Zahlen
  ['@', 'KeyQ', 'lPinky', LAYER_SYMBOLS],
  ['~', 'KeyZ', 'lPinky', LAYER_SYMBOLS],
  ['{', 'KeyE', 'lMiddle', LAYER_SYMBOLS],
  ['}', 'KeyR', 'lIndex', LAYER_SYMBOLS],
  ['[', 'KeyC', 'lMiddle', LAYER_SYMBOLS],
  [']', 'KeyV', 'lIndex', LAYER_SYMBOLS],
  ['^', 'Tab', 'lPinky', LAYER_SYMBOLS], // kommt sofort an (Tottaste und Leertaste), die Daten sagen `dead: false`
  ['`', 'KeyM', 'rIndex', LAYER_SYMBOLS],
  [' ', 'Space', 'lThumb', null],
];

describe('Corne: Soll-Tabelle', () => {
  it.each(SOLL)('%s liegt auf %s, Finger %s', (char, code, finger, hold) => {
    const s = KEYNIK_KEYBOARD.keystrokeFor(char);
    expect(s?.key.code).toBe(code);
    expect(s?.key.finger).toBe(finger);
    expect(s?.layer).toEqual(hold !== null && hold !== 'shift-left' ? hold : undefined);
    expect(s?.shift).toBe(hold === 'shift-left' ? 'left' : undefined);
    expect(s?.altGr).toBeUndefined();
  });

  it('die Haltetasten: Zahlen und Symbole hält der linke Daumen', () => {
    expect(LAYER_NUMBERS).toMatchObject({ finger: 'lThumb', name: 'Zahlen' });
    expect(LAYER_SYMBOLS).toMatchObject({ finger: 'lThumb', name: 'Symbole' });
    expect(KEYNIK_BOARD.shape?.extras.map((x) => x.code)).toEqual(expect.arrayContaining([LAYER_NUMBERS.code, LAYER_SYMBOLS.code]));
  });

  it('alles andere im Kurs liegt wie auf der normalen Tastatur: gleicher Finger, gleiche Umschalttaste, keine Ebene', () => {
    const special = new Set(SOLL.map(([c]) => c));
    const others = keysUpTo(ALL_COURSE, ALL_LESSONS.at(-1)!).filter((c) => !special.has(c));
    expect(others.length).toBeGreaterThan(40);
    for (const c of others) {
      const mine = KEYNIK_KEYBOARD.keystrokeFor(c);
      const std = STANDARD.keystrokeFor(c);
      expect(mine?.key.finger, c).toBe(std?.key.finger);
      expect(mine?.shift, c).toBe(std?.shift);
      expect(mine?.layer, c).toBeUndefined();
    }
  });

  it('jedes Zeichen des Kurses ist tippbar, die Zeichen mit Alt Gr nur über eine Ebene', () => {
    for (const c of keysUpTo(ALL_COURSE, ALL_LESSONS.at(-1)!)) expect(KEYNIK_KEYBOARD.isTypeable(c), c).toBe(true);
    for (const c of '@€{}[]\\~|') expect(KEYNIK_KEYBOARD.keystrokeFor(c)?.altGr, c).toBeUndefined();
  });
});

describe('Corne: Form', () => {
  it('Hubbel auf F und J und Grundstellung wie auf der normalen Tastatur, Daumen links auf der Leertaste und rechts auf Enter', () => {
    expect(KEYNIK_KEYBOARD.keys.filter((k) => k.bump).map((k) => k.code).sort()).toEqual(['KeyF', 'KeyJ']);
    expect(['lPinky', 'lRing', 'lMiddle', 'lIndex', 'rIndex', 'rMiddle', 'rRing', 'rPinky', 'lThumb', 'rThumb'].map((f) => KEYNIK_KEYBOARD.homeKeyOf(f as Finger))).toEqual(['a', 's', 'd', 'f', 'j', 'k', 'l', 'ö', ' ', 'Enter']);
    expect(() => KEYNIK_KEYBOARD.homeKeyOf('thumb')).toThrow(/thumb/);
  });

  it('die Daumen gehören zu keiner Hand (Leertaste, Enter, 0)', () => {
    expect(handOf('lThumb')).toBe('both');
    expect(handOf('rThumb')).toBe('both');
  });
});

describe('Corne: Griffe und Ebenen kommen aus `typing`', () => {
  const firstLayer = (char: string) => {
    const first = KEYNIK.typing[char]!.find((g) => g.layer !== KEYNIK.base);
    return first && BUILT_LAYOUTS[0]!.layers[first.layer];
  };

  it('kommt ein Zeichen mehrfach vor, gilt der erste brauchbare Griff der Daten (die Daten nennen die besten zuerst)', () => {
    // , . - stehen auch auf den Ebenen, bleiben aber auf ihrer Taste der Grundebene
    expect(KEYNIK_KEYBOARD.keystrokeFor(',')).toMatchObject({ key: { code: 'Comma' } });
    expect(KEYNIK_KEYBOARD.keystrokeFor(',')?.layer).toBeUndefined();
    expect(KEYNIK_KEYBOARD.keystrokeFor('.')?.key.code).toBe('Period');
    expect(KEYNIK_KEYBOARD.keystrokeFor('-')?.key.code).toBe('Slash');
    // * / + = % € stehen auf beiden Ebenen: es gilt, was `typing` zuerst nennt
    for (const c of '*/+=%€') expect(KEYNIK_KEYBOARD.keystrokeFor(c)?.layer, c).toBe(firstLayer(c));
    // ohne eigene Vorrangregel: nennt `typing` die Griffe andersherum, folgt das Bild
    const m = mutable();
    m.typing['*']!.reverse();
    expect(built(m).layout.keystrokeFor('*')?.layer).not.toEqual(KEYNIK_KEYBOARD.keystrokeFor('*')?.layer);
  });

  it('die Tasten tragen ihre Zeichen je Ebene; eine Tottaste, die ein Zeichen erst mit dem nächsten ergibt (´), steht nicht in der Belegung', () => {
    const j = KEYNIK_KEYBOARD.keys.find((k) => k.code === 'KeyJ')!;
    expect(j.layers).toEqual({ LayerSymbols: "'", LayerNumbers: '4' });
    expect(KEYNIK_KEYBOARD.isTypeable('´')).toBe(false);
    // ^ und ` sind Makros aus Tottaste und Leertaste und kommen sofort an: tippbar, `dead: false` in den Daten
    for (const c of '^`') {
      expect(KEYNIK.typing[c]!.every((g) => !g.dead), c).toBe(true);
      expect(KEYNIK_KEYBOARD.isTypeable(c), c).toBe(true);
    }
  });

  it('ein Zeichen, dessen Griffe alle NumLock brauchen (Alt-Code), ist nicht tippbar; das Bild zeigt es trotzdem', () => {
    const m = mutable() as unknown as { typing: Record<string, { needs: string[] }[]> };
    for (const g of m.typing['|']!) g.needs = ['NumLock'];
    const { layout } = built(m);
    expect(layout.isTypeable('|')).toBe(false);
    expect(Object.values(layout.keys.find((k) => k.code === 'KeyK')!.layers ?? {})).toContain('|');
  });

  it('die Rücktaste trägt nur mit Umschalt ein Zeichen; Pfeile und Medien nur auf einer Ebene', () => {
    const back = KEYNIK_KEYBOARD.keys.find((k) => k.code === 'Backspace')!;
    expect(back).toMatchObject({ base: '', shift: '!' });
    expect(KEYNIK_KEYBOARD.isTypeable('')).toBe(false);
    expect(KEYNIK_KEYBOARD.keys.find((k) => k.code === 'ThumbArrows')).toMatchObject({ base: '', label: 'Pfeile', layers: { LayerNumbers: '0' } });
  });

  it('`:` liegt auf dem T (Zahlen) und `!` auf dem L (Symbole); getippt werden beide weiter mit Umschalt', () => {
    expect(KEYNIK_KEYBOARD.keys.find((k) => k.code === 'KeyT')!.layers).toEqual({ LayerSymbols: '°', LayerNumbers: ':' });
    expect(KEYNIK_KEYBOARD.keys.find((k) => k.code === 'KeyL')!.layers).toEqual({ LayerSymbols: '!', LayerNumbers: '6' });
    expect(KEYNIK_KEYBOARD.keys.find((k) => k.code === 'Minus')).toMatchObject({ base: 'ß', shift: '?' });
    expect(KEYNIK_KEYBOARD.keystrokeFor('!')).toMatchObject({ key: { code: 'Backspace' }, shift: 'left' });
    expect(KEYNIK_KEYBOARD.keystrokeFor(':')).toMatchObject({ key: { code: 'Period' }, shift: 'left' });
    expect(KEYNIK_KEYBOARD.keystrokeFor('!')?.layer).toBeUndefined();
    expect(KEYNIK_KEYBOARD.keystrokeFor(':')?.layer).toBeUndefined();
  });

  it('Enter und Tab sind keine Zeichen des Spiels: ihre Griffe schreiben Steuerzeichen und bleiben Tasten mit Aufschrift', () => {
    expect(KEYNIK_KEYBOARD.isTypeable('\n')).toBe(false);
    expect(KEYNIK_KEYBOARD.isTypeable('\t')).toBe(false);
    expect(KEYNIK_BOARD.shape!.extras.map((e) => e.code)).toEqual(expect.arrayContaining(['Enter', 'Escape']));
  });
});

// ---------- Die Daten verändern: Finger, Ruhetasten, Plätze und Griffe folgen den Dateien ----------

type Mutable = {
  keyboard: { keys: { finger: string; resting: boolean; row: number; hand: string }[] };
  layers: { id: string; tokens: string[] }[];
  chars: Record<string, { steps: { code: string | null; modifiers: string[]; dead: string | null }[] }>;
  keys: Record<string, { steps: { code: string | null; modifiers: string[]; dead: string | null }[] }>;
  typing: Record<string, { layer: string; key: number; shift: boolean; dead: boolean; os: string[]; needs: string[]; layerKeys: number[]; press: number[]; together?: unknown }[]>;
  layerKeys: Record<string, { action: string; layer: string }>;
};
/** Eine Kopie der Standardbelegung, die der Test verändern darf */
const mutable = (): Mutable => structuredClone(KEYNIK) as unknown as Mutable;
const built = (m: unknown) => buildKeynik(m as KeynikData);
/** Index der Taste mit diesem Namen auf der Ebene */
const indexOf = (m: Mutable, layer: string, token: string): number => m.layers.find((l) => l.id === layer)!.tokens.indexOf(token);
/** Zwei Namen einer Ebene tauschen die Plätze: die Namen in der Ebene und die Griffe auf dieser Ebene (`typing`), auf der Grundebene auch die Haltetasten der Griffe */
function swap(m: Mutable, layer: string, a: string, b: string): Mutable {
  const [ia, ib] = [indexOf(m, layer, a), indexOf(m, layer, b)];
  expect(ia).toBeGreaterThanOrEqual(0);
  expect(ib).toBeGreaterThanOrEqual(0);
  const tokens = m.layers.find((l) => l.id === layer)!.tokens;
  [tokens[ia], tokens[ib]] = [b, a] as [string, string];
  const moved = (k: number): number => (k === ia ? ib : k === ib ? ia : k);
  for (const grips of Object.values(m.typing)) {
    for (const g of grips) {
      if (g.layer === layer) g.key = moved(g.key);
      if (layer === KEYNIK.base) [g.layerKeys, g.press] = [g.layerKeys.map(moved), g.press.map(moved)];
    }
  }
  return m;
}

describe('Corne: die Belegung sind die Daten (die Standardbelegung des Registers)', () => {
  it('die Daten tragen die fünf Ebenen in der Reihenfolge des Layouts (`order`), die Grundebene zuerst', () => {
    expect(KEYNIK.layers.map((l) => [l.order, l.title])).toEqual([[0, 'Buchstaben'], [1, 'Pfeile'], [2, 'Symbole'], [3, 'Zahlen'], [4, 'Medien']]);
    expect(KEYNIK.layers[0]!.id).toBe(KEYNIK.base);
  });

  it('zwei Buchstaben tauschen: sie liegen am neuen Platz, mit dem Finger und dem Platzcode des neuen Platzes', () => {
    const layout = built(swap(mutable(), KEYNIK.base, 'e', 'r')).layout;
    expect(layout.keystrokeFor('e')?.key).toMatchObject({ code: 'KeyE', finger: 'lIndex', row: 1, at: KEYNIK_KEYBOARD.keystrokeFor('r')?.key.at });
    expect(layout.keystrokeFor('r')?.key).toMatchObject({ code: 'KeyR', finger: 'lMiddle', at: KEYNIK_KEYBOARD.keystrokeFor('e')?.key.at });
    expect(layout.keystrokeFor('E')?.shift).toBe('right'); // die Umschalttaste hält die Gegenhand
  });

  it('die Grundstellung gehört zu den Plätzen, nicht zu den Zeichen', () => {
    const layout = built(swap(mutable(), KEYNIK.base, 'a', 's')).layout;
    expect(layout.homeKeyOf('lPinky')).toBe('s');
    expect(layout.homeKeyOf('lRing')).toBe('a');
    expect(built(swap(mutable(), KEYNIK.base, 'd', 'f')).layout.homeKeyOf('lIndex')).toBe('d');
  });

  it('die Seite der Leertaste kommt aus den Daten: tauschen Leertaste und Enter, ruht der linke Daumen auf Enter und der rechte auf der Leertaste', () => {
    const layout = built(swap(mutable(), KEYNIK.base, tokenFor(KEYNIK, 'Space'), tokenFor(KEYNIK, 'Enter'))).layout;
    expect(layout.keystrokeFor(' ')?.key.finger).toBe('rThumb');
    expect(layout.homeKeyOf('rThumb')).toBe(' ');
    expect(layout.homeKeyOf('lThumb')).toBe('Enter');
  });

  it('ruht ein Daumen auf einer Taste ohne Zeichen, heißt sie im Satz wie in den Daten (`legend.name`), nicht wie ihre Aufschrift', () => {
    // Esc trägt kein Zeichen; die Daumentaste Enter tauscht mit ihr den Platz
    const layout = built(swap(mutable(), KEYNIK.base, tokenFor(KEYNIK, 'Enter'), tokenFor(KEYNIK, 'Escape'))).layout;
    expect(layout.homeKeyOf('rThumb')).toBe(KEYNIK.keys[tokenFor(KEYNIK, 'Escape')]!.legend.name);
  });

  it('zwei Zeichen in einer Ebene tauschen: sie liegen auf den anderen Tasten, die Haltetaste bleibt', () => {
    const layout = built(swap(mutable(), LAYERS.numbers.id, '7', '8')).layout;
    expect(layout.keystrokeFor('7')).toMatchObject({ layer: LAYER_NUMBERS, key: { code: 'KeyI', finger: 'rMiddle' } });
    expect(layout.keystrokeFor('8')).toMatchObject({ layer: LAYER_NUMBERS, key: { code: 'KeyU', finger: 'rIndex' } });
    expect(built(swap(mutable(), LAYERS.symbols.id, '@', '$')).layout.keystrokeFor('$')?.key.code).toBe('KeyQ');
  });

  it('die Haltetaste ergibt sich aus ihrem Platz: tauschen Zahlen und Alt, hält sie ein anderer Finger', () => {
    const { layers } = built(swap(mutable(), KEYNIK.base, layerKeyToken(KEYNIK, 'numbers', 'hold'), tokenFor(KEYNIK, 'AltLeft')));
    expect(layers[LAYERS.numbers.id]).toMatchObject({ code: 'LayerNumbers', finger: 'lIndex', name: 'Zahlen' });
    expect(layers[LAYERS.symbols.id]).toMatchObject({ code: 'LayerSymbols', finger: 'lThumb', name: 'Symbole' });
  });

  it('Fehler: ein Zeichen ohne Platzcode (die Tasten-Datei verlangt einen Umschalter), eine doppelte benannte Taste, eine Taste, die auf der Grundebene nicht stehen darf', () => {
    const modifier = mutable();
    modifier.layers[0]!.tokens[indexOf(modifier, KEYNIK.base, 'q')] = '@';
    expect(() => built(modifier)).toThrow('„@“ lässt sich nicht ohne AltRight tippen (Buchstaben, Taste 1)');
    const twice = mutable();
    twice.layers[0]!.tokens[indexOf(twice, KEYNIK.base, 'q')] = tokenFor(KEYNIK, 'ShiftLeft');
    expect(() => built(twice)).toThrow(/steht auf der Grundebene mehr als einmal \(Platz ShiftLeft, .*nur Zeichen dürfen auf mehreren Tasten liegen/);
    const transparent = mutable();
    const through = tokenOfKind(KEYNIK, 'transparent');
    transparent.layers[0]!.tokens[indexOf(transparent, KEYNIK.base, tokenFor(KEYNIK, 'Tab'))] = through;
    expect(() => built(transparent)).toThrow(`„${through}“ steht auf der Grundebene nicht zur Wahl`);
  });

  it('Fehler: eine Ebene mit Haltetaste, die in der Zuordnung LAYER_PLACES fehlt (ein anderer Bezeichner in den Dateien), bricht den Bau mit der Stelle ab', () => {
    const renamed = JSON.parse(JSON.stringify(KEYNIK).replaceAll(`"${LAYERS.arrows.id}"`, '"lights"')) as KeynikData;
    expect(() => buildKeynik(renamed)).toThrow('die Ebenentaste „lights“ hat keinen Platznamen (LAYER_PLACES in keynikLabels.ts');
  });

  it('die Umschalttaste eines Griffs ist die Taste, die `press` an erster Stelle nennt (die Daten wählen sie, ZEHN keine Regel „Gegenhand“): für jedes Zeichen jeder Belegung', () => {
    for (const b of BUILT_LAYOUTS) {
      let withShift = 0;
      for (const [char, list] of Object.entries(b.data.typing)) {
        const stroke = b.layout.keystrokeFor(char);
        if (!stroke?.shift) continue;
        const grip = list.find((g) => isUsable(b.data, g) && g.shift && b.layout.keystrokeFor(char)?.key.code === b.places[g.key]!.code)!;
        expect(stroke.shift, `${b.data.id} ${char}`).toBe(b.data.keyboard.keys[grip.press[0]!]!.hand);
        expect(b.places[grip.press[0]!]!.code, `${b.data.id} ${char}`).toBe(stroke.shift === 'left' ? 'ShiftLeft' : 'ShiftRight');
        // die Lerneinheit des Großbuchstabens (Siegel „Umschalt links/rechts“, aus `STANDARD`) muss dieselbe Umschalttaste meinen, die das Bild hält
        if (/^[A-Z]$/.test(char)) expect(learnKey(char), `${b.data.id} ${char}`).toBe(stroke.shift === 'left' ? SHIFT_LEFT : SHIFT_RIGHT);
        withShift++;
      }
      expect(withShift, b.data.id).toBeGreaterThan(20);
    }
  });

  it('die Zuordnung der Ebenen mit eigenem Platznamen stimmt mit den Daten: jede Ebene mit Haltetaste auf der Grundebene hat einen Eintrag, jeder Eintrag eine Haltetaste', () => {
    for (const b of BUILT_LAYOUTS) {
      const holdLayers = Object.values(b.data.layerKeys).filter((k) => k.action === 'hold').map((k) => k.layer);
      for (const id of holdLayers) expect(LAYER_PLACES[id], `${b.data.id}: ${id}`).toBeDefined();
    }
    const held = Object.values(KEYNIK.layerKeys).filter((k) => k.action === 'hold').map((k) => k.layer);
    for (const id of Object.keys(LAYER_PLACES)) expect(held, id).toContain(id);
  });
});

describe('Corne: Beschriftung der Tasten kommt aus `legend` der Daten', () => {
  it('ein Eintrag unter `layer_send` hat keine eigene `legend`: dasselbe Kürzel steht unter `keys` oder `chars`, die Beschriftung kommt von dort', () => {
    for (const [layoutId, data] of DATA_SETS) {
      for (const [layerId, entries] of Object.entries(data.layerSend)) {
        for (const token of Object.keys(entries)) {
          const own = data.keys[token] ?? data.chars[token];
          expect(own, `${layoutId} ${layerId} ${token}`).toBeDefined();
          const layer = data.layers.find((l) => l.id === layerId)!;
          const index = layer.tokens.indexOf(token);
          if (index < 0) continue;
          const key = keyAt(data, layer, index);
          if (key.kind === 'named') expect(keyLabel(data, key), `${layoutId} ${layerId} ${token}`).toBe(data.keys[token]!.legend.tap);
        }
      }
    }
  });

  it('jede Taste, die auf einer Ebene stehen kann (Zeichen, benannte Taste, Ebenentaste), hat eine Beschriftung und einen Namen; keine Kopie der Namen im Spiel', () => {
    for (const [, data] of DATA_SETS) {
      for (const [token, e] of [...Object.entries(data.keys), ...Object.entries(data.chars)]) {
        expect(e.legend.tap.length, `${data.id} ${token}`).toBeGreaterThan(0);
        expect(e.legend.name.length, `${data.id} ${token}`).toBeGreaterThan(0);
      }
      for (const [token, k] of Object.entries(data.layerKeys)) expect(k.legend.tap, `${data.id} ${token}`).toBe(data.layers.find((l) => l.id === k.layer)!.title);
    }
  });

  it('das Bild zeigt `legend.tap`; nur Umschalt, Leertaste, Enter und Rücktaste zeigen ein Symbol oder nichts (die eine Ausnahme SYMBOL_LABELS, nach dem Code der Taste)', () => {
    const base = KEYNIK.layers[0]!;
    // alle Ebenen: auch die Pfeile und Medien („Entf“, „Stumm“) tragen das Wort der Daten
    const symbols = new Set<string>();
    for (const layer of KEYNIK.layers) {
      for (const i of layer.tokens.keys()) {
        const key = keyAt(KEYNIK, layer, i);
        if (key.kind === 'named' && keyLabel(KEYNIK, key) !== KEYNIK.keys[key.token]!.legend.tap) symbols.add(KEYNIK.keys[key.token]!.steps[0]!.code!);
      }
    }
    expect([...symbols].sort()).toEqual(['Backspace', 'Enter', 'ShiftLeft', 'ShiftRight', 'Space']);
    expect(SYMBOL_LABELS).toEqual({ ShiftLeft: '⇧', ShiftRight: '⇧', Space: '', Enter: '⏎', Backspace: '⟵' });
    const shown = (code: string): string => keyLabel(KEYNIK, keyAt(KEYNIK, base, base.tokens.indexOf(tokenFor(KEYNIK, code))));
    expect([shown('Escape'), shown('ControlLeft')]).toEqual(['Esc', 'Strg']);
    // eine Taste mit Umschalter ist keine Rücktaste (Strg mit Rücktaste löscht ein Wort): die Ausnahme gilt nur für eine einzelne Taste ohne Umschalter
    const deletesWord = Object.entries(KEYNIK.keys).filter(([, k]) => k.steps[0]?.code === 'Backspace' && k.steps[0].modifiers.length > 0).map(([t]) => t);
    const places = KEYNIK.layers.flatMap((l) => l.tokens.flatMap((t, i) => (deletesWord.includes(t) ? [[l, i, t] as const] : [])));
    expect(places.length).toBeGreaterThan(0);
    for (const [l, i, t] of places) expect(keyLabel(KEYNIK, keyAt(KEYNIK, l, i)), t).toBe(KEYNIK.keys[t]!.legend.tap);
  });

  it('die Ebenentasten heißen nach `legend` ihrer `layer_keys`: Halten und Einrasten gleich, in Sätzen `legend.name`', () => {
    // die Standardbelegung rastet durch zweimal Tippen ein und hat keine Einrast-Tasten
    const chain = CHAINED;
    const lockToken = LOCK_TOKEN;
    const where = chain.layers.find((l) => l.tokens.includes(lockToken))!;
    const holdAt = chain.layers.find((l) => l.tokens.includes(layerKeyToken(chain, 'numbers', 'hold')))!;
    const hold = keyAt(chain, holdAt, holdAt.tokens.indexOf(layerKeyToken(chain, 'numbers', 'hold')));
    const lock = keyAt(chain, where, where.tokens.indexOf(lockToken));
    expect(keyLabel(chain, hold)).toBe('Zahlen');
    expect(LAYER_NUMBERS.name).toBe('Zahlen');
    // die Einrast-Taste trägt im Bild dasselbe Wort (`legend.tap`; das Schloss kommt aus `action: "lock"`), im Satz ihren Namen der Daten
    expect(chain.layerKeys[lockToken]!.action).toBe('lock');
    expect([lock.kind, hold.kind]).toEqual(['lock', 'hold']);
    expect(keyLabel(chain, lock)).toBe('Zahlen');
    expect(sentenceName(chain, lock)).toBe('Zahlen einrasten');
    expect(sentenceName(chain, hold)).toBe('Zahlen');
    // der Hinweis nennt bei der 46 die Haltetaste auf der Grundebene; ohne eine solche die Einrast-Taste
    expect(BUILT_LAYOUTS[0]!.layout.locks?.find((l) => l.id === LAYERS.numbers.id)?.releaseKeys).toEqual(['Zahlen']);
    expect(buildKeynik(chain).layout.locks?.find((l) => l.id === LAYERS.numbers.id)?.releaseKeys).toEqual(['Zahlen einrasten']);
  });

  it('ändern die Daten die Beschriftung, folgt das Bild (keine Kopie im Spiel)', () => {
    const m = mutable() as unknown as { keys: Record<string, { legend: { tap: string; name: string } }>; layerKeys: Record<string, { legend: { tap: string; name: string } }> };
    m.keys[tokenFor(KEYNIK, 'Tab')]!.legend = { tap: 'Tabulator', name: 'Tabulator' };
    m.layerKeys[layerKeyToken(KEYNIK, 'symbols', 'hold')]!.legend = { tap: 'Zeichen', name: 'Zeichentaste' };
    const { board, layers } = built(m as unknown as Mutable);
    expect(board.keys.find((k) => k.code === 'Tab')?.label).toBe('Tabulator');
    expect(layers[LAYERS.symbols.id]).toMatchObject({ name: 'Zeichentaste' });
    expect(board.shape?.extras.find((e) => e.code === 'LayerSymbols')?.label).toBe('Zeichen');
  });
});

describe.each(ALL_KEYBOARD_LAYOUTS.map((k) => [k.id, k] as const))('Tastatur %s', (_id, layout) => {
  it('jeder Platz hat einen eigenen Code', () => {
    const codes = layout.keys.map((k) => k.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('Corne: Finger, Ruhetasten und Tastencodes kommen aus den Daten', () => {
  it('der Finger einer Taste steht in ihrem Eintrag in der Tastatur-Datei (Hand und Finger); die Daumentasten sind die mit thumb, in welcher Reihe auch immer', () => {
    const m = mutable();
    m.keyboard.keys[indexOf(m, KEYNIK.base, 'g')]!.finger = 'middle';
    m.keyboard.keys[indexOf(m, KEYNIK.base, 'h')]!.finger = 'middle';
    m.keyboard.keys[indexOf(m, KEYNIK.base, 'b')]!.finger = 'thumb';
    m.keyboard.keys[indexOf(m, KEYNIK.base, 'n')]!.finger = 'thumb';
    const { board } = built(m);
    const of = (code: string) => board.keys.find((k) => k.code === code)!;
    expect(of('KeyG')).toMatchObject({ finger: 'lMiddle', row: 2 });
    expect(of('KeyH')).toMatchObject({ finger: 'rMiddle', row: 2 });
    expect(of('KeyB')).toMatchObject({ finger: 'lThumb', row: 4 });
    expect(of('KeyN')).toMatchObject({ finger: 'rThumb', row: 4 });
  });

  it('die Grundstellung ist die Ruhetaste jedes Fingers, Hand und Finger stehen in ihrem Eintrag', () => {
    const m = mutable();
    const [f, g, h] = ['f', 'g', 'h'].map((t) => m.keyboard.keys[indexOf(m, KEYNIK.base, t)]!) as [Mutable['keyboard']['keys'][0], Mutable['keyboard']['keys'][0], Mutable['keyboard']['keys'][0]];
    const j = m.keyboard.keys[indexOf(m, KEYNIK.base, 'j')]!;
    f.resting = false;
    g.resting = true;
    j.resting = false;
    h.resting = true;
    const { board } = built(m);
    expect(board.home).toMatchObject({ lIndex: 'KeyG', rIndex: 'KeyH', lThumb: 'Space', rThumb: 'Enter' });
    expect(board.home.lPinky).toBe('KeyA');
  });

  it('die Reihe im Bild zählt von der Reihe der Ruhetasten, nicht von einem Zeichen', () => {
    const m = mutable();
    for (const k of m.keyboard.keys) if (k.resting && k.finger !== 'thumb') k.resting = false;
    for (const t of ['y', 'x', 'c', 'v', 'm', ',', '.', '-']) m.keyboard.keys[indexOf(m, KEYNIK.base, t)]!.resting = true;
    const { board } = built(m);
    // die untere Reihe (y x c v b) ist jetzt die Grundreihe, Reihe 2; die Reihe von a s d f eine darüber
    expect([board.keys.find((k) => k.code === 'KeyZ')!.row, board.keys.find((k) => k.code === 'KeyA')!.row, board.keys.find((k) => k.code === 'KeyQ')!.row]).toEqual([2, 1, 0]);
  });

  it('ohne Ruhetasten, mit Ruhetasten in zwei Reihen oder mit einer Reihe zu weit von der Grundreihe bricht der Bau ab', () => {
    const none = mutable();
    for (const k of none.keyboard.keys) k.resting = false;
    expect(() => built(none)).toThrow('keine Ruhetasten');
    const two = mutable();
    two.keyboard.keys[indexOf(two, KEYNIK.base, 'z')]!.resting = true;
    expect(() => built(two)).toThrow(/ruhen in den Reihen/);
    const far = mutable();
    for (const k of far.keyboard.keys) if (k.resting && k.finger !== 'thumb') k.resting = false;
    far.keyboard.keys[indexOf(far, KEYNIK.base, 'q')]!.row = -2;
    far.keyboard.keys[indexOf(far, KEYNIK.base, 'q')]!.resting = true;
    expect(() => built(far)).toThrow(/liegt zu weit von der Grundreihe/);
    const twice = mutable();
    twice.keyboard.keys[indexOf(twice, KEYNIK.base, 'g')]!.resting = true;
    expect(() => built(twice)).toThrow('hat zwei Ruhetasten');
  });

  it('der Platz einer Taste ist ihr Tastencode aus der Tasten-Datei', () => {
    const m = mutable();
    m.keys[tokenFor(KEYNIK, 'Escape')]!.steps[0]!.code = 'F13';
    m.chars.q!.steps[0]!.code = 'KeyW';
    m.chars.w!.steps[0]!.code = 'KeyQ';
    const { board, layout } = built(m);
    expect(board.shape!.extras.map((e) => e.code)).toContain('F13');
    expect(layout.keystrokeFor('q')?.key.code).toBe('KeyW');
    expect(layout.keystrokeFor('w')?.key.code).toBe('KeyQ');
  });

  it('ein Zeichen, dessen Griffe die Daten unbrauchbar nennen (hier als Tottaste; die Regeln prüft keynikReader.test.ts), ist nicht tippbar; seine Taste steht mit ihrem Namen im Bild', () => {
    const m = mutable();
    for (const g of [...m.typing.q!, ...m.typing.Q!, ...m.typing['@']!]) g.dead = true;
    const { layout, board } = built(m);
    expect(layout.isTypeable('q')).toBe(false);
    expect(board.shape!.extras.find((e) => e.code === 'KeyQ')).toMatchObject({ label: 'q' });
  });

  it('eine Taste ohne Tastencode auf der Grundebene und eine ohne Schritte brechen den Bau mit der Stelle ab', () => {
    const none = mutable();
    none.chars.q!.steps[0]!.code = null;
    expect(() => built(none)).toThrow('„q“ hat keinen Tastencode (Buchstaben, Taste 1)');
    const empty = mutable();
    empty.chars.q!.steps = [];
    expect(() => built(empty)).toThrow('„q“ steht auf der Grundebene nicht zur Wahl (Buchstaben, Taste 1)');
  });

  it('trägt eine Ebene auf dem Platz einer Taste ohne Zeichen ein Zeichen (das ^ der Symbole auf dem Platz von Tab), ist der Platz eine Taste mit Zeichen', () => {
    const { layout, board } = buildKeynik(KEYNIK);
    expect(board.shape!.extras.map((e) => e.code)).not.toContain('Tab');
    expect(layout.keys.find((k) => k.code === 'Tab')).toMatchObject({ base: '', layers: { LayerSymbols: '^' }, label: 'Tab' });
    // ohne brauchbaren Griff auf diesem Platz bleibt sie eine Taste mit Aufschrift
    const m = mutable();
    for (const g of m.typing['^']!) g.dead = true;
    expect(built(m).board.shape!.extras.map((e) => e.code)).toContain('Tab');
  });
});

describe('Corne: Beschriftung der Ebene Symbole mit und ohne Verbindung', () => {
  it('jede Ebene jeder Belegung: ohne Verbindung dieselben Zeichen wie mit; mehr zeigt das Bild mit Verbindung nur auf durchlässigen Tasten (das Zeichen der Grundebene)', () => {
    for (const [layoutId, data] of DATA_SETS) {
      const { layout, places, layers } = buildKeynik(data);
      const base = stateLabels(data, places, layerState(), false);
      for (const [id, layer] of Object.entries(layers)) {
        const live = stateLabels(data, places, layerState([data.layers.find((l) => l.id === id)!.number]), false);
        for (const k of layout.keys) {
          const off = k.layers?.[layer.code];
          const shown = live.get(k.code);
          if (off !== undefined) expect(shown, `${layoutId} ${id} ${k.code}`).toMatchObject({ kind: 'char', text: off });
          else if (shown?.kind === 'char') expect(shown.text, `${layoutId} ${id} ${k.code}`).toBe(base.get(k.code)?.text);
        }
      }
    }
  });
});

describe('Corne: Namen der Tasten je Ebene mit und ohne Verbindung', () => {
  it('jede Ebene jeder Belegung: jede benannte Taste (auch Ebenentasten, Pfeile, Medien) zeigt ohne Verbindung den Namen, den die Verbindung zeigt; das Schloss der Einrast-Tasten kommt aus `layerLocks` und `lockKey`', () => {
    for (const [layoutId, data] of DATA_SETS) {
      const { layout, places, layers } = buildKeynik(data);
      for (const [id, layer] of Object.entries(layers)) {
        const live = stateLabels(data, places, layerState([data.layers.find((l) => l.id === id)!.number]), false);
        const cells = [...layout.keys.map((k) => [k.code, k.layerNames?.[layer.code], k.layers?.[layer.code]] as const), ...(layout.shape?.extras ?? []).map((x) => [x.code, x.layerNames?.[layer.code], undefined] as const)];
        for (const [code, name, char] of cells) {
          const shown = live.get(code);
          if (name !== undefined && char === undefined) expect(shown, `${layoutId} ${id} ${code}`).toMatchObject({ kind: 'name', text: name });
        }
      }
    }
  });
  it('Symbole gehalten: die Einrast-Taste trägt ihr Schloss (`layerLocks`), die Haltetasten der Grundebene keines', () => {
    const { layout } = buildKeynik(CHAINED);
    const cells = [...(layout.shape?.extras ?? []), ...layout.keys];
    expect(cells.some((c) => (c.layerLocks?.length ?? 0) > 0)).toBe(true);
    expect(cells.filter((c) => (c.layerLocks?.length ?? 0) > 0 && c.layerNames === undefined)).toEqual([]);
  });
  it('die echte Belegung rastet durch zweimal Tippen ein: keine Ebenentaste trägt ein offenes Schloss, auf keiner Ebene', () => {
    const { layout, places } = buildKeynik(KEYNIK);
    expect([...(layout.shape?.extras ?? []), ...layout.keys].filter((c) => (c.layerLocks?.length ?? 0) > 0)).toEqual([]);
    for (const layer of KEYNIK.layers) expect([...stateLabels(KEYNIK, places, layerState([layer.number]), false).values()].filter((l) => l.lockKey)).toEqual([]);
  });
});

describe('Corne: Zusatztasten zum Wählen von Antworten', () => {
  it('sind die Zeichen der Grundebene auf den Plätzen von ↑ und ↓ der Pfeil-Ebene', () => {
    expect(KEYNIK_KEYBOARD.choiceKeys).toEqual({ up: 'i', down: 'k' });
    expect(STANDARD.choiceKeys).toBeUndefined();
  });
  it('folgen den Daten: tauschen ↑ und ↓ die Plätze, tauschen die Tasten', () => {
    const arrow = (code: string) => tokenFor(KEYNIK, code, LAYERS.arrows);
    expect(built(swap(mutable(), LAYERS.arrows.id, arrow('ArrowUp'), arrow('ArrowDown'))).layout.choiceKeys).toEqual({ up: 'k', down: 'i' });
  });
  it('tragen zwei Ebenen Pfeiltasten, gilt die erste nach `order`', () => {
    const m = mutable();
    // die Medien-Ebene bekommt dieselben Pfeiltasten auf anderen Plätzen (q, w); es gilt die Ebene, die `order` zuerst nennt
    const media = m.layers.find((l) => l.id === LAYERS.media.id)!.tokens;
    media[indexOf(m, KEYNIK.base, 'q')] = tokenFor(KEYNIK, 'ArrowUp', LAYERS.arrows);
    media[indexOf(m, KEYNIK.base, 'w')] = tokenFor(KEYNIK, 'ArrowDown', LAYERS.arrows);
    const first = LAYERS.arrows.order < LAYERS.media.order ? { up: 'i', down: 'k' } : { up: 'q', down: 'w' };
    expect(built(m).layout.choiceKeys).toEqual(first);
  });
  it('fehlen, wenn die Daten keine Pfeiltasten tragen', () => {
    const m = mutable();
    const up = tokenFor(KEYNIK, 'ArrowUp', LAYERS.arrows);
    for (const l of m.layers) l.tokens = l.tokens.map((t) => (t === up ? tokenOfKind(KEYNIK, 'off') : t));
    expect(built(m).layout.choiceKeys).toBeUndefined();
  });
});

describe('Corne: längstes Wort auf einer Taste ohne Zeichen (Größe für lesbare Namen)', () => {
  /** Die Daten mit nur diesen Tasten auf der Grundebene, sonst leer */
  const only = (m: Mutable, tokens: string[]): KeynikData => {
    const off = tokenOfKind(KEYNIK, 'off');
    for (const l of m.layers) l.tokens = l.tokens.map(() => off);
    m.layers[0]!.tokens = tokens;
    return m as unknown as KeynikData;
  };
  /** Die Daten mit nur einer Taste, deren Aufschrift `tap` ist */
  const named = (tap: string): KeynikData => {
    const m = mutable();
    const tab = tokenFor(KEYNIK, 'Tab');
    (m as unknown as { keys: Record<string, { legend: { tap: string } }> }).keys[tab]!.legend.tap = tap;
    return only(m, [tab]);
  };

  it('die echten Daten: acht („Programm“, „Desktop←“)', () => {
    expect(longestNameWord(KEYNIK)).toBe(8);
    expect(KEYNIK_KEYBOARD.shape?.nameWord).toBe(8);
  });
  it('zählt das längste Wort ohne Trennstelle: nach Leerzeichen, Bindestrich und Plus darf ein Name umbrechen', () => {
    expect(longestNameWord(named('Mikro stumm'))).toBe(5); // „stumm“
    expect(longestNameWord(named('Programm'))).toBe(8);
    expect(longestNameWord(named('Alt+Enter'))).toBe(5); // „Alt+“, „Enter“
    expect('Alt+Enter'.split(PLUS_BREAK)).toEqual(['Alt+', 'Enter']);
    expect('+'.split(PLUS_BREAK)).toEqual(['+']); // ein Plus allein hat keine Trennstelle
  });
  it('zählt auch die Namen der Ebenentasten (Halten und Einrasten)', () => {
    expect(longestNameWord(only(mutable(), [layerKeyToken(KEYNIK, 'symbols', 'hold')]))).toBe(7); // „Symbole“
    const chain = CHAINED;
    const off = tokenOfKind(chain, 'off');
    const lockOnly = { ...chain, layers: chain.layers.map((l, i) => ({ ...l, tokens: i === 0 ? [LOCK_TOKEN] : l.tokens.map(() => off) })) };
    expect(longestNameWord(lockOnly)).toBe(6); // „Zahlen“: die Einrast-Taste trägt kein längeres Wort („Zahlen einrasten“ steht nur in Sätzen)
  });
  it('ist 0 ohne Namen', () => {
    expect(longestNameWord(only(mutable(), ['a']))).toBe(0);
  });
});

describe('eine Antwort für das Bild mit und ohne Verbindung (`faceOf`)', () => {
  it('jede Ebene mit Haltetaste jeder Belegung, jeder Platz: derselbe Text, dieselbe Art, dasselbe Schloss; durchlässig sagt ohne Verbindung nichts', () => {
    for (const [layoutId, data] of DATA_SETS) {
      const { layout, places, layers } = buildKeynik(data);
      const cells = new Map<string, { layers?: Readonly<Record<string, string>>; layerNames?: Readonly<Record<string, string>>; layerLocks?: readonly string[] }>(
        [...layout.keys, ...layout.shape!.extras].map((k) => [k.code, k]),
      );
      for (const [id, layer] of Object.entries(layers)) {
        const of = data.layers.find((l) => l.id === id)!;
        const live = stateLabels(data, places, layerState([of.number]), false);
        for (const { index, code } of places) {
          const where = `${layoutId} ${id} ${code}`;
          const cell = cells.get(code)!;
          const shown = live.get(code)!;
          if (keyAt(data, of, index).kind === 'transparent') {
            expect([cell.layers?.[layer.code], cell.layerNames?.[layer.code]], where).toEqual([undefined, undefined]);
            continue;
          }
          expect(cell.layerNames?.[layer.code] ?? '', where).toBe(shown.text);
          // ein Zeichen steht an den Tasten mit Zeichen auch unter `layers`; eine Taste ohne Zeichen hat keine
          if ('base' in cell) expect(cell.layers?.[layer.code], where).toBe(shown.kind === 'char' ? shown.text : undefined);
          expect(cell.layerLocks?.includes(layer.code) === true, where).toBe(shown.lockKey === true);
        }
      }
    }
  });

  it('eine Taste mit Doppelfunktion (unter `keys` geführt), die ein Zeichen schreibt, zeigt das Zeichen; die Leertaste bleibt ein Name ohne Aufschrift', () => {
    const base = baseLayerOf(KEYNIK);
    const at = base.tokens.indexOf('f');
    const doubled: KeynikData = {
      ...KEYNIK,
      keys: { ...KEYNIK.keys, 'f-doppelt': KEYNIK.chars.f! },
      layers: KEYNIK.layers.map((l) => (l === base ? { ...l, tokens: l.tokens.map((t, i) => (i === at ? 'f-doppelt' : t)) } : l)),
    };
    expect(keyAt(doubled, baseLayerOf(doubled), at).kind).toBe('named');
    const { places } = buildKeynik(doubled);
    expect(stateLabels(doubled, places, layerState(), false).get(places[at]!.code)).toMatchObject({ kind: 'char', text: 'f' });
    expect(buildKeynik(KEYNIK).layout.keys.find((k) => k.code === 'Space')!.base).toBe(' ');
    expect(stateLabels(KEYNIK, KEYNIK_PLACES, layerState(), false).get('Space')).toMatchObject({ kind: 'name', text: '' });
  });
});

describe('Fehler im Bau, die sonst erst im Spiel auffielen', () => {
  it('zwei Haltetasten für dieselbe Ebene auf der Grundebene', () => {
    const m = mutable();
    m.layers[0]!.tokens[indexOf(m, KEYNIK.base, tokenFor(KEYNIK, 'Tab'))] = layerKeyToken(KEYNIK, 'numbers', 'hold');
    expect(() => built(m)).toThrow(`die Ebene „${LAYERS.numbers.id}“ hat zwei Haltetasten auf der Grundebene`);
  });

  it('ein Finger, der ein Zeichen tippt, ohne Ruhetaste', () => {
    const m = mutable();
    for (const k of m.keyboard.keys) if (k.finger === 'ring' && k.hand === 'right') k.resting = false;
    expect(() => built(m)).toThrow('der Finger rRing tippt auf der Tastatur');
  });

  it('ein Griff, der seine Ebene nicht über die Haltetaste der Grundebene erreicht', () => {
    const m = mutable();
    for (const g of m.typing['7']!) g.layerKeys = [0];
    expect(() => built(m)).toThrow(`der Griff für „7“ erreicht die Ebene „${LAYERS.numbers.id}“ nicht über deren Haltetaste`);
  });
});
