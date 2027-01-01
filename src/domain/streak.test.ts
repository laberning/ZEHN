import { describe, expect, it } from 'vitest';
import { lampsOn, streakAfter } from './streak.ts';
import { startTyping, typeChar, type ErrorMode, type TypingState } from './typing.ts';

/** Tippt `keys` in einen Text aus lauter j und führt die Serie mit */
function type(keys: string, mode: ErrorMode = 'strict', from = 0) {
  let typing: TypingState = startTyping('j'.repeat(100), mode);
  let streak = from;
  for (const key of keys) {
    const next = typeChar(typing, key, 0).state;
    streak = streakAfter(streak, typing, next);
    typing = next;
  }
  return streak;
}

describe('Krümels Lampen', () => {
  it('10, 25 und 50 richtige Anschläge in Folge schalten je eine Lampe ein', () => {
    expect([0, 9, 10, 24, 25, 49, 50, 500].map(lampsOn)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(type('j'.repeat(10))).toBe(10);
  });

  it.each([
    [0, 0],
    [9, 0],
    [10, 0],
    [24, 0],
    [25, 10],
    [49, 10],
    [50, 25],
    [80, 25],
  ])('ein Fehler bei Serie %i kostet genau eine Lampe (weiter ab %i)', (before, after) => {
    expect(type('x', 'strict', before)).toBe(after);
    expect(lampsOn(after)).toBe(Math.max(0, lampsOn(before) - 1));
  });

  it('mehrere Fehlversuche an derselben Stelle kosten nur eine Lampe, und die Korrektur zählt nicht mit', () => {
    expect(type('xxxj', 'strict', 50)).toBe(25);
    expect(type('xxxjj', 'strict', 50)).toBe(26);
  });

  it('ohne Pflicht-Korrektur zählt jede Stelle einmal', () => {
    expect(type('x', 'flow', 50)).toBe(25);
    expect(type('xx', 'flow', 50)).toBe(10);
    expect(type('xj', 'flow', 50)).toBe(26);
  });
});
