// Fehlalarme des Hinweises auf eine eingerastete Ebene: Mit den echten Übungstexten des Kurses auf der Corne durchrechnen, wie oft ein
// gewöhnlicher Tippfehler (eine Nachbartaste) zur eingerasteten Ebene „passt“. Der Hinweis darf Kindern, die nur danebengreifen, nie erscheinen.

import { describe, expect, it } from 'vitest';
import { allWords, keysUpTo } from '../domain/course.ts';
import { LOCK_RUN, NO_LOCK_HINT, lockExplaining, nextLockHint, type Attempt } from '../domain/layerLock.ts';
import { createRng } from '../domain/rng.ts';
import { generateText } from '../domain/textGenerator.ts';
import { RECENT_KEPT, noteDiscarded, startTyping, typeChar, type TypingState } from '../domain/typing.ts';
import { ALL_COURSE, ALL_LESSONS } from '../test/content.ts';
import { KEYNIK_KEYBOARD, LAYERS } from '../test/keyboard.ts';

const locks = KEYNIK_KEYBOARD.locks!;
const numbers = locks.find((l) => l.id === LAYERS.numbers.id)!;
const symbols = locks.find((l) => l.id === LAYERS.symbols.id)!;

/** Die Tasten mit Zeichen und ihr Platz im Bild, ohne und mit Umschalt (ein Nachbarfehler bei einem Großbuchstaben trifft dessen Umschalt-Zeichen) */
const keys = KEYNIK_KEYBOARD.keys.filter((k) => k.at && k.base.length === 1);
const placed = keys.map((k) => ({ ch: k.base, x: k.at!.x, y: k.at!.y }));
const placedShift = keys.filter((k) => k.shift).map((k) => ({ ch: k.shift!, x: k.at!.x, y: k.at!.y }));
const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Nachbartasten: bis zu eineinhalb Spaltenabstände entfernt (rechts, links, darüber, darunter und die Diagonalen) */
const NEIGHBOUR = 1.5;

const WORDS = allWords(ALL_COURSE);
/** Alle Übungstexte der Lerneinheiten des Kurses: mehrere Zufallszahlen je Auftrag */
const TEXTS: readonly string[] = ALL_LESSONS.flatMap((id) => {
  const allowed = keysUpTo(ALL_COURSE, id);
  return Array.from({ length: 40 }, (_, i) => generateText({ allowed, words: WORDS, length: 60, rng: createRng(i + 1) }));
});

describe('Fehlalarme des Hinweises auf eine eingerastete Ebene', () => {
  it('keine Nachbartaste eines erwarteten Zeichens schreibt, was dessen Platz auf der eingerasteten Ebene schreibt', () => {
    let positions = 0;
    let pairs = 0;
    let hits = 0;
    // ein Nachbarfehler `typed` für `expected`: dreimal in Folge löst den Hinweis aus, wenn jedes Mal genau das Zeichen der Ebene kommt
    // (richtige Anschläge der anderen Hand dazwischen ändern daran nichts: sie werden übersprungen); je Paar einmal gerechnet
    const known = new Map<string, boolean>();
    const alarm = (expected: string, typed: string): boolean => {
      const pair = expected + typed;
      if (!known.has(pair)) {
        const run: Attempt[] = Array.from({ length: LOCK_RUN }, (_, at) => ({ expected, typed, at }));
        known.set(pair, locks.some((l) => lockExplaining([l], run).length > 0));
      }
      return known.get(pair)!;
    };
    for (const text of TEXTS) {
      for (const expected of text) {
        positions++;
        const shifted = placedShift.some((p) => p.ch === expected) && !placed.some((p) => p.ch === expected);
        const row = shifted ? placedShift : placed;
        const own = row.find((p) => p.ch === expected);
        if (!own) continue;
        for (const other of row) {
          if (other.ch === expected || distance(own, other) > NEIGHBOUR) continue;
          pairs++;
          if (alarm(expected, other.ch)) hits++;
        }
      }
    }
    expect(positions).toBeGreaterThan(10_000);
    expect(pairs).toBeGreaterThan(50_000);
    expect(hits).toBe(0);
  });

  it('auch ein Fehler an irgendeiner Taste der Corne passt nur selten: gezählt, welche Paare (erwartet, getippt) den Hinweis auslösen würden', () => {
    const all = [...placed, ...placedShift];
    const chars = [...new Set(all.map((p) => p.ch))];
    const pairsOf = (lock: typeof numbers): string[] => chars.flatMap((e) => chars.filter((t) => t !== e && lock.shadow.get(e) === t).map((t) => `${e}→${t}`)).sort();
    // nur Tasten, die sich weit entfernt befinden: kein Nachbarfehler eines Kindes
    for (const pair of [...pairsOf(numbers), ...pairsOf(symbols)]) {
      const [e, t] = pair.split('→') as [string, string];
      expect(distance(all.find((p) => p.ch === e)!, all.find((p) => p.ch === t)!), pair).toBeGreaterThan(NEIGHBOUR);
    }
    expect(pairsOf(numbers)).toEqual(['G→,', 'N→.', 'T→:', 'g→,', 'n→.', 't→:']);
    expect(pairsOf(symbols)).toEqual([]);
  });

  /** Auf der Zahlen-Ebene sendet nur der Platz des h eine Taste des Ziffernblocks (die /); ZEHN verwirft sie, sie zählt nur für den Hinweis */
  const fromNumpad = (expected: string): boolean => numbers.shadow.get(expected) === '/';
  /** Ein Anschlag, wie ihn das Spiel sieht: ein Zeichen oder ein verworfener des Ziffernblocks */
  const press = (s: TypingState, typed: string, numpad: boolean, now: number): TypingState => (numpad ? noteDiscarded(s, typed) : typeChar(s, typed, now).state);
  const flowText = (s: TypingState): string | undefined => (s.mode === 'flow' ? s.text : undefined);

  for (const mode of ['flow', 'strict'] as const) {
    it(`mit eingerasteten Zahlen (${mode}) kommt der Hinweis in jedem Übungstext bald, auch wenn ein h die / des Ziffernblocks sendet`, () => {
      const delays: number[] = [];
      for (const text of TEXTS) {
        let s = startTyping(text, mode);
        let first: number | undefined;
        // das Kind tippt den Text Zeichen für Zeichen (im strikten Modus jedes so oft, bis die Marke weitergeht, höchstens viermal)
        let strokes = 0;
        for (const ch of text) {
          const typed = numbers.shadow.get(ch) ?? ch; // was der Platz bei eingerasteten Zahlen schreibt
          if (typed !== ch && first === undefined) {
            first = strokes;
          }
          const at = s.position;
          for (let tries = 0; tries < (mode === 'strict' ? 4 : 1) && (tries === 0 || s.position === at); tries++) {
            s = press(s, typed, fromNumpad(ch), strokes * 200);
            strokes++;
            if (lockExplaining(locks, s.recent, flowText(s)).length > 0) break;
          }
          if (lockExplaining(locks, s.recent, flowText(s)).length > 0) {
            delays.push(strokes - first!);
            break;
          }
          if (mode === 'strict' && s.position === at) break; // die Marke steht: im strikten Modus kommt das Kind nicht weiter
        }
        expect(first === undefined || delays.length > 0, text).toBe(true);
      }
      delays.sort((a, b) => a - b);
      // Anschläge ab dem ersten falschen bis zum Hinweis: im Median wenige (im strikten Modus drei, die Marke bleibt stehen)
      expect(delays[delays.length >> 1]).toBeLessThanOrEqual(mode === 'strict' ? LOCK_RUN : 10);
    });
  }

  for (const [name, lock] of [['Zahlen', numbers], ['Symbole', symbols]] as const) {
    for (const mode of ['flow', 'strict'] as const) {
      it(`mit eingerasteten ${name} (${mode}) nennt der Hinweis nie nur eine falsche Ebene, auch während er enger wird`, () => {
        const wrong: string[] = [];
        let shownIn = 0;
        for (const text of TEXTS) {
          let s = startTyping(text, mode);
          let hint = NO_LOCK_HINT;
          // das Kind tippt den ganzen Text weiter, obwohl der Hinweis dasteht
          for (const ch of text) {
            const at = s.position;
            for (let tries = 0; tries < (mode === 'strict' ? 4 : 1) && (tries === 0 || s.position === at); tries++) {
              const typed = lock.shadow.get(ch);
              if (typed === null) break; // der Platz schreibt dort nichts (die Leertaste bei den Symbolen): Beim Spiel kommt nichts an
              s = press(s, typed ?? ch, lock.numpad.has(ch), tries);
              hint = nextLockHint(hint, locks, s.recent, flowText(s));
              if (hint.locks.length > 0 && !hint.locks.includes(lock)) wrong.push(`${text}: ${hint.locks.map((l) => l.title).join(', ')}`);
            }
            if (mode === 'strict' && s.position === at) break;
          }
          if (hint.count > 0) shownIn++;
        }
        expect(wrong).toEqual([]);
        // der Hinweis kommt in den meisten Texten (bei den Symbolen im Flow-Modus seltener: Ihre Leertaste schreibt nichts, die Marke bleibt zurück)
        expect(shownIn).toBeGreaterThan(900);
      });
    }
  }

  /** Die Taste daneben in derselben Reihe (`dx` −1 links, +1 rechts), mit oder ohne Umschalt wie das Zeichen; fehlt sie, dasselbe Zeichen */
  const slipped = (ch: string, dx: number): string => {
    const row = placed.some((p) => p.ch === ch) ? placed : placedShift;
    const own = row.find((p) => p.ch === ch);
    if (!own) return ch;
    const next = row.filter((p) => Math.abs(p.y - own.y) < 0.5 && Math.sign(p.x - own.x) === dx && Math.abs(p.x - own.x) <= NEIGHBOUR).sort((a, b) => Math.abs(a.x - own.x) - Math.abs(b.x - own.x))[0];
    return next?.ch ?? ch;
  };
  /** Läuft einen Text mit diesem Anschlag je Stelle durch (Flow-Modus) und zählt, wie oft der Hinweis käme */
  const alarms = (text: string, strokeAt: (i: number, ch: string) => string): number => {
    let s = startTyping(text, 'flow');
    let hits = 0;
    for (const [i, ch] of [...text].entries()) {
      s = typeChar(s, strokeAt(i, ch), i * 200).state;
      if (lockExplaining(locks, s.recent, s.text).length > 0) hits++;
    }
    return hits;
  };

  it('Flow-Modus ohne eingerastete Ebene: gewöhnliche Fehler (Nachbartasten, verteilt, linke Hand dazwischen richtig) lösen den Hinweis nie aus', () => {
    let errors = 0;
    let hits = 0;
    for (const [n, text] of TEXTS.entries()) {
      const rng = createRng(1000 + n);
      // jede fünfte Stelle im Mittel ein Nachbarfehler: in 20 Anschlägen also meist drei bis vier, dazwischen richtige
      hits += alarms(text, (_, ch) => {
        if (rng() >= 0.2) return ch;
        const row = placed.some((p) => p.ch === ch) ? placed : placedShift;
        const own = row.find((p) => p.ch === ch);
        const near = own ? row.filter((p) => p.ch !== ch && distance(own, p) <= NEIGHBOUR) : [];
        if (near.length === 0) return ch;
        errors++;
        return near[Math.floor(rng() * near.length)]!.ch;
      });
    }
    expect(errors).toBeGreaterThan(10_000);
    expect(hits).toBe(0);
  });

  it('Flow-Modus ohne eingerastete Ebene: verrutschte Hand (alles eine Spalte daneben) und ausgelassene Zeichen lösen nichts aus', () => {
    let hits = 0;
    for (const text of TEXTS) {
      for (const dx of [-1, 1]) {
        hits += alarms(text, (_, ch) => slipped(ch, dx));
      }
      // Zeichen ausgelassen: jeder Anschlag ist das Zeichen danach (ein, zwei oder drei Stellen voraus)
      for (const skip of [1, 2, 3]) {
        hits += alarms(text, (i, ch) => text[i + skip] ?? ch);
      }
    }
    expect(hits).toBe(0);
  });

  it('recent bleibt klein: höchstens RECENT_KEPT Anschläge, auch verworfene', () => {
    let s = startTyping('h'.repeat(100), 'flow');
    for (let i = 0; i < 60; i++) s = i % 2 ? noteDiscarded(s, '/') : typeChar(s, 'h', i).state;
    expect(s.recent).toHaveLength(RECENT_KEPT);
  });
});
