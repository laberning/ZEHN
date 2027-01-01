// Was eine Taste der Bildschirmtastatur zeigt, als Wert: Text, Art, Farbe (gelernt, Deko, Wärme), Siegelring, Schloss, „halten“. Rein und ohne React,
// damit die Regeln in node geprüft werden; `KeyCap` zeichnet daraus nur noch. Mit und ohne Verbindung zur Tastatur gelten dieselben Regeln:
// `restFace` und `liveFace` bestimmen, **was** die Taste zeigt, Siegel, gelernt und die Deko-Farbe entscheiden gemeinsame Funktionen.

import { isShiftKey, learnKey, shiftUnitOf, type Finger, type PhysicalKey } from '../../domain/keyboard.ts';
import type { Seal } from '../../domain/mastery.ts';
import type { PlaceLabel } from '../../domain/keynikState.ts';
import { isKey, type Cell } from './keyCells.ts';
import { heldLayerCode, labelFor, type Level } from './keyLevel.ts';

/**
 * Die Farbe der Taste: `learned`/`off` in Fingerfarbe bzw. gelöscht, `deco` grau (Tasten ohne tippbares Zeichen), `deco-learned` die Umschalttaste
 * mit gelernter Lerneinheit, `measuring` und `heat` die der Wärmekarte
 */
export type Tone = 'learned' | 'off' | 'deco' | 'deco-learned' | 'measuring' | { heat: number };

export interface KeyFace {
  /** Ein Zeichen (`char`), ein Name (`name`: Tab, Pfeil, Ebenentaste …) oder nichts (`off`) */
  kind: 'char' | 'name' | 'off';
  main: string;
  /** Umschaltzeichen klein darüber (nur ohne Verbindung, auf der Grundebene) */
  shift?: string;
  /** Alt-Gr-Zeichen klein unten rechts, sobald es gelernt ist */
  altGr?: string;
  tone: Tone;
  /** Nur bei Fingerfarbe */
  finger?: Finger;
  /** Tasten mit fühlbarer Markierung (f, j) */
  bump: boolean;
  seal?: Seal;
  /** Schloss über dem Namen: offen („rastet ein“) oder geschlossen (eingerastet) */
  lock?: 'open' | 'closed';
  /** Ebenentaste, deren Ebene an ist */
  active: boolean;
  /** Trägt das Wort „halten“ */
  hold: boolean;
}

export interface FaceView {
  /** Gezeigte Ebene ohne Verbindung (mit Verbindung sagt `shown`, was die Taste zeigt) */
  level: Level;
  /** Was die Tastatur gerade auf diesem Platz schreibt oder tut (nur mit Verbindung) */
  shown?: PlaceLabel;
  /** Diese Taste wird fürs nächste Zeichen gehalten */
  hold: boolean;
  /** Bereits gelernte Zeichen; fehlt es, gelten alle als gelernt */
  learned?: ReadonlySet<string>;
  /** Lerneinheiten der gelernten Zeichen (für die Umschalttasten) */
  learnedUnits?: ReadonlySet<string>;
  /** Wärmekarte statt Fingerfarben: Taste → 0..1, null = misst noch, fehlt = nicht gelernt (nur ohne Verbindung) */
  heat?: Readonly<Record<string, number | null>>;
  rings?: Readonly<Record<string, Seal>>;
}

/** Der Hubbel sitzt auf der Kappe: Er bleibt, was immer die Taste gerade zeigt */
const hasBump = (c: Cell): boolean => isKey(c) && !!c.bump;

const isLearned = (chars: readonly string[], learned: ReadonlySet<string> | undefined): boolean => !learned || chars.some((c) => learned.has(c));

/** Eine Taste trägt einen Ring: das erste offene Siegel ihrer Lerneinheiten, sonst das erste */
function sealFor(units: readonly (string | undefined)[], rings: FaceView['rings']): Seal | undefined {
  const seals = units.flatMap((u) => (u === undefined ? [] : (rings?.[u] ?? [])));
  return seals.find((s) => !s.secured) ?? seals[0];
}

/**
 * Die Lerneinheiten, die auf der Grundebene an der Taste hängen, gleich welches ihrer Zeichen gerade gezeigt wird: Grundzeichen, Umschaltzeichen
 * (wenn es keine Umschalttaste ist: deren Ring sitzt auf der Umschalttaste) und Alt-Gr-Zeichen. Ä Ö Ü haben ein gemeinsames Siegel (Lerneinheit
 * „Große Umlaute“), sein Ring liegt auf allen drei Tasten.
 */
function baseUnits(c: PhysicalKey): (string | undefined)[] {
  const shiftUnit = c.shift ? learnKey(c.shift) : undefined;
  return [c.base, shiftUnit && !isShiftKey(shiftUnit) ? shiftUnit : undefined, c.altGr];
}

/** Eine graue Taste ohne tippbares Zeichen; nur die Umschalttaste leuchtet, sobald ihre Lerneinheit gelernt ist */
function decoTone(code: string, learnedUnits: ReadonlySet<string> | undefined): Tone {
  const unit = shiftUnitOf(code);
  return unit && learnedUnits?.has(unit) ? 'deco-learned' : 'deco';
}

/** Das Siegel der Umschalttaste; `undefined` für jede andere Taste */
function shiftSeal(code: string, rings: FaceView['rings']): Seal | undefined {
  const unit = shiftUnitOf(code);
  return unit ? rings?.[unit] : undefined;
}

/** Die Farbe der Wärmekarte für dieses Zeichen; `undefined`, wenn es keine hat */
function heatTone(heat: NonNullable<FaceView['heat']>, char: string | undefined): Tone | undefined {
  const v = char !== undefined && char in heat ? heat[char] : undefined;
  return v === undefined ? undefined : v === null ? 'measuring' : { heat: v };
}

/** Ohne Verbindung: die Zeichen und Namen der gezeigten Ebene */
function restFace(c: Cell, { level, hold, learned, learnedUnits, heat, rings }: FaceView): KeyFace {
  const layer = heldLayerCode(level);
  // Auf einer Ebene mit Haltetaste gilt je Taste das eine Zeichen, das sie dort trägt (gelernt, Ring und Wärme folgen ihm)
  const layerChar = isKey(c) && layer !== undefined ? c.layers?.[layer] : undefined;
  // Der Name auf der gezeigten Ebene (`layerNames`, wie mit Verbindung), sonst der der Grundebene. Die Taste, die das Kind fürs nächste Zeichen hält,
  // behält ihren Namen der Grundebene: Unter diesem Namen hat es sie gedrückt.
  const name = layer !== undefined && !hold ? (c.layerNames?.[layer] ?? c.label) : c.label;
  const altGrLearned = isKey(c) && c.altGr !== undefined && !!learned?.has(c.altGr);
  // Trägt die Taste auf der gezeigten Ebene ein tippbares Zeichen? Ohne eines ist sie eine benannte Taste (grau), auch die Rücktaste, auf deren Platz
  // nur mit Umschalt ein Zeichen liegt
  const written = !isKey(c) ? undefined : level === 'shift' ? c.shift : level === 'altGr' ? c.altGr : undefined;
  const named = !isKey(c) || (layer !== undefined ? layerChar === undefined && name !== undefined : c.base === '' && written === undefined);
  if (!isKey(c) || named) {
    // In Ruhe trägt auch eine benannte Taste die Siegel und die Wärme dessen, was auf ihrem Platz liegt (`!` auf der Rücktaste)
    const own = isKey(c) && layer === undefined ? c : undefined;
    const warm = heat && own && level === 'base' ? heatTone(heat, [own.shift, own.altGr].find((k) => k !== undefined && k in heat)) : undefined;
    const mark = own && level === 'base' ? labelFor(own, level).shift : undefined;
    const seal = shiftSeal(c.code, rings) ?? (own ? sealFor(baseUnits(own), rings) : undefined);
    // die Haltetaste der gezeigten Ebene liegt unter dem Finger (wie mit Verbindung): Dort lässt sich nichts einrasten
    const locks = layer !== undefined && c.code !== layer && c.layerLocks?.includes(layer) === true;
    return {
      kind: 'name',
      main: name ?? '',
      ...(mark !== undefined && { shift: mark }),
      tone: warm ?? decoTone(c.code, learnedUnits),
      bump: hasBump(c),
      ...(seal && { seal }),
      ...(locks && { lock: 'open' as const }),
      active: false,
      hold,
    };
  }
  // Eine Taste leuchtet auch, wenn nur ihr Umschaltzeichen (`!` auf der 1) oder ihr Alt-Gr-Zeichen (`@` auf dem Q) gelernt ist; Großbuchstaben zählen für die Umschalttaste
  const lit =
    layer !== undefined
      ? layerChar !== undefined && isLearned([layerChar], learned)
      : c.code === 'Space' || altGrLearned || isLearned([c.base, ...(c.shift !== undefined && !/^[A-ZÄÖÜ]$/.test(c.shift) ? [c.shift] : [])], learned);
  let tone: Tone = lit ? 'learned' : 'off';
  if (heat) {
    // In Ruhe hängen Zeichen mit Umschalttaste oder Alt Gr an ihrer Taste: Farbe des Grundzeichens, sonst des Umschaltzeichens (`!` auf der 1),
    // sonst des Alt-Gr-Zeichens. Bei gehaltener Ebene zählt nur das Zeichen, das die Taste dann tippt (Großbuchstaben haben keine Farbe).
    const char = layer !== undefined ? layerChar : level === 'base' ? [c.base, c.shift, c.altGr].find((k) => k !== undefined && k in heat) : level === 'shift' ? c.shift : c.altGr;
    tone = (c.code === 'Space' ? undefined : heatTone(heat, char)) ?? 'off';
  }
  const seal = sealFor(layer !== undefined ? [layerChar] : baseUnits(c), rings);
  const text = labelFor(c, level);
  return {
    kind: text.main === '' ? 'off' : 'char',
    main: text.main,
    ...(text.shift !== undefined && { shift: text.shift }),
    // das Alt-Gr-Zeichen steht klein unten rechts, sobald es gelernt ist
    ...(altGrLearned && text.altGr !== undefined && { altGr: text.altGr }),
    tone,
    ...(!heat && { finger: c.finger }),
    bump: hasBump(c),
    ...(seal && { seal }),
    active: false,
    hold,
  };
}

/** Mit Verbindung: die Taste zeigt, was sie jetzt schreibt oder tut (Zeichen groß, Namen klein, „aus“ leer); Farbe und „gelernt“ folgen dem Zeichen */
function liveFace(c: Cell, { hold, learned, learnedUnits, rings }: FaceView, shown: PlaceLabel): KeyFace {
  const { kind, text } = shown;
  // Ohne Aufschrift heißt nur die Leertaste so: Sie schreibt ein Leerzeichen, ist also keine Taste ohne Zeichen
  const named = kind === 'name' && text !== '';
  const coloured = kind !== 'off' && !named && (isKey(c) || kind === 'char');
  const lit = kind !== 'char' || isLearned([text, text.toLowerCase()], learned);
  // Was durchlässig von der Grundebene kommt, trägt alle Siegel der Taste; auf einer anderen Ebene nur das des Zeichens dort
  const units = isKey(c) && !shown.onLayer ? baseUnits(c) : kind === 'char' ? [text] : [];
  const seal = shiftSeal(c.code, rings) ?? sealFor(units, rings);
  // die gehaltene Taste der Ebene liegt unter dem Finger: Dort lässt sich nichts einrasten
  const lock = shown.active && shown.locked ? ('closed' as const) : shown.lockKey && !shown.active ? ('open' as const) : undefined;
  return {
    kind,
    main: text,
    tone: kind === 'off' ? 'off' : coloured ? (lit ? 'learned' : 'off') : decoTone(c.code, learnedUnits),
    ...(coloured && { finger: shown.finger }),
    bump: hasBump(c),
    ...(seal && { seal }),
    ...(lock && { lock }),
    active: shown.active,
    hold: hold && !shown.active, // ist die Ebene schon da, ist nichts mehr zu halten
  };
}

export const keyFace = (cell: Cell, view: FaceView): KeyFace => (view.shown ? liveFace(cell, view, view.shown) : restFace(cell, view));
