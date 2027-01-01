// Ansicht der Akte: Hinweistext und Elternbericht.

import { describe, expect, it } from 'vitest';
import { COURSE } from '../../content/course.ts';
import { findLesson, keysUpTo } from '../../domain/course.ts';
import { DAY, PUNCT_COURSE, SHIFT_COURSE, T0, keyStat, mastered, masteredModule, profile, strokes } from '../../test/factories.ts';
import { KEYNIK_KEYBOARD, LAYER_NUMBERS, LAYER_SYMBOLS } from '../../test/keyboard.ts';
import { SHIFT_LEFT, STANDARD } from '../../domain/keyboard.ts';
import { HEAT_TEXTS } from '../../content/texts/akte.ts';
import { applyKeystrokes, type ScoredKeystroke } from '../../domain/keyStats.ts';
import { parentTexts } from '../../content/texts/akte.ts';
import { RULES } from '../rules.ts';
import { akteOf } from '../../test/views.ts';
import { akteView } from './akte.ts';
import { buildKeynik } from '../../domain/keynikBoard.ts';
import { CHAINED } from '../../test/keynikVariants.ts';

describe('akteView: Hinweistext', () => {
  const stat = (samples: number, accuracy: number) => keyStat({ samples, accuracy });
  const begun = { lessons: mastered('m1-l1'), seen: ['briefing:m1-l2'] };

  it('nichts gemessen → kein Text; alles sicher → Lob; wacklig → Liste', () => {
    expect(akteOf(profile(begun), RULES, T0).shakyText).toBeNull();
    expect(akteOf(profile({ ...begun, stats: { f: stat(30, 1) } }), RULES, T0).shakyText).toBe('Alle gemessenen Tasten sitzen. Stark!');
    expect(akteOf(profile({ ...begun, stats: { f: stat(30, 0.84) } }), RULES, T0).shakyText).toBe('Übe besonders: F (linker Zeigefinger, 84 %)');
  });
});

describe('akteView: Teil für Eltern', () => {
  it('leeres Profil: nichts geschafft, aktuelle Tasten, keine Übungen', () => {
    expect(akteOf(profile(), RULES, T0).parent).toEqual({
      moduleTitle: COURSE.modules[0]!.title,
      lessonsDone: 0,
      lessonsTotal: COURSE.modules[0]!.lessons.length,
      currentKeys: ['f', 'j'],
      safeKeys: [],
      days: 0,
      exercisesLastWeek: 0,
      accuracy: null,
    });
  });

  it('gefülltes Profil: sichere Tasten ohne Leertaste, Übungen nur der letzten 7 Tage, Genauigkeit gemittelt', () => {
    const entry = (t: number, accuracy: number, kind: 'exercise' | 'warmup' = 'exercise') => ({ t, lessonId: 'm1-l1', kind, apm: 50, accuracy, chars: 40 });
    const history = [entry(T0 - 8 * DAY, 0.5), entry(T0 - 6 * DAY, 0.9), entry(T0 - DAY, 0.94), entry(T0, 0.1, 'warmup')];
    const p = profile({ lessons: mastered('m1-l1', 'm1-l2'), history, days: { count: 12, lastDay: '2026-10-26' } });
    const { parent } = akteOf(p, RULES, T0);
    expect(parent).toMatchObject({ lessonsDone: 2, currentKeys: ['s', 'l'], days: 12, exercisesLastWeek: 3 });
    expect(parent.safeKeys).toEqual(expect.arrayContaining(['f', 'j', 'd', 'k']));
    expect(parent.safeKeys).not.toContain(' ');
    expect(parent.accuracy).toBeCloseTo((0.5 + 0.9 + 0.94) / 3);
  });

  it('alle Aufträge geschafft: keine aktuellen Tasten', () => {
    const lessons = Object.assign({}, ...COURSE.modules.map((m) => masteredModule(COURSE, m.id)));
    // die Zählung gilt für das Modul, in dem das Kind steht (das letzte)
    const total = COURSE.modules.at(-1)!.lessons.length;
    expect(akteOf(profile({ lessons }), RULES, T0).parent).toMatchObject({ currentKeys: null, lessonsDone: total });
  });

  it('Einsatz von Akt 1 steht an: wie im HQ ist kein Auftrag von Akt 2 dran, seine Tasten zählen noch nicht', () => {
    const lessons = masteredModule(COURSE, 'm1');
    const view = akteOf(profile({ lessons }), RULES, T0);
    expect(view.parent).toMatchObject({ moduleTitle: COURSE.modules[0]!.title, currentKeys: null, lessonsDone: COURSE.modules[0]!.lessons.length });
    expect(view.keys).toEqual(keysUpTo(COURSE, 'm1-l6'));
    // nach dem Einsatz (auch über die Hintertür) ist Auftrag 1 von Akt 2 dran
    const after = akteOf(profile({ lessons, exams: { m1: { attempts: 3, outcome: 'backdoor' } } }), RULES, T0);
    expect(after.parent.currentKeys).toEqual(findLesson(COURSE, 'm2-l1').lesson.newKeys.filter((k) => k !== ' '));
  });
});


describe('akteView: Großschreibung', () => {
  const rules = { ...RULES, course: SHIFT_COURSE };
  const begun = { lessons: mastered('s1a', 's1b', 's1c', 's1d', 's2a'), exams: { s1: { attempts: 1, outcome: 'passed' as const } }, seen: ['briefing:s2b'] };

  it('Wärmekarte und „Übe besonders“ färben nur Buchstabentasten; Großbuchstaben zählen für die Umschalttaste', () => {
    const stats = { 'shift-right': keyStat({ samples: 30, accuracy: 0.5 }), a: keyStat({ samples: 30, accuracy: 0.84 }), Ä: keyStat({ samples: 30, accuracy: 0.5 }) };
    const v = akteOf(profile({ ...begun, stats }), rules, T0);
    expect(Object.keys(v.heat)).toContain('a');
    expect(Object.keys(v.heat).filter((k) => /^[A-ZÄÖÜ]$|shift/.test(k))).toEqual([]);
    expect(v.shakyKeys.map((k) => k.key)).toEqual(['a']);
  });

  it('Elternbericht nennt Lerneinheiten: die Umschalttaste statt der Großbuchstaben', () => {
    const v = akteOf(profile(begun), rules, T0);
    expect(v.parent.currentKeys).toEqual(['shift-left']);
    expect(v.parent.safeKeys).toContain('shift-right');
    expect(v.parent.safeKeys.filter((k) => /^[A-Z]$/.test(k))).toEqual([]);
  });
});

describe('akteView: Zeichen mit Umschalttaste', () => {
  const rules = { ...RULES, course: PUNCT_COURSE };
  const begun = { lessons: mastered('p1a', 'p1b', 'p2a', 'p2b', 'p2c', 'p3k', 'p3g', 'p3a'), exams: { p1: { attempts: 1, outcome: 'passed' as const }, p2: { attempts: 1, outcome: 'passed' as const } }, seen: ['briefing:p3b'] };

  it('Wärmekarte und „Übe besonders“ finden ? und ! (Zeichen der Taste, Namen im Text)', () => {
    const stats = { '?': keyStat({ samples: 30, accuracy: 0.8 }), '!': keyStat({ samples: 30, accuracy: 1 }) };
    const v = akteOf(profile({ ...begun, stats }), rules, T0);
    expect(Object.keys(v.heat)).toEqual(expect.arrayContaining(['?', '!', ',']));
    expect(v.heat['?']).not.toBeNull();
    expect(v.shakyKeys.map((k) => k.key)).toEqual(['?']);
    expect(v.shakyText).toBe('Übe besonders: Fragezeichen (rechter kleiner Finger + linke Shift-Taste, 80 %)');
    expect(parentTexts(STANDARD, { ...v.parent, apm: null, shaky: v.shakyKeys }).attention).toContain('Fragezeichen (rechter kleiner Finger + linke Shift-Taste) wird noch oft vertippt');
  });
});

describe('akteView: Bewegung je Taste', () => {
  const begun = { lessons: mastered('m1-l1', 'm1-l2', 'm1-l3'), seen: ['briefing:m1-l4'] };
  const slip = (expected: string, typed: string): ScoredKeystroke => ({ expected, correct: false, ms: null, typed });
  const ok = (expected: string, n: number): ScoredKeystroke[] => Array.from({ length: n }, () => ({ expected, correct: true, ms: 400, typed: expected }));
  /** Taste mit 30 Anschlägen, `wrong` davon Griffe zu `typed` (zu hoch oder zu tief), Rest richtig */
  const shaky = (key: string, typed: string, wrong: number): ScoredKeystroke[] => [...ok(key, 30 - wrong), ...Array.from({ length: wrong }, () => slip(key, typed))];
  const view = (strokes: ScoredKeystroke[]) => akteOf(profile({ ...begun, stats: applyKeystrokes(STANDARD, {}, strokes) }), RULES, T0);

  it('ein Satz je Wackeltaste mit klarem Muster, in der Reihenfolge der Wackeltasten', () => {
    const v = view([...shaky('k', 'i', 6), ...shaky('d', 'e', 4)]);
    expect(v.shakyKeys.map((k) => k.key)).toEqual(['k', 'd']);
    expect(v.movementTexts).toEqual([
      'Beim K greifst du meist eine Reihe zu hoch: rechter Mittelfinger, bleib auf der Grundreihe.',
      'Beim D greifst du meist eine Reihe zu hoch: linker Mittelfinger, bleib auf der Grundreihe.',
    ]);
  });

  it('kein klares Muster, zu wenige erkannte Fehler oder keine Wackeltaste: kein Satz', () => {
    expect(view(shaky('k', 'i', 3)).movementTexts).toEqual([]); // nur 3 erkannt
    expect(view([...shaky('k', 'i', 3), ...Array.from({ length: 3 }, () => slip('k', 'd'))]).movementTexts).toEqual([]); // 3 : 3
    expect(view(shaky('k', 'e', 6)).movementTexts).toEqual([]); // Fehler ohne erkannte Art
    expect(view(ok('k', 30)).movementTexts).toEqual([]);
  });

  it('höchstens drei Sätze', () => {
    const v = view([...shaky('k', 'i', 7), ...shaky('d', 'e', 6), ...shaky('s', 'w', 5), ...shaky('l', 'o', 4)]);
    expect(v.shakyKeys).toHaveLength(3);
    expect(v.movementTexts).toHaveLength(3);
  });

  it('falsche Umschalt-Hand wird an der Umschalttaste gezeigt, nicht am Buchstaben', () => {
    const strokes: ScoredKeystroke[] = Array.from({ length: 5 }, () => ({ expected: 'K', correct: true, ms: 400, typed: 'K', shift: 'right' as const }));
    const stats = applyKeystrokes(STANDARD, {}, strokes);
    expect(stats[SHIFT_LEFT]?.howSamples).toBe(5);
    const v = akteOf(profile({ ...begun, stats }), RULES, T0);
    expect(v.movementTexts).toEqual(['Beim Großschreiben hält meist die falsche Hand: linker kleiner Finger hält, die rechte Hand tippt.']);
  });
});

describe('akteView: Tastatur mit Ebenen (Corne)', () => {
  const allDone = Object.assign({}, ...COURSE.modules.map((m) => masteredModule(COURSE, m.id)));
  const upTo = (id: string) => ({ lessons: mastered(...COURSE.modules.flatMap((m) => m.lessons.map((l) => l.id)).slice(0, COURSE.modules.flatMap((m) => m.lessons).findIndex((l) => l.id === id))), seen: [`briefing:${id}`] });

  it('jedes gelernte Zeichen steht in der Wärmekarte, auch das auf einer Ebene und das Zeichen mit Umschalt', () => {
    const stats = applyKeystrokes(KEYNIK_KEYBOARD, {}, [...strokes('4', 12), ...strokes('{', 12), ...strokes('!', 12), ...strokes('f', 12)]);
    const v = akteOf(profile({ keyboard: 'corne', lessons: allDone, stats }), RULES, T0);
    for (const c of ['f', '4', '{', '!', '"', '@', '\\']) expect(v.heat, c).toHaveProperty([c]);
    expect(v.heat['4']).not.toBeNull();
    expect(v.heat['{']).not.toBeNull();
  });

  it('nur Ebenen mit gelernten Zeichen, in der Reihenfolge des Lernens; die normale Tastatur hat keine', () => {
    const none = akteOf(profile({ keyboard: 'corne', ...upTo('m4-l1') }), RULES, T0);
    expect(none.layers).toEqual([]); // , . - gehören zu den Buchstaben
    expect(none.levelsText).toBeNull(); // noch nichts zu schalten
    expect(akteOf(profile({ keyboard: 'corne', ...upTo('m5-l3') }), RULES, T0).layers).toEqual([LAYER_SYMBOLS]); // " und '
    expect(akteOf(profile({ keyboard: 'corne', ...upTo('m6-l2') }), RULES, T0).layers).toEqual([LAYER_SYMBOLS, LAYER_NUMBERS]);
    expect(akteOf(profile({ keyboard: 'corne', lessons: allDone }), RULES, T0).layers).toEqual([LAYER_SYMBOLS, LAYER_NUMBERS]);
    const standard = akteOf(profile({ lessons: allDone }), RULES, T0);
    expect(standard.layers).toEqual([]);
    expect(standard.levelsText).toBe(HEAT_TEXTS.levels);
    // ohne Alt-Gr-Zeichen kein Alt Gr im Satz
    const corne = akteOf(profile({ keyboard: 'corne', ...upTo('m5-l3') }), RULES, T0);
    expect(corne.levelsText).toBe(`${HEAT_TEXTS.levelsShift} ${HEAT_TEXTS.layers}`);
    expect(corne.levelsText).not.toContain('Alt Gr');
    expect(corne.levelsText).toContain('Hältst du Umschalt, zeigt');
  });

  it('Sätze zu Wackeltasten und Bewegung nennen die Griffe der Corne', () => {
    const stats = applyKeystrokes(KEYNIK_KEYBOARD, {}, [...strokes('4', 10), ...strokes('4', 6, { correct: false })]);
    const v = akteOf(profile({ keyboard: 'corne', lessons: allDone, stats }), RULES, T0);
    expect(v.shakyText).toContain('4 (rechter Zeigefinger');
  });
});

describe('akteView: die Tastatur wird hineingereicht (ADR-0009)', () => {
  it('die Ebenen kommen aus der gereichten Belegung, nicht aus der Standardbelegung', () => {
    const second = buildKeynik(CHAINED).layout;
    const lessons = Object.assign({}, ...COURSE.modules.map((m) => masteredModule(COURSE, m.id)));
    const p = profile({ keyboard: 'corne', lessons });
    const layers = akteView(p, RULES, T0, second).layers;
    expect(layers.length).toBeGreaterThan(0);
    for (const l of layers) expect(second.keys.some((k) => k.layers?.[l.code] !== undefined)).toBe(true);
    expect(layers).not.toEqual(akteOf(p, RULES, T0).layers);
  });
});
