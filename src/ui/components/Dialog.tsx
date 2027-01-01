// Story-Dialog im Bilderbuch-Stil: Szene im Hintergrund, Figuren auf der Bühne, Textbox unten.
// Der Ablauf (Warteschlange, Antworten) steckt im Kern (domain/dialog.ts); hier wird gezeichnet.
// Bedienung: Enter = weiter / Auswahl bestätigen, 1–3 oder Pfeiltasten = Antwort wählen; auf einer Tastatur mit Ebenen bewegen
// zusätzlich die Zusatztasten der Tastatur (Keynik-Tastatur: I und K) die Markierung.

import { useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { choiceHint } from '../../content/texts/funk.ts';
import { speakerName } from '../../content/texts/speakers.ts';
import {
  castAt,
  currentLine,
  dialogReducer,
  dialogStart,
  isLineComplete,
  sceneAt,
  visibleChoices,
  visibleText,
  type Line,
  type LineContext,
  type Speaker,
} from '../../domain/dialog.ts';
import type { Avatar } from '../../domain/profile.ts';
import { useChoiceKeys } from '../hooks/useChoiceKeys.ts';
import { useKey } from '../hooks/useKey.ts';
import { useKeyboardLayout } from '../hooks/useKeyboardLayout.ts';
import { useOnRise } from '../hooks/useOnRise.ts';
import { useInterval } from '../hooks/useTimer.ts';
import { AdaPic, AvatarPic, BaronPic, BennoPic, JunaPic } from './Characters.tsx';
import { CAST_ROWS } from '../lpc/crops.ts';
import { Keyboard } from './Keyboard.tsx';
import { KruemelPic } from '../pixel/Pixel.tsx';
import { Scene } from './Scene.tsx';
import { currentPixelScale } from '../hooks/usePixelScale.ts';
import { KEYS_GAP, keysLift, keysReadable, sceneLift } from '../pixel/stage.ts';

/** Schreibmaschinen-Effekt: so viele Zeichen pro Schritt */
export const CHARS_PER_TICK = 2;
export const TICK_MS = 18;

function Actor({ who, avatar }: { who: Speaker; avatar: Avatar }) {
  switch (who) {
    case 'ada':
      return <AdaPic scaled full />;
    case 'baron':
      return <BaronPic scaled full />;
    case 'benno':
      return <BennoPic scaled full />;
    case 'juna':
      return <JunaPic scaled full />;
    case 'kruemel':
      return <KruemelPic scaled />;
    case 'player':
      return <AvatarPic avatar={avatar} scaled full />;
    default:
      return null;
  }
}

/**
 * Die Figuren stehen auf der Textbox, der Hintergrund hängt am unteren Bildschirmrand.
 * Damit sie nicht in der Luft schweben, wird der Hintergrund so weit angehoben,
 * dass seine Fußlinie (FEET_Y in stage.ts) genau an der Oberkante der Textbox liegt.
 * Auch der Maßstab `--px` gilt je Bühne: Er hängt von der Höhe der Box ab (pixelScale, stage.ts) und wird am `.vn` gesetzt.
 * Die Box hat eine feste Höhe (dialog.css, `--dialog-h`): Sie ändert sich weder mit dem Text noch mit den
 * Antworten, gemessen wird also nur beim Erscheinen und wenn sich das Fenster ändert – die Szene steht still.
 */
function useStageMetrics(box: RefObject<HTMLElement | null>): { lift: number; px: number } {
  const [m, setM] = useState({ lift: 0, px: currentPixelScale() });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const px = currentPixelScale(rect.height);
      const lift = sceneLift(px, window.innerHeight - rect.top);
      setM((old) => (old.px === px && old.lift === lift ? old : { px, lift }));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    window.addEventListener('resize', measure);
    // Die Box gleitet beim Erscheinen herein (CSS rise): danach noch einmal messen
    el.addEventListener('animationend', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      el.removeEventListener('animationend', measure);
    };
  }, [box]);
  return m;
}

/**
 * Wie hoch die kleine Tastatur über der Gesprächsbox steht (`keysLift`, stage.ts) und wie viel Platz ihr über der Box bleibt: gemessen, sobald sie
 * erscheint, und wenn sich das Fenster ändert. Den Platz gibt die Spalte `.dialog-keys` als Höchsthöhe weiter (`--keys-room`, ohne den Abstand nach
 * oben zu den Köpfen); das Bild rechnet daraus seine Größe (Platz-Regel, `keyboard.css`) und wird kleiner, statt oben aus dem Fenster zu ragen.
 * Fiele eine Taste dann unter `KEYS_MIN_UNIT` (`keysReadable`, stage.ts), bleibt das Bild unsichtbar. Abstand (`bottom`) und Sichtbarkeit setzt die
 * Messung selbst, im selben Schritt wie den Platz: Ein neu gezeichneter Zustand von React käme nach einem Sprung der Fenstergröße erst ein Bild später.
 * Gemessen wird am Rahmen um Box und Tastatur (`dock`), nicht an der Box: Die Box gleitet beim Erscheinen herein, der Rahmen steht still. Der Rahmen
 * wird auch beobachtet (andere Schriftgröße: höhere Box); die Tastatur steht außerhalb des Flusses, ihre Größe ändert den Rahmen nicht.
 */
function useKeysLift(dock: RefObject<HTMLElement | null>, keys: RefObject<HTMLElement | null>, shown: boolean, castHeight: number): number {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const d = dock.current;
    const k = keys.current;
    if (!shown || !d || !k) return;
    const measure = () => {
      const top = d.getBoundingClientRect().top;
      // Die Höhe, die das Bild ohne Platzgrenze hätte: sonst hinge die Entscheidung „über den Köpfen“ an der Grenze, die sie selbst setzt
      k.style.setProperty('--keys-room', 'none');
      const next = keysLift(top, k.offsetHeight, castHeight);
      k.style.setProperty('--keys-room', `${Math.max(0, top - KEYS_GAP - next)}px`);
      k.style.setProperty('bottom', keysBottom(next));
      const unit = k.querySelector('.kb-key')?.getBoundingClientRect().height ?? 0;
      k.style.setProperty('visibility', keysReadable(unit) ? null : 'hidden');
      setLift((old) => (old === next ? old : next));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(d);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [dock, keys, shown, castHeight]);
  return lift;
}

/** Abstand der kleinen Tastatur zum Rahmen um die Box (`bottom`): über der Box, um `lift` höher über den Köpfen */
const keysBottom = (lift: number) => `calc(100% + ${KEYS_GAP + lift}px)`;

/**
 * Passt die Box auf einem sehr niedrigen Fenster nicht ganz (Antworten unter ihrem Rand), rollt sie innen: Die gewählte Antwort wird in ihren sichtbaren
 * Teil gerollt, auch bei Wahl mit Pfeiltasten. Nur die Box rollt (`scrollBy` an der Box), nie Seite oder Fenster, und ohne weiches Rollen; eine neue Zeile beginnt oben.
 */
function useChoiceInView(box: RefObject<HTMLElement | null>, line: number, picked: number | null) {
  useLayoutEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [box, line]);
  useLayoutEffect(() => {
    const b = box.current;
    const c = picked === null ? null : b?.querySelector('.choice.picked');
    if (!b || !c) return;
    const top = b.getBoundingClientRect().top + b.clientTop;
    const r = c.getBoundingClientRect();
    if (r.top < top) b.scrollBy({ top: r.top - top });
    else if (r.bottom > top + b.clientHeight) b.scrollBy({ top: r.bottom - top - b.clientHeight });
  }, [box, picked]);
}

interface Props {
  lines: readonly Line[];
  vars: Record<string, string | number>;
  avatar: Avatar;
  /** Wird einmal am Ende aufgerufen */
  onDone: () => void;
  /** Gadgets im Koffer (Antworten mit `needs`) und frühere Antworten (Zeilen mit `ifPicked`) */
  context?: LineContext;
}

export function Dialog({ lines, vars, avatar, onDone, context }: Props) {
  const [s, dispatch] = useReducer(dialogReducer, undefined, () => dialogStart(lines, vars, context));
  const line = currentLine(s);
  const complete = isLineComplete(s);
  const choices = visibleChoices(s);
  const layout = useKeyboardLayout();

  useInterval(!complete && !s.done, TICK_MS, () => dispatch({ type: 'reveal', chars: CHARS_PER_TICK }));
  // Erscheinen Antworten, gilt die Sperrzeit neu – ein schnelles Doppel-Enter wählt sonst eine ungesehene Antwort
  useKey('Enter', s.done ? null : () => dispatch({ type: 'advance' }), choices ? `choices:${s.index}` : undefined);
  useChoiceKeys(
    choices ? s.index : null,
    choices?.length ?? 0,
    (index) => dispatch({ type: 'choose', index }),
    (delta) => dispatch({ type: 'pick', delta }),
    layout.choiceKeys,
  );

  useOnRise(s.done, onDone);
  const box = useRef<HTMLDivElement>(null);
  const { lift, px } = useStageMetrics(box);
  const dock = useRef<HTMLDivElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const showKeys = !!line?.keys && complete;
  const keysUp = useKeysLift(dock, keys, showKeys, CAST_ROWS * px);
  useChoiceInView(box, s.index, choices ? s.pick : null);

  if (!line || s.done) return null;
  const speaker = line.speaker;
  const name = speakerName(speaker, vars);

  return (
    <div className="vn" role="dialog" aria-label="Geschichte" style={{ '--lift': `${lift}px`, '--px': `${px}px` } as CSSProperties}>
      <Scene name={sceneAt(s, 'keller')} />
      <div className="stage">
        <div className="cast left">
          {castAt(s).map((c) => (
            <div key={c} className={`actor actor-${c} ${speaker === c ? 'active' : 'dim'}`}>
              <Actor who={c} avatar={avatar} />
            </div>
          ))}
        </div>
        <div className="cast right">
          <div className={`actor actor-player ${speaker === 'player' || choices ? 'active' : 'dim'}`}>
            <Actor who="player" avatar={avatar} />
          </div>
        </div>
      </div>

      <div ref={dock} className="dialog-dock">
        {/* über der Textbox (oder den Figuren), ohne die Figuren hochzuschieben; neben der Box, denn deren Rand beschneidet Inhalte außerhalb */}
        {showKeys && line.keys && (
          <div ref={keys} className={`dialog-keys${keysUp ? ' above-cast' : ''}`} style={{ bottom: keysBottom(keysUp) }}>
            <Keyboard highlightCodes={line.keys} small />
          </div>
        )}
        <div ref={box} className={`dialog-box speaker-${speaker}`} onClick={() => !choices && dispatch({ type: 'advance' })}>
          {name && <div className="who">{name}</div>}
          <p className={speaker === 'erzaehler' ? 'narration' : ''}>{visibleText(s)}</p>
          {choices ? (
            <div className="choices">
              {choices.map((c, n) => (
                <button
                  key={c.id}
                  className={`choice ${n === s.pick ? 'picked' : ''}`}
                  onMouseEnter={() => dispatch({ type: 'pick', delta: n - s.pick })}
                  onClick={(e) => (e.stopPropagation(), dispatch({ type: 'choose', index: n }))}
                >
                  <span className="num">{n + 1}</span> {c.label}
                </button>
              ))}
              <p className="choice-hint">{choiceHint(layout)}</p>
            </div>
          ) : (
            <div className="dialog-foot">
              <button className="primary" onClick={(e) => (e.stopPropagation(), dispatch({ type: 'advance' }))}>
                Weiter ⏎
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
