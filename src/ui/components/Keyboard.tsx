// Bildschirmtastatur: Fingerfarben, gelernte Tasten leuchten, ungelernte sind "gelöscht",
// die nächste Taste pulsiert, Anschläge werden animiert. Buchstaben stehen klein da; wer Umschalt oder Alt Gr hält, sieht deren Zeichen.

import { useEffect, useMemo, useState } from 'react';
import { learnKeys, type KeyboardLayout, type PhysicalKey } from '../../domain/keyboard.ts';
import type { Seal } from '../../domain/mastery.ts';
import type { KeyPress } from '../../domain/typing.ts';
import { useKeyboardLayout } from '../hooks/useKeyboardLayout.ts';
import { KeyCap } from './KeyCap.tsx';
import type { Cell } from './keyCells.ts';
import { shownLevel, withKey, withoutKey } from './keyLevel.ts';

/** Die Reihen der normalen Form: Zeichen-Tasten aus der Tastatur, dazu Tab, Umschalt, Strg … */
function rowsOf(layout: KeyboardLayout): { cells: Cell[] }[] {
  const byCode = new Map(layout.keys.map((k) => [k.code, k]));
  const key = (code: string) => byCode.get(code) as PhysicalKey;
  const rowKeys = (row: number) => layout.keys.filter((k) => k.row === row);
  return [
    { cells: [...rowKeys(0), { code: 'Backspace', label: '⟵', w: 2 }] },
    { cells: [{ code: 'Tab', label: 'Tab', w: 1.5 }, ...rowKeys(1), { code: 'Enter', label: '⏎', w: 1.5 }] },
    { cells: [{ code: 'CapsLock', label: '⇪', w: 1.75 }, ...rowKeys(2), { code: 'Enter2', label: '', w: 1.25 }] },
    { cells: [{ code: 'ShiftLeft', label: '⇧', w: 1.25 }, ...rowKeys(3), { code: 'ShiftRight', label: '⇧', w: 2.75 }] },
    {
      cells: [
        { code: 'ControlLeft', label: 'Strg', w: 1.5 },
        { code: 'MetaLeft', label: '', w: 1.25 },
        { code: 'AltLeft', label: 'Alt', w: 1.25 },
        key('Space'),
        { code: 'AltRight', label: 'Alt Gr', w: 1.25 },
        { code: 'MetaRight', label: '', w: 1.25 },
        { code: 'ControlRight', label: 'Strg', w: 1.5 },
      ],
    },
  ];
}

interface Props {
  /** Bereits gelernte Zeichen; fehlt es, gelten alle als gelernt */
  learned?: ReadonlySet<string>;
  /** Nächstes erwartetes Zeichen */
  target?: string;
  /** Letzter Anschlag (für Treffer-/Fehler-Animation) */
  press?: KeyPress | null;
  /** Wärmekarte statt Fingerfarben (Akte): Taste → 0..1, null = misst noch, fehlt = nicht gelernt */
  heat?: Readonly<Record<string, number | null>>;
  small?: boolean;
  /** Siegel neuer Tasten (Lerneinheit → Siegel; die Umschalttasten heißen `shift-left` / `shift-right`): dünner Ring aus drei Teilen, gesichert mit ✓ */
  rings?: Readonly<Record<string, Seal>>;
  /** Zusätzlich hervorgehobene Tasten (KeyboardEvent.code), z. B. zum Erklären von Enter */
  highlightCodes?: readonly string[];
}

export function Keyboard({ learned, target, press, heat, small, rings, highlightCodes = [] }: Props) {
  const layout = useKeyboardLayout();
  const rows = useMemo(() => rowsOf(layout), [layout]);
  const [down, setDown] = useState<ReadonlySet<string>>(new Set());

  // Gedrückte Tasten (echte Tastatur) sinken ein – auch auf der Wärmekarte, dort leuchten sie zusätzlich auf. Eine Wiederholung beim
  // Halten und ein Loslassen ohne Druck ändern die Menge nicht (dieselbe Menge: kein Neuzeichnen). Verliert das Fenster den Fokus, bleibt nichts hängen.
  useEffect(() => {
    const on = (e: KeyboardEvent) => setDown((s) => withKey(s, e.code));
    const off = (e: KeyboardEvent) => setDown((s) => withoutKey(s, e.code));
    const clear = () => setDown((s) => (s.size === 0 ? s : new Set()));
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', off);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', on);
      window.removeEventListener('keyup', off);
      window.removeEventListener('blur', clear);
    };
  }, []);

  // Gehaltene Umschalt- oder Alt-Gr-Taste (in Dialogen auch die hervorgehobene): die Tasten zeigen deren Zeichen
  const level = shownLevel(down, highlightCodes);
  const learnedUnits = learned && new Set(learnKeys([...learned]));
  const stroke = target !== undefined ? layout.keystrokeFor(target) : undefined;
  const pressCode = press ? layout.keystrokeFor(press.ch)?.key.code : undefined;
  const highlight = new Set<string>();
  if (stroke) {
    highlight.add(stroke.key.code);
    if (stroke.shift) highlight.add(stroke.shift === 'left' ? 'ShiftLeft' : 'ShiftRight');
    if (stroke.altGr) highlight.add('AltRight');
  }
  for (const code of highlightCodes) {
    highlight.add(code);
    if (code === 'Enter') highlight.add('Enter2'); // Enter ist zweizeilig
  }

  return (
    <div className={`keyboard ${small ? 'small' : ''} ${heat ? 'heatmap' : ''}`} aria-hidden="true">
      {rows.map((row, ri) => (
        <div className="kb-row" key={ri}>
          {row.cells.map((c) => {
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
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
