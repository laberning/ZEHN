import { describe, expect, it } from 'vitest';
import { buildKeynik } from './keynikBoard.ts';
import { stateLabels } from './keynikState.ts';
import { sentenceName } from './keynikLabels.ts';
import { STANDARD } from './keyboard.ts';
import { LOCK_HINT_LIMIT, NO_LOCK_HINT, lockExplaining, lockInTheWay, nextLockHint, releasesLock, type Attempt, type LayerLock, type LockHintState } from './layerLock.ts';
import { lockableLayers } from './keynikRules.ts';
import type { KeyboardState } from './keyboardState.ts';
import { LAYERS, KEYNIK, layerState, tokenOfKind, KEYNIK_KEYBOARD } from '../test/keyboard.ts';
import { RECENT_KEPT, noteDiscarded, startTyping, typeChar } from './typing.ts';
import type { KeynikData, KeynikLabelled, KeynikKey } from './keynikData.ts';
import { dataOf, layoutIdsOf } from '../test/keynikFiles.ts';
import { CHAINED, DATA_SETS } from '../test/keynikVariants.ts';

const label = (k: Extract<KeynikKey, { kind: 'hold' | 'lock' }>) => sentenceName(KEYNIK, k);
const locks = lockableLayers(KEYNIK, label);
const byId = (id: string): LayerLock => locks.find((l) => l.id === id)!;
const [numbers, arrows, symbols, media] = [byId(LAYERS.numbers.id), byId(LAYERS.arrows.id), byId(LAYERS.symbols.id), byId(LAYERS.media.id)];
/** Die einrastbaren Ebenen in der Reihenfolge des Layouts (`order`) */
const inOrder = [LAYERS.arrows, LAYERS.symbols, LAYERS.numbers, LAYERS.media].sort((a, b) => a.order - b.order);
const misses = (...pairs: [string, string][]): Attempt[] => pairs.map(([expected, typed], at) => ({ expected, typed, at }));
/** ein verworfener Anschlag des Ziffernblocks an dieser Stelle */
const dropped = (expected: string, typed: string, at = 0): Attempt => ({ expected, typed, at, discarded: true });

describe('einrastbare Ebenen aus den Daten', () => {
  it('Zahlen, Symbole, Pfeile und Medien lassen sich durch zweimal Tippen einrasten; die Löse-Taste ist die Haltetaste, bei den Medien die der Symbole oder Pfeile', () => {
    // in der Reihenfolge des Layouts (`order`), die Nummer ist die der Firmware
    expect(locks.map((l) => [l.id, l.number])).toEqual(inOrder.map((l) => [l.id, l.number]));
    expect(locks.map((l) => [l.title, l.releaseKeys]).sort()).toEqual([
      ['Medien', ['Symbole', 'Pfeile']],
      ['Pfeile', ['Pfeile']],
      ['Symbole', ['Symbole']],
      ['Zahlen', ['Zahlen']],
    ]);
    expect(KEYNIK_KEYBOARD.locks).toEqual(locks);
    expect(STANDARD.locks).toBeUndefined();
  });

  it('die Zahlen schreiben rechts Ziffern und Rechenzeichen, links deckt sie nur t (`:`) und g (`,`)', () => {
    const right = [...'zuiopühjklöänm'];
    expect(right.map((c) => numbers.shadow.get(c))).toEqual(['*', '7', '8', '9', '%', '€', '/', '4', '5', '6', '+', '=', '.', '1']);
    expect([...'tg'].map((c) => numbers.shadow.get(c))).toEqual([':', ',']);
    for (const c of 'qwerasdfyxcvbß') expect(numbers.shadow.has(c), c).toBe(false);
    // `,` und `.` schreibt die Ebene selbst: sie bleiben tippbar
    expect(numbers.shadow.has(',')).toBe(false);
    expect(numbers.shadow.has('.')).toBe(false);
    expect(numbers.shadow.has('J')).toBe(true);
    // Umschalt ändert auf der Ziffernseite nichts (die Daten nennen dort kein Umschalt-Zeichen): Großbuchstaben werden zu denselben Ziffern
    expect([...'JUÖ'].map((c) => numbers.shadow.get(c))).toEqual(['4', '7', '+']);
    expect(numbers.shadow.has('f')).toBe(false);
  });

  it('die Symbole decken beide Hände, ß bleibt', () => {
    expect([...'qfjkl'].map((c) => symbols.shadow.get(c))).toEqual(['@', ')', "'", '|', '!']);
    expect(symbols.shadow.has('ß')).toBe(false);
  });

  it('Pfeile und Medien schreiben auf den überdeckten Plätzen keine Zeichen', () => {
    expect(arrows.shadow.get('j')).toBeNull();
    expect(arrows.shadow.get('d')).toBeUndefined();
    expect(media.shadow.has('k')).toBe(true);
  });

  it('eine Ebene ohne `double_tap_lock` oder ohne Haltetaste ist nicht einrastbar', () => {
    const without = (data: KeynikData, role: 'numbers' | 'symbols'): KeynikData => ({
      ...data,
      layers: data.layers.map((l) => ({ ...l, tokens: l.tokens.map((t) => (data.layerKeys[t]?.layer === LAYERS[role].id ? tokenOfKind(data, 'transparent') : t)) })),
    });
    expect(lockableLayers({ ...KEYNIK, doubleTapLock: false }, label)).toEqual([]);
    expect(lockableLayers(without(KEYNIK, 'numbers'), label).map((l) => l.id)).toEqual(inOrder.map((l) => l.id).filter((id) => id !== LAYERS.numbers.id));
    // ohne die Haltetaste der Symbole fallen auch die Medien weg (`when`)
    expect(lockableLayers(without(KEYNIK, 'symbols'), label).map((l) => l.id)).toEqual([LAYERS.arrows.id, LAYERS.numbers.id]);
    expect(() => lockableLayers({ ...KEYNIK, base: 'gibtesnicht' }, label)).toThrow('die Ebene „gibtesnicht“ fehlt');
  });

  it('Einrast-Tasten (ohne `double_tap_lock`) rasten ein, gelöst von der Haltetaste; eine Ebene ohne beides nicht', () => {
    const data = CHAINED;
    const found = lockableLayers(data, (k) => sentenceName(data, k));
    expect(found.map((l) => l.id)).toEqual([LAYERS.numbers.id]);
    expect(found[0]!.releaseKeys).toHaveLength(1);
    const strip = { ...data, layers: data.layers.map((l) => ({ ...l, tokens: l.tokens.map((t) => (data.layerKeys[t]?.action === 'lock' ? tokenOfKind(data, 'transparent') : t)) })) };
    expect(lockableLayers(strip, () => 'x')).toEqual([]);
  });
});

describe('überdeckt sind auch Umschaltzeichen und Zeichen benannter Tasten', () => {
  it('`;` und `_` sitzen mit Umschalt auf Tasten, deren Zeichen ohne Umschalt die Zahlen anderswo schreiben; `!` sitzt auf der Rücktaste', () => {
    for (const c of ';_!') expect(numbers.shadow.has(c), c).toBe(true);
    for (const c of ',.-:') expect(numbers.shadow.has(c), c).toBe(false);
    expect(arrows.shadow.has('!')).toBe(true);
    expect(media.shadow.has('!')).toBe(true);
    for (const c of ';_!') expect(lockInTheWay(locks, layerState([], [LAYERS.numbers.number]), c), c).toBe(numbers);
  });

  it('ein vergessenes Shift ist kein Beleg: `_` wird bei den Zahlen zu `-` wie ohne Shift; `;` wird zur 2 und ist einer', () => {
    expect(numbers.shadow.get('_')).toBeNull();
    expect(lockExplaining(locks, misses(['_', '-'], ['_', '-'], ['_', '-']))).toEqual([]);
    expect(numbers.shadow.get(';')).toBe('2');
    expect(lockExplaining(locks, misses([';', '2'], [';', '2'], [';', '2']))).toEqual([numbers]);
  });

  it('jedes Zeichen der Grundebene, das das Bild bei eingerasteter Ebene nirgends zeigt (ohne und mit Shift), ist gesperrt (jede Belegung)', () => {
    for (const [layoutId, data] of DATA_SETS) {
      const built = buildKeynik(data);
      const shown = (state: KeyboardState): Set<string> =>
        new Set([false, true].flatMap((shift) => [...stateLabels(data, built.places, state, shift).values()].filter((l) => l.kind === 'char').map((l) => l.text)));
      const rest = shown(layerState());
      for (const lock of built.layout.locks ?? []) {
        const locked = shown(layerState([], [lock.number]));
        const missing = [...rest].filter((c) => !locked.has(c) && built.layout.isTypeable(c) && !lock.shadow.has(c));
        expect(missing, `${layoutId}: ${lock.id}`).toEqual([]);
      }
    }
  });
});

describe('das getippte Zeichen ist `text` des Eintrags, nicht das Kürzel der Taste', () => {
  const withText = (data: KeynikData, token: string, text: string): KeynikData => ({
    ...data,
    chars: { ...data.chars, [token]: { ...data.chars[token]!, text } },
    keys: Object.fromEntries(Object.entries(data.keys).map(([t, e]): [string, KeynikLabelled] => [t, t === token ? { ...e, text } : e])),
    layerSend: Object.fromEntries(Object.entries(data.layerSend).map(([id, m]) => [id, Object.fromEntries(Object.entries(m).filter(([t]) => t !== token))])),
  });
  it('ein Kürzel, dessen Eintrag etwas anderes schreibt: die Ebene nennt das geschriebene Zeichen', () => {
    const changed = lockableLayers(withText(KEYNIK, 'j', 'ĵ'), label).find((l) => l.id === LAYERS.numbers.id)!;
    expect(changed.shadow.get('ĵ')).toBe('4');
    expect(changed.shadow.has('ĵ')).toBe(true);
    expect(changed.shadow.has('j')).toBe(false);
  });
  it('eine Zeichentaste, die nichts schreibt (eine Tottaste wartet, `text` ist null), ist weder gesperrt noch tippbar: sie fehlt in `shadow`', () => {
    const withoutText = (data: KeynikData, token: string): KeynikData => ({ ...data, chars: { ...data.chars, [token]: { ...data.chars[token]!, text: null } } });
    const changed = lockableLayers(withoutText(KEYNIK, 'j'), label).find((l) => l.id === LAYERS.numbers.id)!;
    expect(changed.shadow.has('j')).toBe(false);
  });
  it('die Kopien der Keynik-Seite: `text` einer Zeichentaste ist das Zeichen selbst, wo sie eines schreibt (sonst null)', () => {
    for (const layoutId of layoutIdsOf()) {
      const data = dataOf(layoutId);
      const odd = Object.entries(data.chars).filter(([t, e]) => e.text !== null && e.text !== t).map(([t]) => t);
      expect(odd, layoutId).toEqual([]);
      expect(lockableLayers(data, () => 'x').length, layoutId).toBeGreaterThan(0);
    }
  });
});

describe('ohne Verbindung: welche Ebene erklärt die Fehler?', () => {
  it('drei Fehler hintereinander, jeder genau das Zeichen des Platzes auf der Zahlen-Ebene: die Zahlen', () => {
    expect(lockExplaining(locks, misses(['j', '4'], ['j', '4'], ['j', '4']))).toEqual([numbers]);
    // jedes Mal ein anderes Zeichen, immer das des richtigen Platzes
    expect(lockExplaining(locks, misses(['j', '4'], ['k', '5'], ['u', '7']))).toEqual([numbers]);
    // nur die letzten drei zählen
    expect(lockExplaining(locks, misses(['a', 's'], ['j', '4'], ['j', '4'], ['j', '4']))).toEqual([numbers]);
  });

  it('weniger als drei, oder ein Tippfehler dazwischen: nichts', () => {
    expect(lockExplaining(locks, misses(['j', '4'], ['j', '4']))).toEqual([]);
    expect(lockExplaining(locks, misses(['j', '4'], ['j', 'k'], ['j', '4']))).toEqual([]);
    expect(lockExplaining(locks, misses(['j', '4'], ['j', '4'], ['j', '5']))).toEqual([]);
    expect(lockExplaining(locks, [])).toEqual([]);
  });

  it('die Symbole werden an ihren Zeichen erkannt', () => {
    expect(lockExplaining(locks, misses(['j', "'"], ['k', '|'], ['l', '!']))).toEqual([symbols]);
  });

  it('echte Tippfehler an Nachbartasten lösen nichts aus', () => {
    expect(lockExplaining(locks, misses(['j', 'k'], ['j', 'h'], ['j', 'u']))).toEqual([]);
    expect(lockExplaining(locks, misses(['f', 'd'], ['f', 'g'], ['f', 'r']))).toEqual([]);
  });

  it('linke Hand: die Buchstaben bleiben, es gibt nichts zu erklären', () => {
    expect(lockExplaining(locks, misses(['f', '4'], ['d', '5'], ['s', '6']))).toEqual([]);
  });

  it('der Text erwartet selbst eine Ziffer: kein Hinweis', () => {
    expect(lockExplaining(locks, misses(['4', 'x'], ['4', 'y'], ['4', 'z']))).toEqual([]);
    expect(lockExplaining(locks, misses(['5', '4'], ['5', '4'], ['5', '4']))).toEqual([]);
  });

  it('Großbuchstaben: Umschalt ändert auf der Ziffernseite nichts, J wird zur 4', () => {
    expect(lockExplaining(locks, misses(['J', '4'], ['j', '4'], ['U', '7']))).toEqual([numbers]);
    expect(lockExplaining(locks, misses(['J', '$'], ['J', '$'], ['J', '$']))).toEqual([]);
  });

  it('richtige Anschläge auf Plätzen, die die Ebene nicht überdeckt (linke Hand, Leerzeichen), unterbrechen die Folge nicht', () => {
    // „jede kühle“ im Flow-Modus mit eingerasteten Zahlen: rechts kommen Ziffern, links und Leerzeichen bleiben richtig
    const run = misses(['j', '4'], ['e', 'e'], ['d', 'd'], ['e', 'e'], [' ', ' '], ['k', '5'], ['ü', '€'], ['h', '/']);
    expect(lockExplaining(locks, run)).toEqual([numbers]);
    expect(lockExplaining(locks, run.slice(0, 6))).toEqual([]); // erst zwei Belege
    // ein richtiger Anschlag auf einem überdeckten Platz: die Ebene ist gelöst, die Folge davor zählt nicht mehr
    expect(lockExplaining(locks, [...run, ...misses(['j', 'j'])])).toEqual([]);
    expect(lockExplaining(locks, misses(['j', '4'], ['k', '5'], ['l', 'l'], ['u', '7']))).toEqual([]);
    // ein Tippfehler links bricht die Folge ebenfalls
    expect(lockExplaining(locks, misses(['j', '4'], ['k', '5'], ['d', 'f'], ['u', '7']))).toEqual([]);
    // linke Hand allein ist kein Beleg
    expect(lockExplaining(locks, misses(['a', 'a'], ['s', 's'], ['d', 'd']))).toEqual([]);
  });

  it('Pfeile und Medien schreiben keine Zeichen: ohne Verbindung nie zu erkennen', () => {
    expect(lockExplaining([arrows, media], misses(['j', 'k'], ['j', 'k'], ['j', 'k']))).toEqual([]);
  });

  it('eine Tastatur ohne einrastbare Ebenen bekommt nie einen Hinweis', () => {
    expect(lockExplaining(STANDARD.locks, misses(['j', '4'], ['j', '4'], ['j', '4']))).toEqual([]);
    expect(lockExplaining(undefined, misses(['u', '7'], ['u', '7'], ['u', '7']))).toEqual([]);
  });

  it('typeChar merkt sich die letzten Anschläge, richtige und falsche; die Zählung bleibt gleich', () => {
    let s = startTyping('jjj');
    for (const ch of ['4', '4', '4', '4']) s = typeChar(s, ch, 100).state;
    expect(s.recent).toEqual(misses(['j', '4'], ['j', '4'], ['j', '4'], ['j', '4']).map((a) => ({ ...a, at: 0 })));
    expect(s.scored).toHaveLength(1); // nur der erste Versuch zählt
    expect(lockExplaining(locks, s.recent)).toEqual([numbers]);
    s = typeChar(s, 'j', 200).state;
    expect(s.recent.at(-1)).toEqual({ expected: 'j', typed: 'j', at: 0 });
    expect(lockExplaining(locks, s.recent)).toEqual([]);
    // Flow-Modus: Fehler rücken die Marke vor, die richtig getippte linke Hand dazwischen stört nicht
    let f = startTyping('jade kühl', 'flow');
    for (const ch of '4ade 5€') f = typeChar(f, ch, 100).state;
    expect(lockExplaining(locks, f.recent)).toEqual([numbers]);
    expect(f.scored.filter((x) => !x.correct)).toHaveLength(3);
    // es bleiben höchstens RECENT_KEPT Anschläge
    let long = startTyping('a'.repeat(RECENT_KEPT + 5));
    for (let i = 0; i < RECENT_KEPT + 5; i++) long = typeChar(long, 'a', i).state;
    expect(long.recent).toHaveLength(RECENT_KEPT);
  });
});

describe('ohne Verbindung: verworfene Anschläge des Ziffernblocks (der Platz des h sendet auf der Zahlen-Ebene die / des Ziffernblocks)', () => {
  it('ein verworfener Anschlag, der genau zur Ebene passt, ist ein Beleg', () => {
    expect(numbers.shadow.get('h')).toBe('/');
    expect(lockExplaining(locks, [dropped('h', '/'), dropped('h', '/'), dropped('h', '/')])).toEqual([numbers]);
    expect(lockExplaining(locks, [dropped('H', '/'), dropped('h', '/')])).toEqual([]); // erst zwei
    expect(lockExplaining(locks, [...misses(['j', '4'], ['k', '5']), dropped('h', '/', 2)])).toEqual([numbers]);
  });

  it('die `/` der Symbole kommt nie aus dem Ziffernblock: ein verworfener Anschlag belegt nur die Zahlen, obwohl beide Ebenen dort eine `/` tragen', () => {
    expect(symbols.shadow.get('h')).toBe('/');
    expect([...numbers.numpad].sort()).toEqual(['H', 'h']);
    expect(symbols.numpad.size).toBe(0);
    expect(lockExplaining([symbols], [dropped('h', '/'), dropped('h', '/'), dropped('h', '/')])).toEqual([]);
  });

  it('ein verworfener Anschlag, der nicht passt, sagt nichts: er bricht keine Folge und belegt nichts', () => {
    expect(lockExplaining(locks, [...misses(['j', '4'], ['j', '4']), dropped('j', '*'), ...misses(['j', '4'])])).toEqual([numbers]);
    expect(lockExplaining(locks, [dropped('j', '*'), dropped('j', '/'), dropped('f', '/')])).toEqual([]);
    // die normale Tastatur kennt keine einrastbaren Ebenen
    expect(lockExplaining(STANDARD.locks, [dropped('h', '/'), dropped('h', '/'), dropped('h', '/')])).toEqual([]);
  });

  it('noteDiscarded merkt sich den Anschlag nur in recent: Marke, Fehler, Statistik und Uhr bleiben, wie sie sind', () => {
    for (const mode of ['strict', 'flow'] as const) {
      const s = typeChar(startTyping('ahj', mode), 'a', 100).state;
      const n = noteDiscarded(s, '/');
      expect(n.recent.at(-1)).toEqual({ expected: 'h', typed: '/', at: 1, discarded: true });
      expect({ ...n, recent: s.recent }).toEqual(s);
    }
    const done = typeChar(startTyping('a'), 'a', 1).state;
    expect(noteDiscarded(done, '/')).toBe(done);
  });

  it('strikter Modus: die Marke bleibt beim h stehen, dreimal / bringt den Hinweis', () => {
    let s = startTyping('hallo');
    for (let i = 0; i < 2; i++) s = noteDiscarded(s, '/');
    expect(lockExplaining(locks, s.recent)).toEqual([]);
    s = noteDiscarded(s, '/');
    expect(lockExplaining(locks, s.recent)).toEqual([numbers]);
    expect(s.position).toBe(0);
    expect(s.scored).toEqual([]);
  });

  it('Flow-Modus: nach einem verworfenen Anschlag tippt das Kind weiter, die Marke blieb stehen; gemeint ist dann das nächste Zeichen', () => {
    // „hjk lö“ mit eingerasteten Zahlen: h → / (verworfen), j → 4 (die Marke steht noch auf h), k → 5, Leerzeichen, l → 6
    let f = startTyping('hjk lö', 'flow');
    f = noteDiscarded(f, '/');
    for (const ch of '45 6') f = typeChar(f, ch, 100).state;
    expect(lockExplaining(locks, f.recent, f.text)).toEqual([numbers]);
    expect(f.scored.filter((x) => !x.correct)).toHaveLength(4); // gezählt wird wie immer: jeder Anschlag eine Stelle daneben
    // ohne den Versatz (so liest es der strikte Modus) passt nichts
    expect(lockExplaining(locks, f.recent)).toEqual([]);
    // zweimal verworfen: zwei Stellen weiter
    let g = startTyping('hhjk', 'flow');
    g = noteDiscarded(noteDiscarded(g, '/'), '/');
    for (const ch of '45') g = typeChar(g, ch, 100).state;
    expect(lockExplaining(locks, g.recent, g.text)).toEqual([numbers]);
  });

  it('Flow-Modus: der Versatz zählt alle verworfenen Anschläge der Runde, auch die, die aus recent schon herausgefallen sind', () => {
    // Das Kind tippt „ha “ blind mit eingerasteten Zahlen: h → / (verworfen), a und Leerzeichen richtig, aber eine Stelle versetzt
    const text = 'ha '.repeat(RECENT_KEPT) + 'jkl';
    let f = startTyping(text, 'flow');
    for (let i = 0; i < RECENT_KEPT; i++) {
      f = noteDiscarded(f, '/');
      f = typeChar(typeChar(f, 'a', 100).state, ' ', 100).state;
    }
    expect(f.recent.at(-1)?.skipped).toBe(RECENT_KEPT);
    expect(f.recent.filter((a) => a.discarded).length).toBeLessThan(RECENT_KEPT); // die ersten sind schon heraus
    for (const ch of '456') f = typeChar(f, ch, 100).state;
    // die letzten drei Anschläge allein (kein verworfener mehr dabei) tragen den Versatz: j → 4, k → 5, l → 6
    expect(f.recent.slice(-3).map((a) => [a.at, a.skipped])).toEqual([[2 * RECENT_KEPT, RECENT_KEPT], [2 * RECENT_KEPT + 1, RECENT_KEPT], [2 * RECENT_KEPT + 2, RECENT_KEPT]]);
    expect(lockExplaining(locks, f.recent.slice(-3), f.text)).toEqual([numbers]);
  });

  it('Flow-Modus: wer an der stehenden Marke das h noch einmal drückt, bekommt den Hinweis wie im strikten Modus', () => {
    let f = startTyping('hallo', 'flow');
    for (let i = 0; i < 2; i++) f = noteDiscarded(f, '/');
    expect(lockExplaining(locks, f.recent, f.text)).toEqual([]);
    f = noteDiscarded(f, '/');
    expect(lockExplaining(locks, f.recent, f.text)).toEqual([numbers]);
    expect(f.position).toBe(0);
  });
});

describe('ohne Verbindung: Gleichstand und der Hinweis der Runde (`nextLockHint`)', () => {
  // z, p und ü schreiben auf Zahlen und Symbolen dasselbe
  const tie = misses(['z', '*'], ['p', '%'], ['ü', '€']);
  const after = (shown: LockHintState, recent: readonly Attempt[]) => nextLockHint(shown, locks, recent);
  const ok = (ch: string): Attempt => ({ expected: ch, typed: ch, at: 0 });

  it('passen die Anschläge zu beiden, werden beide genannt, die mit der kleineren Nummer zuerst; sonst nur die eine', () => {
    expect(lockExplaining(locks, tie)).toEqual([numbers, symbols]);
    expect(lockExplaining([...locks].reverse(), tie)).toEqual([numbers, symbols]);
    expect(numbers.number).toBeLessThan(symbols.number);
    expect(lockExplaining(locks, misses(['j', '4'], ['z', '*'], ['p', '%']))).toEqual([numbers]);
    expect(lockExplaining(locks, misses(['j', "'"], ['z', '*'], ['p', '%']))).toEqual([symbols]);
  });

  it('ein verworfener Anschlag des Ziffernblocks passt nur zu den Zahlen und bricht die Folge der Symbole', () => {
    expect(lockExplaining(locks, [...tie, dropped('h', '/', 3)])).toEqual([numbers]);
  });

  it('lassen weitere Anschläge nur noch eine Ebene zu, wird der Hinweis enger und zählt nicht neu', () => {
    const shown = after(NO_LOCK_HINT, tie);
    expect(shown).toEqual({ count: 1, locks: [numbers, symbols] });
    expect(after(shown, [...tie, ...misses(['j', '4'])])).toEqual({ count: 1, locks: [numbers] });
    expect(after(shown, [...tie, ...misses(['j', "'"])])).toEqual({ count: 1, locks: [symbols] });
    // ein richtiges q lösen nur die Symbole
    expect(after(shown, [...tie, ok('q')])).toEqual({ count: 1, locks: [numbers] });
    // ein Tippfehler, der zu keiner passt, lässt den Hinweis stehen; dann kommt derselbe Wert zurück
    expect(after(shown, [...tie, ...misses(['a', '1'])])).toBe(shown);
  });

  it('er geht, sobald ein Anschlag alle genannten Ebenen löst, und erscheint je Runde höchstens so oft wie erlaubt', () => {
    let hint = NO_LOCK_HINT;
    for (let n = 1; n <= LOCK_HINT_LIMIT + 1; n++) {
      hint = after(hint, tie);
      expect(hint.locks, `Mal ${n}`).toEqual(n <= LOCK_HINT_LIMIT ? [numbers, symbols] : []);
      hint = after(hint, [...tie, ok('j')]);
      expect(hint.locks).toEqual([]);
    }
    expect(hint.count).toBe(LOCK_HINT_LIMIT);
    // eine neue Runde beginnt von vorn
    expect(after(hint, [])).toBe(NO_LOCK_HINT);
    expect(after(NO_LOCK_HINT, [])).toBe(NO_LOCK_HINT);
  });
});

describe('ohne Verbindung: wann ist die Ebene gelöst?', () => {
  it('ein Zeichen, das die Ebene gar nicht zulässt (rechte Hand), hebt sie auf; linke Hand, Ziffern und verworfene Anschläge nicht', () => {
    expect(releasesLock(numbers, { expected: 'j', typed: 'j', at: 0 })).toBe(true);
    expect(releasesLock(numbers, { expected: 'x', typed: 'K', at: 0 })).toBe(true); // auch an einer anderen Stelle (Flow-Modus, Versatz)
    expect(releasesLock(numbers, { expected: 'f', typed: 'f', at: 0 })).toBe(false);
    expect(releasesLock(numbers, { expected: 'j', typed: '4', at: 0 })).toBe(false);
    expect(releasesLock(numbers, dropped('h', '/'))).toBe(false);
    expect(releasesLock(numbers, undefined)).toBe(false);
  });
});

describe('mit Verbindung: welche Ebene steht im Weg?', () => {
  const [A, N, S, M] = [LAYERS.arrows.number, LAYERS.numbers.number, LAYERS.symbols.number, LAYERS.media.number];
  const locked = (...layers: number[]) => layerState([], layers);
  it('eine eingerastete Ebene und ein Zeichen der Grundebene unter ihr, sofort', () => {
    expect(lockInTheWay(locks, locked(N), 'j')).toBe(numbers);
    expect(lockInTheWay(locks, locked(N), 'J')).toBe(numbers);
    expect(lockInTheWay(locks, locked(A), 'j')).toBe(arrows);
    expect(lockInTheWay(locks, locked(S), 'j')).toBe(symbols);
    expect(lockInTheWay(locks, locked(M), 'k')).toBe(media);
    // zwei eingerastete Ebenen: genannt wird die, die das Kind sieht, die mit der höchsten Nummer der Firmware (nicht die erste in der Reihenfolge des Layouts)
    const [first, second] = [...locks].sort((a, b) => b.number - a.number);
    expect(lockInTheWay(locks, layerState([], [first!.number, second!.number]), 'j')).toBe(first);
    expect(lockInTheWay([...locks].reverse(), layerState([], [first!.number, second!.number]), 'j')).toBe(first);
  });

  it('eine nur gehaltene Ebene löst nie etwas aus, auch wenn sie neben einer eingerasteten gehalten wird', () => {
    expect(lockInTheWay(locks, layerState([N]), 'j')).toBeUndefined();
    // eine gehaltene Ebene, deren Taste zweimal getippt wurde, bleibt nach dem Loslassen eingerastet (das tut die Firmware): `layers` und `lockedLayers` tragen sie
    expect(lockInTheWay(locks, layerState([N], [N]), 'j')).toBe(numbers); // Taste noch gehalten
    expect(lockInTheWay(locks, layerState([], [N]), 'j')).toBe(numbers); // losgelassen
    expect(lockInTheWay(locks, layerState([], []), 'j')).toBeUndefined(); // ein Tipp löst sie
    expect(lockInTheWay(locks, layerState([N], [A]), 'j')).toBe(arrows); // Zahlen gehalten, Pfeile eingerastet: genannt wird die eingerastete
  });

  it('linke Hand, Ziffern, Zeichen anderer Ebenen und eine nicht eingerastete Ebene: kein Hinweis', () => {
    expect(lockInTheWay(locks, locked(N), 'f')).toBeUndefined();
    expect(lockInTheWay(locks, locked(N), '4')).toBeUndefined();
    expect(lockInTheWay(locks, locked(N), '(')).toBeUndefined();
    expect(lockInTheWay(locks, locked(), 'j')).toBeUndefined();
    expect(lockInTheWay(locks, locked(N), undefined)).toBeUndefined();
    expect(lockInTheWay(STANDARD.locks, locked(N), 'j')).toBeUndefined();
    expect(lockInTheWay(locks, locked(S), 'ß')).toBeUndefined(); // die Symbole decken das ß nicht
  });
});
