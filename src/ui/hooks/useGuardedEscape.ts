import { useEffect, useState } from 'react';
import { useGameStore } from '../app/game.ts';
import { useKey } from './useKey.ts';
import { useTimeout } from './useTimer.ts';

/** So lange gilt das erste Esc einer laufenden Runde, bis das zweite kommen muss (Millisekunden). */
export const ESC_CONFIRM_MS = 4000;

const MODIFIERS = new Set(['Shift', 'Alt', 'AltGraph', 'Control', 'Meta', 'CapsLock']);

/**
 * Esc mit Rückfrage für etwas, das verloren ginge (eine laufende Runde, ein ausgefüllter Rekrutierungsbogen).
 * Nicht `armed`: Esc ruft sofort `onLeave`. `armed`: Das erste Esc setzt nur die Rückfrage (Rückgabe `true`, die Uhr der Runde
 * läuft weiter), ein zweites Esc innerhalb von `ESC_CONFIRM_MS` ruft `onLeave`. Jede andere Taste (außer Umschalttasten)
 * und der Ablauf der Zeit nehmen die Rückfrage weg; gehaltenes Esc zählt nie (`useKey`). Die Zeit kommt von der Uhr der App.
 * `onLeave` leer: Esc tut nichts (wie bei `useKey`).
 */
export function useGuardedEscape(armed: boolean, onLeave: (() => void) | null | undefined): boolean {
  const store = useGameStore();
  const [until, setUntil] = useState<number | null>(null);
  // Endet die Runde zwischen erstem und zweitem Esc (Spielhalle: Zeit um), gilt die Rückfrage nicht mehr: Sie darf
  // auch nicht wieder auftauchen, wenn gleich darauf per Klick ein neues Spiel beginnt.
  const [wasArmed, setWasArmed] = useState(armed);
  if (wasArmed !== armed) {
    setWasArmed(armed);
    if (!armed) setUntil(null);
  }
  useKey(
    'Escape',
    onLeave
      ? () => {
          const now = store.getState().now();
          if (!armed || (until !== null && now < until)) {
            setUntil(null);
            onLeave();
          } else setUntil(now + ESC_CONFIRM_MS);
        }
      : null,
  );
  useEffect(() => {
    if (until === null) return;
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && !MODIFIERS.has(e.key)) setUntil(null);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [until]);
  useTimeout(until === null ? null : ESC_CONFIRM_MS, () => setUntil(null), until);
  return armed && until !== null;
}
