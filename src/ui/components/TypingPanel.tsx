// Tippansicht (rein darstellend): Übungstext auf dem Monitor, Hinweis auf Taste und Finger, Bildschirmtastatur.
// Die Eingabe verarbeitet das Feature (useTypingInput + Reducer); hier wird nur gezeichnet und der Tastenton gespielt.

import { capsLockHint, lockHint, numpadHint } from '../../content/texts/mission.ts';
import { describeKey, percent } from '../../domain/format.ts';
import { isLogged } from '../../domain/scenes.ts';
import { LAMP_SCENE, lampsOn } from '../../domain/streak.ts';
import type { Seal } from '../../domain/mastery.ts';
import { expectedChar, liveAccuracy, type KeyPress, type TypingState } from '../../domain/typing.ts';
import { useGame } from '../app/game.ts';
import { useKeyboardState } from '../hooks/useKeyboardState.ts';
import { useKeyboardLayout } from '../hooks/useKeyboardLayout.ts';
import { useLampSound } from '../hooks/useLampSound.ts';
import { useLockHint } from '../hooks/useLockHint.ts';
import { useMonitorFloor } from '../hooks/useMonitorFloor.ts';
import { usePressSound } from '../hooks/usePressSound.ts';
import { useTextScroll } from '../hooks/useTextScroll.ts';
import { Keyboard } from './Keyboard.tsx';
import { KeyboardLink } from './KeyboardLink.tsx';

interface Props {
  typing: TypingState;
  learned: ReadonlySet<string>;
  /** Überschrift, z. B. "Kalibrierung 1/2" */
  frame?: string;
  press: KeyPress | null;
  /** Richtige Anschläge in Folge: Krümels Lampen (`streak.ts`) */
  streak: number;
  layoutHint?: boolean;
  /** Feststelltaste ist an (Buchstaben werden dann nicht gezählt) */
  capsLock?: boolean;
  /** Eine Ziffer kam vom Ziffernblock (zählt nicht) */
  numpad?: boolean;
  showKeyboard?: boolean;
  /** Gut sichtbare Zeile an der Stelle der Tastatur (z. B. „Die Tastatur verschwindet ab der nächsten Runde.“) */
  notice?: string;
  /** Siegel neuer Tasten für die Ringe auf der Tastatur */
  rings?: readonly Seal[];
}

export function TypingPanel({ typing, learned, frame, press, streak, layoutHint, capsLock, numpad, showKeyboard = true, notice, rings }: Props) {
  const layout = useKeyboardLayout();
  const keyboardState = useKeyboardState();
  usePressSound(press);
  // Lampen gibt es erst mit Krümels Szene im Funk und nur mit sichtbarer Tastatur (nicht im Blindflug)
  const explained = useGame((s) => !!s.current && isLogged(s.current, LAMP_SCENE));
  const lamps = explained && showKeyboard ? lampsOn(streak) : undefined;
  useLampSound(lamps);
  const scroll = useTextScroll(typing.text, typing.position);
  const monitor = useMonitorFloor();

  const locks = useLockHint(typing, layout, keyboardState);
  const accuracy = liveAccuracy(typing);
  const next = expectedChar(typing);

  return (
    <div className="typing">
      <div className="monitor" ref={monitor}>
        <div className="typing-head">
          {frame && <span className="frame">› {frame}</span>}
          <span className="live">
            {typing.position}/{typing.text.length} · {percent(accuracy)} genau
          </span>
        </div>
        {layoutHint && (
          <p className="warn" role="alert">
            Achtung: Es sieht so aus, als wäre kein deutsches Tastaturlayout eingestellt. Bitte in den Systemeinstellungen „Deutsch“ wählen.
          </p>
        )}
        {capsLock && <CapsLockHint />}
        {/* Auf einer Tastatur mit Ebenen kann ein Ziffernblock-Anschlag von einer eingerasteten Ebene kommen: Dann gilt der Hinweis zur Ebene */}
        {numpad && locks.length === 0 && <NumpadHint />}
        {locks.length > 0 && (
          <p className="warn" role="alert">
            {lockHint(locks)}
          </p>
        )}
        {/* Der Text rollt mit der Schreibmarke (useTextScroll): Rahmen und Innenabstand liegen außen, gerollt wird innen */}
        <p className="text" aria-label="Übungstext" data-text={typing.text}>
          <span className="text-scroll" ref={scroll}>
            {Array.from(typing.text, (ch, i) => (
              <span key={i} className={`ch ${typing.chars[i]} ${ch === ' ' ? 'space' : ''} ${i === typing.position ? 'cursor' : ''}`}>
                {ch === ' ' ? '\u00a0' : ch}
              </span>
            ))}
          </span>
        </p>
        <p className="hint">{next !== undefined ? describeKey(layout, next) : '\u00a0'}</p>
        {/* Maß eines einzeiligen Hinweises, unsichtbar und ohne Platz: Den Platz dafür hält der Monitor frei (useMonitorFloor) */}
        <p className="warn warn-probe" aria-hidden="true">
          {'\u00a0'}
        </p>
      </div>
      {notice && (
        <p className="desk-notice" role="status">
          {notice}
        </p>
      )}
      {showKeyboard && (
        <div className="desk-keyboard">
          <Keyboard
            learned={learned}
            target={next}
            press={press}
            lamps={lamps}
            state={keyboardState}
            rings={rings && Object.fromEntries(rings.map((r) => [r.key, r]))}
            corner={<KeyboardLink />}
          />
        </div>
      )}
    </div>
  );
}

/** Hinweis, wenn die Feststelltaste an ist */
export function CapsLockHint() {
  const layout = useKeyboardLayout();
  return (
    <p className="warn" role="alert">
      {capsLockHint(layout)}
    </p>
  );
}

/** Hinweis, wenn eine Ziffer vom Ziffernblock kam: der Anschlag zählt nicht, die Position bleibt */
export function NumpadHint() {
  const layout = useKeyboardLayout();
  return (
    <p className="warn" role="alert">
      {numpadHint(layout)}
    </p>
  );
}
