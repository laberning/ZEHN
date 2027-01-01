// Tastaturen als Daten (ADR-0009): Form (Tasten, Finger) und Belegung (Zeichen) getrennt, zusammengesetzt zu einer `KeyboardLayout`,
// die ausdrücklich hineingereicht wird. Dazu die Lerneinheiten, die für alle Tastaturen gleich sind.

import type { LayerLock } from './layerLock.ts';

export type Finger =
  | 'lPinky'
  | 'lRing'
  | 'lMiddle'
  | 'lIndex'
  | 'thumb'
  | 'lThumb'
  | 'rThumb'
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
  /** Zeichen auf den Ebenen mit Haltetaste (Kennung der Ebene → Zeichen); nur Tastaturen mit Ebenen */
  layers?: Readonly<Record<string, string>>;
  /** Was die Taste auf einer Ebene mit Haltetaste zeigt: ein Name oder auch ihr Zeichen dort (Kennung der Ebene → Text); durchlässige und leere Tasten fehlen */
  layerNames?: Readonly<Record<string, string>>;
  /** Die Ebenen (Kennung der Ebene), auf denen diese Taste ihre Ebene einrastet (`layerNames` nennt dort ihr Wort; das Bild setzt ein kleines offenes Schloss dazu) */
  layerLocks?: readonly string[];
  /** Freier Platz (nur Tastaturen mit freier Form) */
  at?: Place;
  /** Beschriftung einer Taste ohne Zeichen auf der Grundebene (Rücktaste, Pfeile) */
  label?: string;
}

export const FINGER_LABELS: Record<Finger, string> = {
  lPinky: 'linker kleiner Finger',
  lRing: 'linker Ringfinger',
  lMiddle: 'linker Mittelfinger',
  lIndex: 'linker Zeigefinger',
  thumb: 'Daumen',
  lThumb: 'linker Daumen',
  rThumb: 'rechter Daumen',
  rIndex: 'rechter Zeigefinger',
  rMiddle: 'rechter Mittelfinger',
  rRing: 'rechter Ringfinger',
  rPinky: 'rechter kleiner Finger',
};

/** Die Daumen gehören zu keiner Hand im Sinne der Auswertung (die Leertaste liegt auf beiden Seiten); `lThumb` und `rThumb` nennen nur die Seite für Sätze */
export function handOf(finger: Finger): Hand | 'both' {
  if (finger === 'thumb' || finger === 'lThumb' || finger === 'rThumb') return 'both';
  return finger.startsWith('l') ? 'left' : 'right';
}

/** Derselbe Finger der anderen Hand (linker kleiner Finger und rechter kleiner Finger …); `thumb` hat keinen Spiegel */
export function mirrorFinger(finger: Finger): Finger | null {
  if (finger === 'thumb') return null;
  if (finger === 'lThumb') return 'rThumb';
  if (finger === 'rThumb') return 'lThumb';
  return (finger.startsWith('l') ? `r${finger.slice(1)}` : `l${finger.slice(1)}`) as Finger;
}

// ---------- Tastatur = Form + Belegung (ADR-0009) ----------

/** Ein freier Platz in Spaltenabständen von links oben (ein Abstand = 1, die Taste ist `KEY_SIZE` breit): Ecke links oben, Drehung in Grad um die Mitte, Breite und Höhe in Tastenbreiten (fehlt: 1) */
export interface Place {
  x: number;
  y: number;
  rot?: number;
  h?: number;
  w?: number;
}

/** Eine Taste der Form: Platz (`KeyboardEvent.code`), Reihe, Finger, fühlbare Markierung. Welche Zeichen sie trägt, sagt die Belegung. */
export interface BoardKey {
  code: string;
  row: PhysicalKey['row'];
  finger: Finger;
  bump?: boolean;
  /** Freier Platz; nur bei Formen mit `shape` */
  at?: Place;
  /** Beschriftung, wenn die Taste auf der Grundebene kein Zeichen trägt */
  label?: string;
}

/** Eine Taste ohne Zeichen auf einer Form mit freien Plätzen (Tab, Strg, Umschalt …, auch die Haltetasten der Ebenen: ihr `code` ist der der Ebene) */
export interface Extra {
  code: string;
  /** Aufschrift im Bild (`⏎`, „Tab“) */
  label: string;
  /** Wie die Taste in Sätzen heißt („Enter“): ruht ein Finger auf ihr, nennt `homeKeyOf` diesen Namen */
  name: string;
  at: Place;
  /** Der Name der Taste je Ebene mit Haltetaste (Kennung der Ebene → Name); fehlt eine Ebene (durchlässige Taste), gilt `label` */
  layerNames?: Readonly<Record<string, string>>;
  /** Die Ebenen, auf denen die Taste ihre Ebene einrastet (wie `PhysicalKey.layerLocks`) */
  layerLocks?: readonly string[];
}

/** Breite einer Taste einer freien Form in Spaltenabständen */
export const KEY_SIZE = 0.93;

/** Freie Anordnung: Maße des Bildes in Spaltenabständen und die Tasten ohne Zeichen */
export interface Shape {
  width: number;
  height: number;
  extras: readonly Extra[];
  /** Zeichen des längsten Wortes ohne Trennstelle auf einer Taste ohne Zeichen (Beschriftungen und Namen der Ebenen); 0, wenn es keine gibt */
  nameWord?: number;
}

/** Die Form einer Tastatur: ihre Tasten und je Finger die Grundstellungstaste (als `code`); eine freie Form nennt dazu `shape` und den Platz jeder Taste */
export interface Board {
  keys: readonly BoardKey[];
  home: Readonly<Partial<Record<Finger, string>>>;
  shape?: Shape;
}

/** Eine Ebene mit Haltetaste und ihre Zeichen (Kennung des Platzes → Zeichen) */
export interface LayerChars {
  layer: Layer;
  chars: Readonly<Record<string, string>>;
  /** Was jede Taste auf dieser Ebene zeigt, Zeichen wie Name (Kennung des Platzes → Text); durchlässige und leere Tasten fehlen */
  names?: Readonly<Record<string, string>>;
  /** Die Plätze, deren Taste auf dieser Ebene ihre Ebene einrastet (Kennung des Platzes) */
  locks?: readonly string[];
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
  /** Welche Shift-Taste gedrückt werden muss: bei der normalen Tastatur immer die der Gegenhand, bei einer Belegung mit Griffen aus Daten die Taste, die der Griff nennt */
  shift?: Hand;
  altGr?: boolean;
  /** Welche Haltetaste (Ebene) zusätzlich gehalten wird; bei der normalen Tastatur leer */
  layer?: Layer;
}

export type KeyboardId = 'standard' | 'corne';

/** Eine Tastatur: Form und Belegung zusammengesetzt; wird überall ausdrücklich hineingereicht */
export interface KeyboardLayout {
  id: KeyboardId;
  keys: readonly PhysicalKey[];
  /** Wie wird dieses Zeichen getippt? `undefined`, wenn es nicht direkt tippbar ist. */
  keystrokeFor(char: string): Keystroke | undefined;
  isTypeable(char: string): boolean;
  /** Freie Anordnung der Tasten; fehlt sie, zeichnet die Oberfläche die Reihen der normalen Tastatur */
  shape?: Shape;
  /** Grundstellungstaste des Fingers (A S D F / J K L Ö, Daumen: Leertaste) – wohin er nach jedem Griff zurückkehrt; das Zeichen der Taste, bei einer Taste ohne Zeichen (Enter) ihr Name */
  homeKeyOf(finger: Finger): string;
  /**
   * Zusatztasten zum Wählen von Antworten auf einer Tastatur mit Ebenen: die Zeichen der Grundebene auf den Plätzen von ↑ und ↓ der Pfeil-Ebene
   * (Kleinbuchstaben); fehlt bei einer Tastatur ohne Ebenen
   */
  choiceKeys?: ChoiceKeys;
  /** Ebenen, die sich einrasten lassen (Tastaturen mit Ebenen, aus den Daten der Belegung); fehlt bei einer Tastatur ohne einrastbare Ebenen */
  locks?: readonly LayerLock[];
}

/** Die Zeichen der Grundebene, mit denen man Antworten bewegt: `up` hoch, `down` runter */
export interface ChoiceKeys {
  up: string;
  down: string;
}

/** Ein Griff, wie ihn die Daten einer Belegung nennen: der Platz der Taste (`code`), mit der Umschalttaste dieser Hand (die Daten wählen sie), auf der Ebene, deren Haltetaste diesen `code` hat (fehlt: Grundebene) */
export interface GripSpec {
  code: string;
  shift?: Hand;
  layer?: string;
}

/** Was eine Tastatur mit Ebenen über Form und Belegung hinaus hat: die Ebenen mit ihren Zeichen, die Griffe (Zeichen → Griff, aus den Daten der Belegung), Zusatztasten und einrastbare Ebenen */
export interface LayerExtras {
  layers: readonly LayerChars[];
  grips: ReadonlyMap<string, GripSpec>;
  choiceKeys?: ChoiceKeys;
  locks?: readonly LayerLock[];
}

/** Was die Ebenen über eine Taste sagen, ob mit Zeichen oder ohne: je Ebene, was sie zeigt, und wo sie ihre Ebene einrastet */
function onLayers(layers: readonly LayerChars[], code: string): Pick<PhysicalKey, 'layerNames' | 'layerLocks'> {
  const names = Object.fromEntries(layers.flatMap((l) => (l.names?.[code] === undefined ? [] : [[l.layer.code, l.names[code]!] as const])));
  const locks = layers.filter((l) => l.locks?.includes(code)).map((l) => l.layer.code);
  return { ...(Object.keys(names).length ? { layerNames: names } : {}), ...(locks.length ? { layerLocks: locks } : {}) };
}

/**
 * Setzt Form und Belegung zusammen; jede Taste der Form braucht einen Eintrag in der Belegung. Eine Tastatur mit Ebenen nennt ihre Griffe selbst (`extras.grips`):
 * Dann gelten nur diese und keine Rechnung über Umschalt und Alt Gr. Was die Ebenen zeigen, steht danach an den Tasten und an den Tasten ohne Zeichen (`shape`).
 */
export function createLayout(id: KeyboardId, board: Board, charmap: Charmap, extras?: LayerExtras): KeyboardLayout {
  const { layers = [], grips, choiceKeys, locks = [] }: Partial<LayerExtras> = extras ?? {};
  const keys: PhysicalKey[] = board.keys.map((b) => {
    const chars = charmap[b.code];
    if (!chars) throw new Error(`createLayout(${id}): keine Belegung für ${b.code}`);
    const written = Object.fromEntries(layers.flatMap((l) => (l.chars[b.code] === undefined ? [] : [[l.layer.code, l.chars[b.code]!] as const])));
    return { ...b, ...chars, ...(Object.keys(written).length ? { layers: written } : {}), ...onLayers(layers, b.code) };
  });
  const shape = board.shape && { ...board.shape, extras: board.shape.extras.map((x) => ({ ...x, ...onLayers(layers, x.code) })) };
  const byCode = new Map(keys.map((k) => [k.code, k]));
  const byChar = new Map<string, Keystroke>();
  for (const [char, grip] of grips ?? []) {
    const key = byCode.get(grip.code);
    if (!key) throw new Error(`createLayout(${id}): der Griff für „${char}“ nennt die Taste ${grip.code}, die es nicht gibt`);
    const layer = grip.layer === undefined ? undefined : layers.find((l) => l.layer.code === grip.layer)?.layer;
    if (grip.layer !== undefined && !layer) throw new Error(`createLayout(${id}): der Griff für „${char}“ nennt die Ebene ${grip.layer}, die es nicht gibt`);
    byChar.set(char, { key, ...(grip.shift ? { shift: grip.shift } : {}), ...(layer ? { layer } : {}) });
  }
  for (const key of grips ? [] : keys) {
    if (!key.dead && key.base) byChar.set(key.base, { key });
    if (key.shift && !key.dead) {
      const hand = handOf(key.finger);
      byChar.set(key.shift, { key, shift: hand === 'left' ? 'right' : 'left' });
    }
    if (key.altGr) byChar.set(key.altGr, { key, altGr: true });
  }
  const home = (finger: Finger): string => {
    const code = board.home[finger];
    const key = code === undefined ? undefined : byCode.get(code);
    // Eine Grundstellungstaste ohne Zeichen (etwa Enter auf dem rechten Daumen) nennt ihren Namen
    const extra = code === undefined ? undefined : board.shape?.extras.find((e) => e.code === code);
    if (!key && !extra) throw new Error(`createLayout(${id}): Grundstellungstaste für ${finger} fehlt`);
    return key ? key.base : extra!.name;
  };
  return {
    id,
    keys,
    ...(shape ? { shape } : {}),
    keystrokeFor: (char) => byChar.get(char),
    isTypeable: (char) => byChar.has(char),
    homeKeyOf: home,
    ...(choiceKeys ? { choiceKeys } : {}),
    ...(locks.length ? { locks } : {}),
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

/** Die Umschalttaste jeder Hand als Taste (`KeyboardEvent.code`) */
export const SHIFT_CODE: Readonly<Record<Hand, string>> = { left: 'ShiftLeft', right: 'ShiftRight' };

/** Welche Hand hält diese Taste als Umschalttaste? `null` für jede andere Taste */
export const shiftHandOf = (code: string): Hand | null => (code === SHIFT_CODE.left ? 'left' : code === SHIFT_CODE.right ? 'right' : null);

/** Die Lerneinheit der Umschalttaste auf diesem Platz; `undefined` für jede andere Taste */
export function shiftUnitOf(code: string): string | undefined {
  const hand = shiftHandOf(code);
  return hand === null ? undefined : hand === 'left' ? SHIFT_LEFT : SHIFT_RIGHT;
}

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
