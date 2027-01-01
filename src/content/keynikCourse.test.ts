// Der Kurs bleibt auf der Corne spielbar, welche Belegung des Projekts Keynik auch gilt (ADR-0009): Jedes Zeichen, das ein Agent mit dieser Tastatur
// tippen muss, hat einen Griff, der unter Windows und Linux ankommt (kein Alt-Code mit NumLock, keine Tottaste). Das sind die Tasten des Kurses, die Wörter der
// Übungstexte, die Sätze aus der Geschichte und die getippten Antworten in den Szenen.

import { describe, expect, it } from 'vitest';
import { ALL_COURSE, ALL_LESSONS, ALL_SCENES } from '../test/content.ts';
import { keysUpTo } from '../domain/course.ts';
import { storySentences } from '../domain/storyText.ts';
import { BUILT_LAYOUTS } from '../domain/keynikBoard.ts';
import type { Line } from '../domain/dialog.ts';

const KEYS = keysUpTo(ALL_COURSE, ALL_LESSONS.at(-1)!);

/** Alle getippten Antworten der Szenen, auch in den Antworten verschachtelt */
function typedAnswers(lines: readonly Line[]): string[] {
  return lines.flatMap((l) => (l.choices ?? []).flatMap((c) => [...(c.typed ? [c.typed] : []), ...typedAnswers(c.reply ?? [])]));
}

const TEXTS: Record<string, string[]> = {
  'Tasten des Kurses': KEYS,
  'Wörter der Akte': ALL_COURSE.modules.flatMap((m) => m.words),
  'Sätze aus der Geschichte': storySentences({ scenes: ALL_SCENES }, KEYS),
  'getippte Antworten': ALL_SCENES.flatMap((s) => typedAnswers(s.lines)),
};

describe.each(BUILT_LAYOUTS.map((b) => [b.data.id, b] as const))('Belegung %s: der Kurs bleibt spielbar', (_id, built) => {
  it.each(Object.entries(TEXTS))('%s: jedes Zeichen hat einen Griff', (_name, texts) => {
    const missing = new Set<string>();
    for (const t of texts) for (const c of t) if (c !== ' ' && !built.layout.isTypeable(c)) missing.add(c);
    expect([...missing]).toEqual([]);
  });

  it('keines der Zeichen, die nur als Alt-Code unter Windows ankommen, steht in einem Text, den ein Agent tippen muss', () => {
    const altOnly = Object.keys(built.data.typing).filter((c) => built.data.typing[c]!.every((g) => g.needs.length > 0));
    const used = new Set(Object.values(TEXTS).flatMap((t) => t.flatMap((x) => [...x])));
    expect(altOnly.filter((c) => used.has(c))).toEqual([]);
  });
});
