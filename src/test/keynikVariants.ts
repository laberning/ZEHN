// Abgewandelte Daten der Standardbelegung, im Speicher gerechnet: Was das Format erlaubt und die Corne mit 46 Tasten nicht hat, prüfen Bau und Bild an ihnen.
// Es sind keine Belegungen des Spiels.

import type { KeynikData, KeynikGrip, KeynikKeyPlace } from '../domain/keynikData.ts';
import { baseLayerOf, keyAt } from '../domain/keynikData.ts';
import { KEYNIK, LAYERS, layerKeyToken, tokenOfKind } from './keyboard.ts';
import { dataOf, layoutIdsOf } from './keynikFiles.ts';

/** Kürzel der Einrast-Taste in `CHAINED` */
export const LOCK_TOKEN = 'zahlen-einrasten';

/**
 * Die Zahlen nur über die Symbole: Ihre Haltetaste sitzt auf der Ebene Symbole (jeder Griff hält zwei Tasten nacheinander), dort und auf den Zahlen selbst eine Einrast-Taste (`action: "lock"`);
 * auf der Grundebene sitzt dafür ein zweites Komma; zweimal Tippen rastet nichts ein
 */
export const CHAINED: KeynikData = (() => {
  const base = baseLayerOf(KEYNIK);
  const { numbers, symbols } = LAYERS;
  const hold = layerKeyToken(KEYNIK, 'numbers', 'hold');
  const holdAt = base.tokens.indexOf(hold);
  const symbolsAt = base.tokens.indexOf(layerKeyToken(KEYNIK, 'symbols', 'hold'));
  const free = symbols.tokens.findIndex((_, i) => i !== holdAt && i !== symbolsAt && ['off', 'transparent'].includes(keyAt(KEYNIK, symbols, i).kind));
  const chained = (g: KeynikGrip): KeynikGrip =>
    g.layer === numbers.id ? { ...g, layerKeys: [symbolsAt, holdAt], press: [...g.press.slice(0, g.shift ? 1 : 0), symbolsAt, holdAt, g.key] } : g;
  return {
    ...KEYNIK,
    doubleTapLock: false,
    layers: KEYNIK.layers.map((l) => {
      if (l.id === base.id) return { ...l, tokens: l.tokens.map((t) => (t === hold ? ',' : t)) };
      if (l.id === symbols.id) return { ...l, tokens: l.tokens.map((t, i) => (i === holdAt ? hold : i === free ? LOCK_TOKEN : t)) };
      if (l.id === numbers.id) return { ...l, tokens: l.tokens.map((t, i) => (i === free ? LOCK_TOKEN : t)) };
      return l;
    }),
    layerKeys: { ...KEYNIK.layerKeys, [LOCK_TOKEN]: { action: 'lock', layer: numbers.id, legend: { tap: numbers.title, name: `${numbers.title} einrasten` } } },
    typing: Object.fromEntries(Object.entries(KEYNIK.typing).map(([c, grips]) => [c, grips.map(chained)])),
  };
})();

/** Eine Reihe mehr über den Buchstaben, mit den Ziffern und einem zweiten ß (ein Zeichen auf zwei Tasten der Grundebene) */
export const WITH_ROW: KeynikData = (() => {
  const count = KEYNIK.keyboard.keys.length;
  const added = [...'1234567890ß'];
  const transparent = tokenOfKind(KEYNIK, 'transparent');
  const place = (i: number): KeynikKeyPlace => ({ hand: i < 5 ? 'left' : 'right', row: 0, x: i, y: 0, rotation: 0, width: 1, height: 1, finger: i < 5 ? 'ring' : 'index', resting: false });
  const onRow = (key: number): KeynikGrip => ({ layer: KEYNIK.base, key, shift: false, dead: false, os: KEYNIK.systems, needs: [], layerKeys: [], press: [key] });
  const digits = added.filter((c) => c !== 'ß').map((c, i): [string, KeynikGrip[]] => [c, [onRow(count + i), ...KEYNIK.typing[c]!]]);
  return {
    ...KEYNIK,
    keyboard: {
      ...KEYNIK.keyboard,
      size: [KEYNIK.keyboard.size[0], KEYNIK.keyboard.size[1] + 1],
      keys: [...KEYNIK.keyboard.keys.map((k) => ({ ...k, row: k.row + 1, y: k.y + 1 })), ...added.map((_, i) => place(i))],
    },
    layers: KEYNIK.layers.map((l) => ({ ...l, tokens: [...l.tokens, ...added.map((c) => (l.id === KEYNIK.base ? c : transparent))] })),
    typing: { ...KEYNIK.typing, ...Object.fromEntries(digits), ß: [...KEYNIK.typing.ß!, onRow(count + added.indexOf('ß'))] },
  };
})();

/** Jede Kopie und die abgewandelten Daten, mit einem Namen für die Meldung */
export const DATA_SETS: readonly (readonly [name: string, data: KeynikData])[] = [...layoutIdsOf().map((id) => [id, dataOf(id)] as const), ['Kette', CHAINED], ['Reihe mehr', WITH_ROW]];
