import { useEffect, useRef } from 'react';
import type { ChoiceKeys } from '../../domain/keyboard.ts';
import { useGameStore } from '../app/game.ts';
import { KEY_GRACE_MS } from './useKey.ts';
import { useLatest } from './useLatest.ts';

/**
 * Antworten per Tastatur: Ziffern 1–9 wählen direkt, ↑/↓ bewegen die Markierung.
 * `extra`: Zusatztasten der Tastatur (auf einer Tastatur mit Ebenen zwei Buchstaben der Grundebene, die der Pfeil-Ebene entsprechen): bewegen
 * ebenso, wählen aber nie direkt. Groß und klein gilt gleich; mit Strg, Alt oder Win zählen sie nicht, und in einem Eingabefeld tippt man sie
 * ganz normal.
 * Gehaltene Tasten (`repeat`) zählen nicht, Pfeile scrollen die Seite nicht.
 * Wie bei `useKey` zählt ein Druck kurz nach dem Erscheinen der Antworten nicht –
 * sonst wählt ein schneller Doppeldruck eine Antwort, die man noch gar nicht gesehen hat.
 * `choices`: Kennung der angebotenen Antworten (z. B. Zeilen-ID); null/undefined = keine Antworten.
 * Wechselt sie, gilt die Sperrzeit erneut.
 */
export function useChoiceKeys(choices: string | number | null | undefined, count: number, onChoose: (index: number) => void, onMove?: (delta: number) => void, extra?: ChoiceKeys) {
  const store = useGameStore();
  const choose = useLatest(onChoose);
  const move = useLatest(onMove);
  const activeSince = useRef(0);
  const active = choices !== null && choices !== undefined && count > 0;
  useEffect(() => {
    if (active) activeSince.current = store.getState().now();
  }, [active, choices, store]);
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => {
      const n = Number(e.key);
      const digit = Number.isInteger(n) && n >= 1 && n <= count;
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName));
      const plain = !e.ctrlKey && !e.altKey && !e.metaKey && !typing;
      const lower = e.key.toLowerCase();
      const delta =
        e.key === 'ArrowDown' || (plain && extra !== undefined && lower === extra.down)
          ? 1
          : e.key === 'ArrowUp' || (plain && extra !== undefined && lower === extra.up)
            ? -1
            : 0;
      if (!digit && !(delta && move.current)) return;
      if (e.key.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      // Bewegen ist harmlos und geht sofort; Wählen erst nach der Sperrzeit
      if (delta) move.current?.(delta);
      else if (store.getState().now() - activeSince.current >= KEY_GRACE_MS) choose.current(n - 1);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [active, count, store, choose, move, extra]);
}
