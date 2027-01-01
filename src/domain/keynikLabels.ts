// Wie ZEHN eine Keynik-Belegung zeigt (ADR-0009): nur Darstellung. Die Beschriftung selbst (Wörter, Sprache) liefern die Daten (`legend`); hier steht, was nur ZEHN
// weiß und die Dateien nicht sagen: die wenigen Symbole statt Wörter (`SYMBOL_LABELS`), die Umbruchstelle nach „+“
// (`PLUS_BREAK`) und die eine Zuordnung `LAYER_PLACES`: der Platzname jeder Ebene mit Haltetaste. Sie wird beim Bauen gegen die Daten geprüft.

import { keyAt, writesAt, type KeynikData, type KeynikEntry, type KeynikKey, type KeynikLayer } from './keynikData.ts';

// ---------- Was ZEHN selbst festlegt ----------

/**
 * Die Beschriftung einer Taste im Bild kommt aus `legend` der Daten (`tap`; Titel der Ebene bei Ebenentasten, in der Sprache der Familie). Nur wo ZEHN bewusst ein
 * Symbol oder nichts will, steht es hier: **die eine Ausnahme der Beschriftung**. Grund: Die Tasten des Bildes sind klein, ein Zeichen ist auf einen Blick zu
 * lesen, wo das Wort der Daten die Taste füllt und den Umbruch bestimmt (`longestNameWord`). Die Leertaste trägt keine Aufschrift. Der Name einer Taste in Sätzen kommt unverändert aus `legend.name`.
 */
export const SYMBOL_LABELS: Readonly<Record<string, string>> = {
  ShiftLeft: '⇧',
  ShiftRight: '⇧',
  Space: '',
  Enter: '⏎',
  Backspace: '⟵',
};

/** Das Symbol der Ausnahme für diese Taste: gilt für eine Taste, deren einziger Schritt ohne Umschalter ein Code aus `SYMBOL_LABELS` ist (die Codes sind `KeyboardEvent.code`, nicht die Arbeitsnamen der Quelle); sonst `undefined` */
const symbolFor = (entry: KeynikEntry): string | undefined => {
  const [step, ...more] = entry.steps;
  return step && more.length === 0 && step.modifiers.length === 0 && step.code !== null ? SYMBOL_LABELS[step.code] : undefined;
};

/**
 * Was ZEHN mit einer Ebene der Daten verbindet, die Dateien aber nicht sagen: **die eine Zuordnung** (Ebenenbezeichner → Name des Platzes ihrer Haltetaste auf der
 * Grundebene); die Bezeichner der Ebenen sind Arbeitsnamen der Quelle. Die Dateien nennen die Ebenentasten, aber keinen Namen für ihren Platz; das Bild und die
 * Geschichte brauchen einen. Der Bau bricht mit klarer Meldung ab, wenn eine Ebene mit Haltetaste hier fehlt, und ein Test prüft, dass jede hier genannte Ebene in den Daten eine Haltetaste hat.
 */
export const LAYER_PLACES: Readonly<Record<string, string>> = {
  symbols: 'LayerSymbols',
  numbers: 'LayerNumbers',
  arrows: 'ThumbArrows',
};

/** Die Beschriftung einer Taste im Bild: `legend.tap` der Daten (bei Ebenentasten die ihrer `layer_keys`: Halte- und Einrast-Taste einer Ebene tragen dasselbe Wort „Zahlen“, die Einrast-Taste zusätzlich ein Schloss), außer die Ausnahme `SYMBOL_LABELS` (nach dem Code der Taste); `''` für Zeichen, durchlässige und leere Tasten */
export function keyLabel(layout: KeynikData, key: KeynikKey): string {
  switch (key.kind) {
    case 'named':
      return symbolFor(layout.keys[key.token]!) ?? layout.keys[key.token]!.legend.tap;
    case 'hold':
    case 'lock':
      return layout.layerKeys[key.token]!.legend.tap;
    default:
      return '';
  }
}

/** Wie eine Taste in Sätzen heißt („Zahlen“, einrastend „Zahlen einrasten“, „Enter“): `legend.name` der Daten; `''` für durchlässige und leere Tasten */
export function sentenceName(layout: KeynikData, key: KeynikKey): string {
  if (key.kind === 'hold' || key.kind === 'lock') return layout.layerKeys[key.token]!.legend.name;
  if (key.kind === 'transparent' || key.kind === 'off') return '';
  return (layout.keys[key.token] ?? layout.chars[key.token])!.legend.name;
}

// ---------- Was eine Taste auf einer Ebene zeigt ----------

/** Was eine Taste zeigt: ein Zeichen (`char`), einen Namen (Tab, Pfeil, Medien, Leertaste, Ebenentaste) oder nichts (`off`) */
export interface LayerFace {
  kind: 'char' | 'name' | 'off';
  text: string;
  /** Nur bei Ebenentasten: was sie mit welcher Ebene tut (halten oder einrasten) */
  layerKey?: { action: 'hold' | 'lock'; layer: string };
}

/**
 * **Die eine Antwort** auf „Was zeigt die Taste an diesem Platz auf dieser Ebene, ohne oder mit Shift?“, für das Bild mit und ohne Verbindung; `undefined`, wenn sie
 * durchlässig ist (dann gilt die nächsttiefere Ebene, `faceOn`). Schreibt die Taste ein Zeichen (`writesAt`), steht es da, gleich ob die Daten sie unter `chars` oder
 * unter `keys` führen; die Leertaste bleibt ein Name ohne Aufschrift. Eine Zeichentaste, die noch nichts schreibt (wartende Tottaste), zeigt ihr Kürzel.
 */
export function faceOf(data: KeynikData, layer: KeynikLayer, index: number, shift: boolean): LayerFace | undefined {
  const key = keyAt(data, layer, index);
  if (key.kind === 'transparent') return undefined;
  if (key.kind === 'off') return { kind: 'off', text: '' };
  if (key.kind === 'hold' || key.kind === 'lock') return { kind: 'name', text: keyLabel(data, key), layerKey: { action: key.kind, layer: key.layer } };
  const writes = writesAt(data, layer, index);
  const char = (shift ? writes.shift : null) ?? writes.plain;
  if (char !== null && char !== ' ') return { kind: 'char', text: char };
  return key.kind === 'char' ? { kind: 'char', text: key.token } : { kind: 'name', text: keyLabel(data, key) };
}

/** Was die Taste zeigt, wenn diese Ebenen aktiv sind (`layerStack`: oberste zuerst), und von welcher es kommt: die erste, auf der sie nicht durchlässig ist */
export function faceOn(data: KeynikData, stack: readonly KeynikLayer[], index: number, shift: boolean): { face: LayerFace; layer: KeynikLayer } | undefined {
  for (const layer of stack) {
    const face = faceOf(data, layer, index, shift);
    if (face) return { face, layer };
  }
  return undefined;
}

/**
 * Wo ein Tastenname umbrechen darf, außer nach Leerzeichen und Bindestrich: nach einem „+“ („Alt+Enter“). Grund: Die Daten schreiben Namen mit „+“ ohne Leerzeichen,
 * die Taste ist aber klein; ohne Trennstelle wäre das Wort neun statt vier und fünf Zeichen lang und zwänge die Schrift klein. Darstellung, deshalb hier und nicht in den Daten:
 * `longestNameWord` zählt die Teile, `KeyCap` setzt an dieser Stelle einen Umbruchvorschlag (`<wbr>`, im Text kein Zeichen).
 */
export const PLUS_BREAK = /(?<=\+)(?=.)/u;

/**
 * Zeichen des längsten Wortes ohne Trennstelle (nach Leerzeichen, Bindestrich und „+“ darf ein Name umbrechen, `PLUS_BREAK`), das auf einer Taste ohne Zeichen stehen
 * kann: die Beschriftungen und die Namen der Ebenentasten in allen Ebenen der Daten. Das Bild rechnet daraus, ab welcher Größe seiner Tasten
 * auch das längste Wort an der Mindestschrift in die Taste passt (`keyboard.css`, `--kb-name-unit`).
 */
export function longestNameWord(keynik: KeynikData): number {
  let longest = 0;
  for (const layer of keynik.layers) {
    for (let i = 0; i < layer.tokens.length; i++) {
      for (const word of keyLabel(keynik, keyAt(keynik, layer, i)).split(/(?<=-)|\s+/).flatMap((w) => w.split(PLUS_BREAK))) longest = Math.max(longest, [...word].length);
    }
  }
  return longest;
}
