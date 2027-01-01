// Wann die Tippphase eine Seitenleiste hat (Kopf, Siegel, Krümels Hinweis links; Text und Tastaturbild rechts). Eine Anordnung, zwei Auslöser:
//   1. quer und niedrig (Tablet quer, kleiner Laptop): die Höhe ist knapp, die Breite übrig;
//   2. breit und mit vielen Siegeln (Akt 6 und 7: drei oder vier): Die Leiste über dem Text nähme so viel Höhe, dass das Tastaturbild an einem
//      gewöhnlichen Monitor schrumpft; die Breite reicht für Leiste und volles Bild nebeneinander.
// Die Bedingung steht hier an einer Stelle. CSS allein kann „Medienbedingung oder (Medienbedingung und Zahl der Siegel)“ nicht in einer Regel
// ausdrücken, ohne die ganze Anordnung doppelt zu schreiben; darum setzen die Bildschirme die Klasse `with-side` nach diesem Hook, und die
// Regeln in `typing.css`, `seals.css`, `mission.css` und `exam.css` hängen nur an ihr.

import { useSyncExternalStore } from 'react';

/** Quer und niedrig: unter 760 px Höhe, mindestens 5:4 und 700 px breit */
export const SIDE_LOW = '(max-height: 759px) and (min-aspect-ratio: 5/4) and (min-width: 700px)';
/**
 * Breit genug für Leiste und Tastaturbild in voller Größe nebeneinander. Ein Höhenmaß braucht es nicht: Unter 760 px Höhe ist ein Fenster ab 1100 px
 * Breite immer quer und niedrig (`SIDE_LOW`).
 */
export const SIDE_WIDE = '(min-width: 1100px)';
/** So viele Siegel (oder mehr) lösen die Seitenleiste auf breiten Fenstern aus */
export const SIDE_MIN_SEALS = 3;

/** `matchMedia` gibt es nicht überall (Tests ohne Browser): dann gilt „nein“ */
const matches = (query: string): boolean => window.matchMedia?.(query).matches ?? false;

/** Gilt die Seitenleiste bei dieser Zahl von Siegeln im Fenster, wie es gerade ist? Folgt der Fenstergröße. */
export function sideLayoutFor(seals: number, match: (query: string) => boolean = matches): boolean {
  return match(SIDE_LOW) || (seals >= SIDE_MIN_SEALS && match(SIDE_WIDE));
}

function subscribe(onChange: () => void): () => void {
  const lists = [SIDE_LOW, SIDE_WIDE].map((q) => window.matchMedia?.(q));
  for (const list of lists) list?.addEventListener('change', onChange);
  return () => {
    for (const list of lists) list?.removeEventListener('change', onChange);
  };
}

/** Hat die Tippphase mit `seals` Siegeln jetzt eine Seitenleiste? */
export function useSideLayout(seals: number): boolean {
  return useSyncExternalStore(subscribe, () => sideLayoutFor(seals));
}
