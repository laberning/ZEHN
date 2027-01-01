// Bildschirmtastatur: Fingerfarben, gelernte Tasten leuchten, ungelernte sind "gelöscht",
// die nächste Taste pulsiert, Anschläge werden animiert. Buchstaben stehen klein da; wer Umschalt oder Alt Gr hält, sieht deren Zeichen.

import { useEffect, useMemo, useRef, useState } from 'react';
import { builtOf } from '../../domain/keynikBoard.ts';
import { stateLabels } from '../../domain/keynikState.ts';
import { KEY_SIZE, SHIFT_CODE, learnKeys, type KeyboardLayout, type Place, type Shape } from '../../domain/keyboard.ts';
import { shiftActive, type KeyboardState } from '../../domain/keyboardState.ts';
import type { Seal } from '../../domain/mastery.ts';
import type { KeyPress } from '../../domain/typing.ts';
import { useKeyboardLayout } from '../hooks/useKeyboardLayout.ts';
import { KeyCap } from './KeyCap.tsx';
import { KeyboardCase } from './KeyboardCase.tsx';
import type { Cell } from './keyCells.ts';
import { cornerOf, gridOf, rowsOf } from './keyGrid.ts';
import { layerLevel, shownLevel, withKey, withoutKey, type Level } from './keyLevel.ts';

/** Lage und Größe einer Taste einer freien Form in Prozent des Bildes; `keyboard.css` setzt die Kappe um `--kb-inset` hinein */
function boxOf(at: Place, shape: Shape): React.CSSProperties {
  return {
    '--x': `${(at.x / shape.width) * 100}%`,
    '--y': `${(at.y / shape.height) * 100}%`,
    '--kw': `${((KEY_SIZE * (at.w ?? 1)) / shape.width) * 100}%`,
    '--kh': `${((KEY_SIZE * (at.h ?? 1)) / shape.height) * 100}%`,
    // eigene Eigenschaft `rotate`, nicht `transform`: der Puls des Ziels und das Einsinken setzen `transform` und nähmen sonst die Drehung weg
    ...(at.rot ? { rotate: `${at.rot}deg` } : {}),
  } as React.CSSProperties;
}

/**
 * Der Platz, an dem das Ereignis die Taste drückt. Auf einer freien Form sagt der Code es nicht (die 4 kommt als `Digit4`, liegt aber auf J,
 * `{` kommt mit Alt Gr und `Digit7`): dort gilt das Zeichen, sonst der Code (Umschalt, Alt Gr, Pfeile). Auf der normalen Tastatur gilt immer der Code.
 */
function placeOfEvent(layout: KeyboardLayout, e: KeyboardEvent): string {
  if (!layout.shape) return e.code;
  const stroke = [...e.key].length === 1 ? layout.keystrokeFor(e.key) : undefined;
  return stroke?.key.code ?? e.code;
}

interface Props {
  /** Die Tastatur; fehlt sie, die, auf der gespielt wird (`useKeyboardLayout`). Tests und Bilder zeigen so auch andere. */
  layout?: KeyboardLayout;
  /** Bereits gelernte Zeichen; fehlt es, gelten alle als gelernt */
  learned?: ReadonlySet<string>;
  /** Nächstes erwartetes Zeichen */
  target?: string;
  /** Letzter Anschlag (für Treffer-/Fehler-Animation) */
  press?: KeyPress | null;
  /** Krümels Lampen im Gehäuse: wie viele an sind (0 bis 3); ohne die Angabe hat es keine */
  lamps?: number;
  /** Wärmekarte statt Fingerfarben (Akte): Taste → 0..1, null = misst noch, fehlt = nicht gelernt */
  heat?: Readonly<Record<string, number | null>>;
  /** Kleinere Höchstgröße (Spielhalle, Wärmekarte, Mini-Tastatur der Gespräche) */
  small?: boolean;
  /** Die Ebene mit Haltetaste (Kennung der Ebene), die die Tasten zeigen; ohne sie gilt, was gerade gehalten wird (Umschalt, Alt Gr) */
  layer?: string;
  /** Siegel neuer Tasten (Lerneinheit → Siegel; die Umschalttasten heißen `shift-left` / `shift-right`): dünner Ring aus drei Teilen, gesichert mit ✓ */
  rings?: Readonly<Record<string, Seal>>;
  /** Zusätzlich hervorgehobene Tasten (KeyboardEvent.code), z. B. zum Erklären von Enter */
  highlightCodes?: readonly string[];
  /**
   * Was die Tastatur über ihre Ebenen meldet (nur Keynik-Tastatur): Mit Zustand zeigt jede Taste, was sie gerade schreibt oder tut, statt der Zeichen einer Stufe.
   * Eine Quelle je Betriebsart: Mit Zustand kommt auch Shift aus der Meldung (`mods` und `oneshotMods`), Tastendrücke ändern das Bild dann nicht; ohne
   * Zustand folgt Shift den Tastendrücken.
   */
  state?: KeyboardState | null;
  /** Steht in der freien Ecke rechts unten des Bildes (nur freie Formen, `cornerOf`): „Tastatur verbinden“ */
  corner?: React.ReactNode;
}

export function Keyboard({ layout: given, learned, target, press, lamps, heat, small, layer, rings, highlightCodes = [], state, corner }: Props) {
  const own = useKeyboardLayout();
  const layout = given ?? own;
  const shape = layout.shape;
  const rows = useMemo(() => (shape ? [] : rowsOf(layout)), [layout, shape]);
  const grid = useMemo(() => gridOf(layout, rows), [layout, rows]);
  const hasCorner = Boolean(corner);
  const free = useMemo(() => (hasCorner ? cornerOf(layout) : undefined), [hasCorner, layout]);
  const [down, setDown] = useState<ReadonlySet<string>>(new Set());
  // Auf einer freien Form: unter welchem Platz eine Taste (`e.code`) gedrückt wurde, damit das Loslassen denselben Platz löst, auch wenn das Ereignis ein anderes Zeichen trägt
  const placed = useRef(new Map<string, string>());

  // Gedrückte Tasten (echte Tastatur) sinken ein – auch auf der Wärmekarte, dort leuchten sie zusätzlich auf. Eine Wiederholung beim
  // Halten und ein Loslassen ohne Druck ändern die Menge nicht (dieselbe Menge: kein Neuzeichnen). Verliert das Fenster den Fokus, bleibt nichts hängen.
  useEffect(() => {
    const memory = placed.current;
    const on = (e: KeyboardEvent) => {
      if (!memory.has(e.code)) memory.set(e.code, placeOfEvent(layout, e));
      const place = memory.get(e.code)!;
      setDown((s) => withKey(s, place));
    };
    const off = (e: KeyboardEvent) => {
      const place = memory.get(e.code) ?? e.code;
      memory.delete(e.code);
      setDown((s) => withoutKey(s, place));
    };
    const clear = () => {
      memory.clear();
      setDown((s) => (s.size === 0 ? s : new Set()));
    };
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', off);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', on);
      window.removeEventListener('keyup', off);
      window.removeEventListener('blur', clear);
    };
  }, [layout]);

  // Gehaltene Umschalt- oder Alt-Gr-Taste (in Dialogen auch die hervorgehobene): die Tasten zeigen deren Zeichen. Auf einer freien Form sendet die Firmware
  // Alt Gr selbst, das zählt nicht; liegt das nächste Zeichen auf einer Ebene mit Haltetaste, zeigt das Bild diese (dann auch ohne Umschalt).
  const stroke = target !== undefined ? layout.keystrokeFor(target) : undefined;
  const held = shape ? shownLevel(withoutKey(down, 'AltRight'), highlightCodes.filter((c) => c !== 'AltRight')) : shownLevel(down, highlightCodes);
  const level: Level = stroke?.layer ? layerLevel(stroke.layer.code) : layer !== undefined ? layerLevel(layer) : held;
  // Mit Zustand: die Beschriftung kommt aus den Daten der Belegung dieser Tastatur (`stateLabels`), die Stufe spielt keine Rolle; nur eine Form aus dem Register hat sie
  const built = builtOf(layout);
  const live = state && built ? state : undefined;
  const shiftNow = live ? shiftActive(live) : held === 'shift';
  const labels = useMemo(() => (live && built ? stateLabels(built.data, built.places, live, shiftNow) : undefined), [live, built, shiftNow]);
  const learnedUnits = learned && new Set(learnKeys([...learned]));
  const pressCode = press ? layout.keystrokeFor(press.ch)?.key.code : undefined;
  const highlight = new Set<string>();
  if (stroke) {
    highlight.add(stroke.key.code);
    if (stroke.shift) highlight.add(SHIFT_CODE[stroke.shift]);
    if (stroke.altGr) highlight.add('AltRight');
    if (stroke.layer) highlight.add(stroke.layer.code);
  }
  // Haltetasten tragen das Wort „halten“: die der Ebene, auf einer freien Form auch die Umschalttaste
  const hold = new Set<string>();
  if (stroke?.layer) hold.add(stroke.layer.code);
  if (shape && stroke?.shift) hold.add(SHIFT_CODE[stroke.shift]);
  for (const code of highlightCodes) {
    highlight.add(code);
    if (code === 'Enter') highlight.add('Enter2'); // Enter ist zweizeilig
  }

  const cap = (c: Cell, box?: React.CSSProperties) => {
    const pressHere = press && pressCode === c.code;
    return (
      <KeyCap
        key={pressHere ? `${c.code}-${press.n}` : c.code}
        cell={c}
        learned={learned}
        learnedUnits={learnedUnits}
        heat={heat}
        rings={rings}
        target={highlight.has(c.code)}
        down={down.has(c.code)}
        level={level}
        hit={pressHere ? press.ok : null}
        box={box}
        hold={hold.has(c.code)}
        shown={labels?.get(c.code)}
      />
    );
  };

  const board = (
    <div className={`keyboard ${heat ? 'heatmap' : ''} ${shape ? 'free' : ''}`} aria-hidden="true">
      {shape ? (
        <div className="kb-free" style={{ aspectRatio: `${shape.width} / ${shape.height}` }}>
          <KeyboardCase layout={layout} lamps={lamps} />
          {layout.keys.map((k) => cap(k, boxOf(k.at as Place, shape)))}
          {shape.extras.map((x) => cap(x, boxOf(x.at, shape)))}
        </div>
      ) : (
        <>
          <KeyboardCase layout={layout} lamps={lamps} />
          {rows.map((row, ri) => (
            <div className="kb-row" key={ri}>
              {row.cells.map((c) => cap(c))}
            </div>
          ))}
        </>
      )}
    </div>
  );
  // Das Bild liegt immer in einem Platzhalter (`.kb-slot`), einem Größen-Container, den der Bildschirm in seine Spalte stellt; es macht sich darin so groß wie
  // möglich, höchstens so groß wie die Höchstgröße und nie kleiner als die Mindestgröße (Rechnung: `keyboard.css`, „Platz und Einheit“)
  const slot = { '--kb-cols': grid.cols, '--kb-rows': grid.rows, '--kb-names': grid.names } as React.CSSProperties;
  return (
    <div className={`kb-slot ${small ? 'small' : ''} ${shape ? 'free' : ''}`} style={slot}>
      {board}
      {/* neben dem Bild, nicht darin: Das Bild ist für Vorleseprogramme verborgen, der Knopf nicht. Den Platz gibt `.kb-corner` (keyboard.css) */}
      {free && (
        <div className="kb-corner" style={{ '--kb-corner-x': free.x, '--kb-corner-y': free.y, '--kb-corner-w': free.w, '--kb-corner-h': free.h } as React.CSSProperties}>
          {corner}
        </div>
      )}
    </div>
  );
}
