// Eine Taste der Bildschirmtastatur: Farben (Finger oder Wärmekarte), gelernt oder gelöscht, Siegelring, Beschriftung, Treffer.
// Eigene Komponente, damit eine andere Tastaturform sie mitnutzen kann; die Reihen und das Aussehen der Form liegen im Aufrufer.

import { SHIFT_LEFT, SHIFT_RIGHT, isShiftKey, learnKey } from '../../domain/keyboard.ts';
import type { Seal } from '../../domain/mastery.ts';
import { heatColor } from './heat.ts';
import { FINGER_COLORS, isKey, widthOf, type Cell } from './keyCells.ts';
import { labelFor, type Level } from './keyLevel.ts';

/** Die Umschalttasten sind keine Kurstasten, sondern Lerneinheiten: Sie leuchten, sobald ein Großbuchstabe ihrer Hand gelernt ist */
const SHIFT_CELLS: Readonly<Record<string, string>> = { ShiftLeft: SHIFT_LEFT, ShiftRight: SHIFT_RIGHT };

interface Props {
  cell: Cell;
  /** Bereits gelernte Zeichen; fehlt es, gelten alle als gelernt */
  learned?: ReadonlySet<string>;
  /** Lerneinheiten der gelernten Zeichen (für die Umschalttasten) */
  learnedUnits?: ReadonlySet<string>;
  /** Wärmekarte statt Fingerfarben: Taste → 0..1, null = misst noch, fehlt = nicht gelernt */
  heat?: Readonly<Record<string, number | null>>;
  rings?: Readonly<Record<string, Seal>>;
  /** Hervorgehoben (nächste Taste) */
  target: boolean;
  /** Gerade gedrückt (echte Tastatur) */
  down: boolean;
  /** Gezeigte Ebene: Grundzeichen, Umschalt- oder Alt-Gr-Zeichen. Nur Beschriftung und Wärmefarbe folgen ihr; Ring, Ziel und Fingerfarbe bleiben. */
  level: Level;
  /** Treffer oder Fehler dieser Taste vom letzten Anschlag; sonst `null` */
  hit: boolean | null;
}

/** Ring aus drei Teilen und Haken, wenn das Siegel gesichert ist */
function ringClasses(seal: Seal, cls: string[]): boolean {
  cls.push('ringed');
  if (seal.training.open) cls.push('ring-1');
  if (seal.precision.open) cls.push('ring-2');
  if (seal.tempo.open) cls.push('ring-3');
  return seal.secured;
}

export function KeyCap({ cell: c, learned, learnedUnits, heat, rings, target, down, level, hit }: Props) {
  const w = widthOf(c);
  const cls = ['kb-key'];
  const style: React.CSSProperties & Record<string, string | number> = { flexGrow: w, flexBasis: 0 };
  let label: React.ReactNode;
  let check = false;
  if (isKey(c)) {
    // Eine Taste leuchtet auch, wenn nur ihr Umschaltzeichen (`!` auf der 1) oder ihr Alt-Gr-Zeichen (`@` auf dem Q) gelernt ist; Großbuchstaben zählen für die Umschalttaste
    const altGrLearned = c.altGr !== undefined && !!learned?.has(c.altGr);
    const isLearned = !learned || c.code === 'Space' || learned.has(c.base) || (c.shift !== undefined && !/^[A-ZÄÖÜ]$/.test(c.shift) && learned.has(c.shift)) || altGrLearned;
    if (heat) {
      // In Ruhe hängen Zeichen mit Umschalttaste oder Alt Gr an ihrer Taste: Farbe des Grundzeichens, sonst des Umschaltzeichens (`!` auf der 1),
      // sonst des Alt-Gr-Zeichens. Bei gehaltener Ebene zählt nur das Zeichen, das die Taste dann tippt (Großbuchstaben haben keine Farbe).
      const heatKey = level === 'base' ? [c.base, c.shift, c.altGr].find((k) => k !== undefined && k in heat) : level === 'shift' ? c.shift : c.altGr;
      const v = heatKey !== undefined && heatKey in heat ? heat[heatKey] : undefined;
      if (v === undefined || c.code === 'Space') cls.push('off');
      else if (v === null) cls.push('measuring');
      else {
        cls.push('heat');
        style.background = heatColor(v);
      }
    } else {
      style['--finger'] = FINGER_COLORS[c.finger];
      cls.push(isLearned ? 'learned' : 'off');
    }
    if (c.bump) cls.push('bump');
    // Siegel der Taste: das ihres Grundzeichens, das ihres Umschaltzeichens, wenn das keine Umschalttaste ist (deren Ring sitzt auf
    // der Umschalttaste), und das ihres Alt-Gr-Zeichens. Eine Taste trägt einen Ring: das erste offene Siegel, sonst das des Grundzeichens,
    // sonst das des Umschaltzeichens, sonst das des Alt-Gr-Zeichens.
    // Ä Ö Ü haben ein gemeinsames Siegel (Lerneinheit „Große Umlaute“), sein Ring liegt auf allen drei Tasten.
    const shiftUnit = c.shift ? learnKey(c.shift) : undefined;
    const baseSeal = rings?.[c.base];
    const shiftSeal = shiftUnit && !isShiftKey(shiftUnit) ? rings?.[shiftUnit] : undefined;
    const altSeal = c.altGr ? rings?.[c.altGr] : undefined;
    const seal = [baseSeal, shiftSeal, altSeal].find((x) => x && !x.secured) ?? baseSeal ?? shiftSeal ?? altSeal;
    if (seal) check = ringClasses(seal, cls);
    const text = labelFor(c, level);
    // das Alt-Gr-Zeichen steht klein unten rechts, sobald es gelernt ist
    const altGrMark = altGrLearned && text.altGr !== undefined && <span className="kb-altgr">{text.altGr}</span>;
    label =
      text.shift !== undefined ? (
        <>
          <span className="kb-shift">{text.shift}</span>
          <span>{text.main}</span>
          {altGrMark}
        </>
      ) : (
        <>
          {text.main}
          {altGrMark}
        </>
      );
  } else {
    cls.push('deco');
    label = c.label;
    const unit = SHIFT_CELLS[c.code];
    if (unit) {
      if (learnedUnits?.has(unit)) cls.push('learned');
      const seal = rings?.[unit];
      if (seal) check = ringClasses(seal, cls);
    }
  }
  if (target) cls.push('target');
  if (down) cls.push('down');
  return (
    <div className={`${cls.join(' ')} ${hit === null ? '' : hit ? 'hit' : 'miss'}`} style={style}>
      {label}
      {check && <span className="kb-check">✓</span>}
    </div>
  );
}
