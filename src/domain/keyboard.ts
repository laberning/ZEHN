// Tastaturen als Daten (ADR-0009): Form (Tasten, Finger) und Belegung (Zeichen) getrennt, zusammengesetzt zu einer `KeyboardLayout`,
// die ausdrücklich hineingereicht wird. Dazu die Lerneinheiten, die für alle Tastaturen gleich sind.

export type Finger =
  | 'lPinky'
  | 'lRing'
  | 'lMiddle'
  | 'lIndex'
  | 'thumb'
  | 'rIndex'
  | 'rMiddle'
  | 'rRing'
  | 'rPinky';

export type Hand = 'left' | 'right';

export interface PhysicalKey {
  /** KeyboardEvent.code */
  code: string;
  /** 0 = Zahlenreihe, 1 = obere Reihe, 2 = Grundreihe, 3 = untere Reihe, 4 = Leertaste */
  row: 0 | 1 | 2 | 3 | 4;
  base: string;
  shift?: string;
  altGr?: string;
  finger: Finger;
  /** Tasten mit fühlbarer Markierung (f, j) */
  bump?: boolean;
  /** Tottaste: erzeugt erst mit dem nächsten Zeichen eine Eingabe */
  dead?: boolean;
}

export const FINGER_LABELS: Record<Finger, string> = {
  lPinky: 'linker kleiner Finger',
  lRing: 'linker Ringfinger',
  lMiddle: 'linker Mittelfinger',
  lIndex: 'linker Zeigefinger',
  thumb: 'Daumen',
  rIndex: 'rechter Zeigefinger',
  rMiddle: 'rechter Mittelfinger',
  rRing: 'rechter Ringfinger',
  rPinky: 'rechter kleiner Finger',
};

export function handOf(finger: Finger): Hand | 'both' {
  if (finger === 'thumb') return 'both';
  return finger.startsWith('l') ? 'left' : 'right';
}

/** Derselbe Finger der anderen Hand (linker kleiner Finger und rechter kleiner Finger …); der Daumen hat keinen Spiegel */
export function mirrorFinger(finger: Finger): Finger | null {
  if (finger === 'thumb') return null;
  return (finger.startsWith('l') ? `r${finger.slice(1)}` : `l${finger.slice(1)}`) as Finger;
}

// ---------- Tastatur = Form + Belegung (ADR-0009) ----------

/** Eine Taste der Form: Platz (`KeyboardEvent.code`), Reihe, Finger, fühlbare Markierung. Welche Zeichen sie trägt, sagt die Belegung. */
export interface BoardKey {
  code: string;
  row: PhysicalKey['row'];
  finger: Finger;
  bump?: boolean;
}

/** Die Form einer Tastatur: ihre Tasten und je Finger die Grundstellungstaste (als `code`) */
export interface Board {
  keys: readonly BoardKey[];
  home: Readonly<Record<Finger, string>>;
}

/** Die Zeichen einer Taste in einer Belegung */
export interface KeyChars {
  base: string;
  shift?: string;
  altGr?: string;
  /** Tottaste: erzeugt erst mit dem nächsten Zeichen eine Eingabe */
  dead?: boolean;
}

/** Die Belegung: je Taste (`code`) ihre Zeichen */
export type Charmap = Readonly<Record<string, KeyChars>>;

/** Haltetaste einer Ebene (Tastaturen mit weniger Tasten): welche Taste, welcher Finger, wie sie heißt */
export interface Layer {
  code: string;
  finger: Finger;
  name: string;
}

export interface Keystroke {
  key: PhysicalKey;
  /** Welche Shift-Taste gedrückt werden muss (immer die der Gegenhand). */
  shift?: Hand;
  altGr?: boolean;
  /** Welche Haltetaste (Ebene) zusätzlich gehalten wird; bei der normalen Tastatur leer */
  layer?: Layer;
}

export type KeyboardId = 'standard';

/** Eine Tastatur: Form und Belegung zusammengesetzt; wird überall ausdrücklich hineingereicht */
export interface KeyboardLayout {
  id: KeyboardId;
  keys: readonly PhysicalKey[];
  /** Wie wird dieses Zeichen getippt? `undefined`, wenn es nicht direkt tippbar ist. */
  keystrokeFor(char: string): Keystroke | undefined;
  isTypeable(char: string): boolean;
  /** Grundstellungstaste des Fingers (A S D F / J K L Ö, Daumen: Leertaste) – wohin er nach jedem Griff zurückkehrt; das Zeichen der Taste */
  homeKeyOf(finger: Finger): string;
}

/** Setzt Form und Belegung zusammen; jede Taste der Form braucht einen Eintrag in der Belegung */
export function createLayout(id: KeyboardId, board: Board, charmap: Charmap): KeyboardLayout {
  const keys: PhysicalKey[] = board.keys.map((b) => {
    const chars = charmap[b.code];
    if (!chars) throw new Error(`createLayout(${id}): keine Belegung für ${b.code}`);
    return { ...b, ...chars };
  });
  const byCode = new Map(keys.map((k) => [k.code, k]));
  const byChar = new Map<string, Keystroke>();
  for (const key of keys) {
    if (!key.dead) byChar.set(key.base, { key });
    if (key.shift && !key.dead) {
      const hand = handOf(key.finger);
      byChar.set(key.shift, { key, shift: hand === 'left' ? 'right' : 'left' });
    }
    if (key.altGr) byChar.set(key.altGr, { key, altGr: true });
  }
  const home = (finger: Finger): string => {
    const key = byCode.get(board.home[finger]);
    if (!key) throw new Error(`createLayout(${id}): Grundstellungstaste ${board.home[finger]} fehlt`);
    return key.base;
  };
  return {
    id,
    keys,
    keystrokeFor: (char) => byChar.get(char),
    isTypeable: (char) => byChar.has(char),
    homeKeyOf: home,
  };
}

type Row = PhysicalKey['row'];
const b = (code: string, row: Row, finger: Finger, bump?: true): BoardKey => ({ code, row, finger, ...(bump ? { bump } : {}) });

/** Die Form der normalen Tastatur (ISO, deutsche Tastenanordnung) mit der Fingerzuordnung des Zehn-Finger-Systems */
export const BOARD_STANDARD: Board = {
  keys: [
    // Zahlenreihe
    b('Backquote', 0, 'lPinky'),
    b('Digit1', 0, 'lPinky'),
    b('Digit2', 0, 'lRing'),
    b('Digit3', 0, 'lMiddle'),
    b('Digit4', 0, 'lIndex'),
    b('Digit5', 0, 'lIndex'),
    b('Digit6', 0, 'rIndex'),
    b('Digit7', 0, 'rIndex'),
    b('Digit8', 0, 'rMiddle'),
    b('Digit9', 0, 'rRing'),
    b('Digit0', 0, 'rPinky'),
    b('Minus', 0, 'rPinky'),
    b('Equal', 0, 'rPinky'),
    // Obere Reihe
    b('KeyQ', 1, 'lPinky'),
    b('KeyW', 1, 'lRing'),
    b('KeyE', 1, 'lMiddle'),
    b('KeyR', 1, 'lIndex'),
    b('KeyT', 1, 'lIndex'),
    b('KeyY', 1, 'rIndex'),
    b('KeyU', 1, 'rIndex'),
    b('KeyI', 1, 'rMiddle'),
    b('KeyO', 1, 'rRing'),
    b('KeyP', 1, 'rPinky'),
    b('BracketLeft', 1, 'rPinky'),
    b('BracketRight', 1, 'rPinky'),
    // Grundreihe
    b('KeyA', 2, 'lPinky'),
    b('KeyS', 2, 'lRing'),
    b('KeyD', 2, 'lMiddle'),
    b('KeyF', 2, 'lIndex', true),
    b('KeyG', 2, 'lIndex'),
    b('KeyH', 2, 'rIndex'),
    b('KeyJ', 2, 'rIndex', true),
    b('KeyK', 2, 'rMiddle'),
    b('KeyL', 2, 'rRing'),
    b('Semicolon', 2, 'rPinky'),
    b('Quote', 2, 'rPinky'),
    b('Backslash', 2, 'rPinky'),
    // Untere Reihe
    b('IntlBackslash', 3, 'lPinky'),
    b('KeyZ', 3, 'lPinky'),
    b('KeyX', 3, 'lRing'),
    b('KeyC', 3, 'lMiddle'),
    b('KeyV', 3, 'lIndex'),
    b('KeyB', 3, 'lIndex'),
    b('KeyN', 3, 'rIndex'),
    b('KeyM', 3, 'rIndex'),
    b('Comma', 3, 'rMiddle'),
    b('Period', 3, 'rRing'),
    b('Slash', 3, 'rPinky'),
    // Leertaste
    b('Space', 4, 'thumb'),
  ],
  home: {
    lPinky: 'KeyA',
    lRing: 'KeyS',
    lMiddle: 'KeyD',
    lIndex: 'KeyF',
    thumb: 'Space',
    rIndex: 'KeyJ',
    rMiddle: 'KeyK',
    rRing: 'KeyL',
    rPinky: 'Semicolon',
  },
};

/** Die deutsche Belegung (DIN 2137 T1, wie unter Windows/macOS üblich) */
export const GERMAN: Charmap = {
  Backquote: { base: '^', shift: '°', dead: true },
  Digit1: { base: '1', shift: '!' },
  Digit2: { base: '2', shift: '"', altGr: '²' },
  Digit3: { base: '3', shift: '§', altGr: '³' },
  Digit4: { base: '4', shift: '$' },
  Digit5: { base: '5', shift: '%' },
  Digit6: { base: '6', shift: '&' },
  Digit7: { base: '7', shift: '/', altGr: '{' },
  Digit8: { base: '8', shift: '(', altGr: '[' },
  Digit9: { base: '9', shift: ')', altGr: ']' },
  Digit0: { base: '0', shift: '=', altGr: '}' },
  Minus: { base: 'ß', shift: '?', altGr: '\\' },
  Equal: { base: '´', shift: '`', dead: true },
  KeyQ: { base: 'q', shift: 'Q', altGr: '@' },
  KeyW: { base: 'w', shift: 'W' },
  KeyE: { base: 'e', shift: 'E', altGr: '€' },
  KeyR: { base: 'r', shift: 'R' },
  KeyT: { base: 't', shift: 'T' },
  KeyY: { base: 'z', shift: 'Z' },
  KeyU: { base: 'u', shift: 'U' },
  KeyI: { base: 'i', shift: 'I' },
  KeyO: { base: 'o', shift: 'O' },
  KeyP: { base: 'p', shift: 'P' },
  BracketLeft: { base: 'ü', shift: 'Ü' },
  BracketRight: { base: '+', shift: '*', altGr: '~' },
  KeyA: { base: 'a', shift: 'A' },
  KeyS: { base: 's', shift: 'S' },
  KeyD: { base: 'd', shift: 'D' },
  KeyF: { base: 'f', shift: 'F' },
  KeyG: { base: 'g', shift: 'G' },
  KeyH: { base: 'h', shift: 'H' },
  KeyJ: { base: 'j', shift: 'J' },
  KeyK: { base: 'k', shift: 'K' },
  KeyL: { base: 'l', shift: 'L' },
  Semicolon: { base: 'ö', shift: 'Ö' },
  Quote: { base: 'ä', shift: 'Ä' },
  Backslash: { base: '#', shift: "'" },
  IntlBackslash: { base: '<', shift: '>', altGr: '|' },
  KeyZ: { base: 'y', shift: 'Y' },
  KeyX: { base: 'x', shift: 'X' },
  KeyC: { base: 'c', shift: 'C' },
  KeyV: { base: 'v', shift: 'V' },
  KeyB: { base: 'b', shift: 'B' },
  KeyN: { base: 'n', shift: 'N' },
  KeyM: { base: 'm', shift: 'M', altGr: 'µ' },
  Comma: { base: ',', shift: ';' },
  Period: { base: '.', shift: ':' },
  Slash: { base: '-', shift: '_' },
  Space: { base: ' ' },
};

/** Die normale Tastatur: ihre Form mit der deutschen Belegung */
export const STANDARD: KeyboardLayout = createLayout('standard', BOARD_STANDARD, GERMAN);

/** Alle eingebauten Tastaturen (ein Test prüft die Bedingung des Kurses an jeder) */
export const KEYBOARDS: readonly KeyboardLayout[] = [STANDARD];

// ---------- Lerneinheiten ----------
// Gezählt, gesiegelt und gewichtet wird eine Lerneinheit: Ein Großbuchstabe A–Z gehört zur Umschalttaste seiner Hand
// (die Hand, die ihn nicht tippt), die großen Umlaute Ä Ö Ü bilden zusammen eine Lerneinheit (alle drei mit der linken Umschalttaste),
// jedes andere Zeichen (Kleinbuchstaben, Satzzeichen, ß) ist seine eigene Lerneinheit.
// Der Kurs nennt weiter Zeichen; die Übersetzung steht nur hier. Kennungen im Tastenprofil: 'shift-left' = linke Umschalttaste
// (für Buchstaben der rechten Hand), 'shift-right' = rechte Umschalttaste (für Buchstaben der linken Hand),
// 'umlaute-gross' = die großen Umlaute Ä Ö Ü.

export const SHIFT_LEFT = 'shift-left';
export const SHIFT_RIGHT = 'shift-right';
/** Die großen Umlaute Ä Ö Ü als eine Lerneinheit (ein gemeinsames Siegel, Ring auf den drei Tasten) */
export const UMLAUTE_GROSS = 'umlaute-gross';

/** Ist das eine Umschalttaste als Lerneinheit? */
export const isShiftKey = (unit: string): boolean => unit === SHIFT_LEFT || unit === SHIFT_RIGHT;

/** Lerneinheit der Großschreibung: eine Umschalttaste (Großbuchstaben A–Z) oder die großen Umlaute */
export const isCapitalUnit = (unit: string): boolean => isShiftKey(unit) || unit === UMLAUTE_GROSS;

/** Großbuchstabe A–Z (Ä Ö Ü bilden die eigene Lerneinheit „Große Umlaute“) */
export const isCapitalLetter = (char: string): boolean => /^[A-Z]$/.test(char);

/** Großer Umlaut Ä Ö Ü */
export const isCapitalUmlaut = (char: string): boolean => /^[ÄÖÜ]$/.test(char);

/**
 * Lerneinheit eines Zeichens; eine Lerneinheit selbst bleibt unverändert. Die Hand eines Großbuchstabens liest sie aus `STANDARD`:
 * das ist die Regel, kein Rest, denn die Lerneinheiten sind für alle Tastaturen gleich (ADR-0009; ein Test verlangt von jeder Tastatur dieselben Hände).
 */
export function learnKey(char: string): string {
  if (isCapitalUmlaut(char)) return UMLAUTE_GROSS;
  if (!isCapitalLetter(char)) return char;
  return STANDARD.keystrokeFor(char)?.shift === 'left' ? SHIFT_LEFT : SHIFT_RIGHT;
}

/** Lerneinheiten dieser Zeichen: eindeutig, Reihenfolge des ersten Auftretens bleibt erhalten */
export const learnKeys = (chars: readonly string[]): string[] => [...new Set(chars.map(learnKey))];

/** Die Zeichen einer Lerneinheit unter den gegebenen Zeichen */
export const charsOf = (unit: string, chars: readonly string[]): string[] => chars.filter((c) => learnKey(c) === unit);
