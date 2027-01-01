// Krümels Lampen: Wer mehrmals hintereinander richtig tippt, schaltet an der Bildschirmtastatur bis zu drei Lampen ein. Gezählt wird eine Serie
// je gewertetem Anschlag (`TypingState.scored`, also der erste Versuch je Textstelle); sie wird nicht gespeichert.

import type { TypingState } from './typing.ts';

/** So viele richtige Anschläge in Folge schalten je eine Lampe ein */
export const LAMP_STEPS = [10, 25, 50] as const;

/** Szene, mit der Krümel die Lampen erklärt: Erst wenn sie im Story-Log steht, gibt es Lampen und Lampenton */
export const LAMP_SCENE = 'l1-lampen';

/** Wie viele Lampen bei dieser Serie an sind (0 bis 3) */
export const lampsOn = (streak: number): number => LAMP_STEPS.filter((n) => streak >= n).length;

/**
 * Die Serie nach einem Anschlag (`before` → `after`). Richtig: eins mehr. Falsch: genau eine Lampe aus, gezählt wird ab der Schwelle der
 * nächstniedrigeren Stufe weiter (ohne Stufe ab 0). Ein Anschlag, der nicht gewertet wird (weitere Fehlversuche und die Korrektur an derselben
 * Stelle), ändert nichts.
 */
export function streakAfter(streak: number, before: Pick<TypingState, 'scored'>, after: Pick<TypingState, 'scored'>): number {
  if (after.scored.length === before.scored.length) return streak;
  if (after.scored.at(-1)!.correct) return streak + 1;
  return LAMP_STEPS[lampsOn(streak) - 2] ?? 0;
}
