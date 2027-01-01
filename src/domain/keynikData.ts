// Eine gelesene Belegung des Projekts Keynik als Werte (ADR-0009): die Typen und die Griffe in die Daten (Ebene, Taste, was eine Taste ist und schreibt). Gelesen und geprüft
// werden die Dateien in `keynikReader.ts`; was davon das Spiel tippen lässt, sagt `keynikRules.ts`; wie eine Taste im Bild heißt, `keynikLabels.ts`. Hier wird nichts
// gelesen, geprüft oder gerechnet. Die Datei `<Belegung>.board.json` zählt die Tasten in einer einzigen Reihenfolge (Reihe für Reihe von oben, links von außen nach innen,
// rechts von innen nach außen); ein Tastenindex ist die Stelle in `keys`, derselbe Index wie in `typing` der Tasten-Datei und in `{"key": n}` am Emulator.

import type { Hand } from './keyboard.ts';
import type { LayoutIdentity } from './keyboardState.ts';

// ---------- Die Tastatur (Tastatur-Datei) ----------

/** Die Finger der Tastatur-Datei; `thumb` sind die Daumentasten (sie dürfen in mehreren Reihen stehen) */
export const FINGER_NAMES = ['pinky', 'ring', 'middle', 'index', 'thumb'] as const;
export type FingerName = (typeof FINGER_NAMES)[number];

/** Eine Taste der Tastatur, wie die Datei sie beschreibt */
export interface KeynikKeyPlace {
  hand: Hand;
  /** Reihe von oben, von 0 */
  row: number;
  /** linke obere Ecke der ungedrehten Taste, in Tastenbreiten */
  x: number;
  y: number;
  /** Drehung in Grad im Uhrzeigersinn um die Mitte der Taste */
  rotation: number;
  width: number;
  height: number;
  finger: FingerName;
  /** ruht dort ein Finger */
  resting: boolean;
}

/** Die Tastatur, wie ihre Datei sie beschreibt (nur, was ZEHN liest) */
export interface KeynikKeyboard {
  /** Kennung aus dem Ausweis der Belegung (ein Arbeitsname) */
  id: string;
  /** Name für Menschen aus dem Ausweis (`keyboard.name`) */
  name: string;
  /** Kennung am USB (`keyboard.usb`); `null`, wenn die Tastatur nicht über USB hängt. Daran filtert WebHID die Auswahl */
  usb: { vendorId: number; productId: number } | null;
  /** Breite und Höhe der ganzen Tastatur in Tastenbreiten, gedrehte Tasten samt Ecken */
  size: readonly [width: number, height: number];
  /** Alle Tasten in der einen Reihenfolge der Dateien; der Index einer Taste ist ihr Platz in jeder Ebene */
  keys: readonly KeynikKeyPlace[];
}

// ---------- Die Belegung (Tasten-Datei) ----------

/** Die Beschriftung einer Taste, in der Sprache der Familie (`legend`): `tap` die Hauptzeile, `name` wie sie in Sätzen heißt */
export interface KeynikLegend {
  tap: string;
  name: string;
}

/** Ein Schritt, den die Tastatur dem Rechner schickt: `code` ist ein `KeyboardEvent.code` (`null`: die Spezifikation hat keinen) */
export interface KeynikStep {
  code: string | null;
  modifiers: readonly string[];
}

/** Was eine Taste am Rechner auslöst (ein Eintrag der Tasten-Datei unter `keys`, `chars` oder `layer_send`) */
export interface KeynikEntry {
  /** was der Rechner nach allen Schritten bekommen hat; `null`, wenn nichts oder solange eine Tottaste wartet */
  text: string | null;
  steps: readonly KeynikStep[];
  hold: readonly string[];
  one_shot: readonly string[];
  /** durchlässig: auf dieser Ebene gilt die Taste der Grundebene */
  transparent: boolean;
}

/** Ein Eintrag unter `keys` oder `chars`: dazu die Beschriftung (die Einträge unter `layer_send` ändern nur, was die Taste auf einer Ebene sendet, und haben keine) */
export interface KeynikLabelled extends KeynikEntry {
  legend: KeynikLegend;
}

/**
 * Ein Griff, ein Zeichen zu tippen (`typing` der Tasten-Datei): Ebene, Taste (Index in der Tastatur), mit Shift, Tottaste, Systeme, was am Rechner eingeschaltet sein
 * muss, die Kette der Tasten, die man nacheinander hält, um auf die Ebene zu kommen (`layer_keys`, Tastenindizes; auf der Grundebene leer), und alle Tasten des
 * Griffs in der Reihenfolge, in der man sie drückt (`press`: die Umschalttaste, wenn der Griff Shift hat, dann die Ebenentasten, zuletzt die Taste selbst)
 */
export interface KeynikGrip {
  layer: string;
  key: number;
  shift: boolean;
  dead: boolean;
  os: readonly string[];
  needs: readonly string[];
  layerKeys: readonly number[];
  /** alle Tasten des Griffs in Druckreihenfolge (Tastenindizes); bei `shift` ist die erste die Umschalttaste, die der Griff verlangt, die letzte ist `key` */
  press: readonly number[];
  /** Tasten, die zusammen gedrückt werden müssen (`together`); fehlt: eine Taste allein (`null` in der Datei liest der Leser als fehlend). Ein Griff mit Wert ist unbrauchbar, das Spiel kennt kein gleichzeitiges Drücken mehrerer Tasten */
  together?: unknown;
}

/**
 * Eine Ebene (Datei der Tastatur): Bezeichner, Nummer in der Firmware (das Bit der Ebene: eindeutig, nicht lückenlos, nie ein Listenindex; unter den aktiven Ebenen gewinnt
 * die höchste), Stelle in der Reihenfolge des Layouts (`order`, 0 die Grundebene; die Reihenfolge der Liste), deutscher Titel, `when` (Ebenen, bei deren gemeinsamem Halten
 * diese Ebene von selbst an ist; leer bei den meisten, die Tasten-Datei nennt es) und der Name jeder Taste, nach Tastenindex
 */
export interface KeynikLayer {
  id: string;
  number: number;
  order: number;
  title: string;
  when: readonly string[];
  tokens: readonly string[];
}

/** Eine Taste, die eine Ebene hält (`hold`) oder einrastet und löst (`lock`) */
export interface KeynikLayerKey {
  action: 'hold' | 'lock';
  layer: string;
  legend: KeynikLegend;
}

/** Was ein Name auf einer Ebene ist, wie die Tasten-Datei ihn nachschlägt */
export type KeynikKey =
  /** ein Zeichen (unter `chars`) */
  | { kind: 'char'; token: string }
  /** eine benannte Taste der Familie (unter `keys`) */
  | { kind: 'named'; token: string }
  /** durchlässig: es gilt die nächsttiefere aktive Ebene */
  | { kind: 'transparent'; token: string }
  /** sendet nichts und merkt nichts */
  | { kind: 'off'; token: string }
  | { kind: 'hold'; token: string; layer: string }
  | { kind: 'lock'; token: string; layer: string };

/** Die gelesene Belegung samt Tastatur: alles, was die drei Dateien sagen und ZEHN braucht */
export interface KeynikData {
  /** Kennung der Belegung (`layout.id`), zugleich der Name ihrer Dateien */
  id: string;
  name: string;
  /** Der Ausweis der Firmware (`this_layout`) */
  identity: LayoutIdentity;
  /** Die Tastatur, die die Belegung belegt; für jede Belegung derselben Tastatur derselbe Wert */
  keyboard: KeynikKeyboard;
  /** Betriebssysteme, für die die Belegung gilt (`os` der Tasten-Datei) */
  systems: readonly string[];
  /** Kennung der Grundebene (`order` 0) */
  base: string;
  /** Alle Ebenen in der Reihenfolge des Layouts (`order`; die Nummern der Firmware können Lücken haben) */
  layers: readonly KeynikLayer[];
  layerKeys: Readonly<Record<string, KeynikLayerKey>>;
  /**
   * Zweimal Tippen rastet ein (`double_tap_lock`, fehlt es: `false`): Jede Haltetaste rastet ihre Ebene durch zweimal Tippen ein und löst sie durch einmal Tippen;
   * eine Ebene mit `when` löst die Haltetaste jeder dort genannten Ebene, und höchstens eine Ebene ist eingerastet. Sonst rasten nur die Einrast-Tasten (`lock`) ein
   */
  doubleTapLock: boolean;
  /** Die Tasten-Datei: benannte Tasten, Zeichen, Abweichungen je Ebene */
  keys: Readonly<Record<string, KeynikLabelled>>;
  chars: Readonly<Record<string, KeynikLabelled>>;
  layerSend: Readonly<Record<string, Readonly<Record<string, KeynikEntry>>>>;
  /** Ergebnis mit Shift je Ebene und Name (`null`: Shift ändert nichts) */
  shifted: Readonly<Record<string, Readonly<Record<string, string | null>>>>;
  /** Alle Griffe je Zeichen, die besten zuerst (kürzester Griff zuerst, unter gleich kurzen nach `order` der Ebenen) */
  typing: Readonly<Record<string, readonly KeynikGrip[]>>;
}

// ---------- Griffe in die Daten ----------

/** Die Ebene mit diesem Bezeichner, oder ein Fehler mit klarer Meldung */
export function layerOf(layout: KeynikData, id: string): KeynikLayer {
  const found = layout.layers.find((l) => l.id === id);
  if (!found) throw new Error(`Belegung: die Ebene „${id}“ fehlt`);
  return found;
}

/** Die Grundebene (`order` 0) */
export const baseLayerOf = (data: KeynikData): KeynikLayer => layerOf(data, data.base);

/** Was ein Name auf einer Ebene ist (Ebenentaste, durchlässig, ohne Funktion, benannte Taste oder Zeichen) und welcher Eintrag der Tasten-Datei zu ihm gehört */
export function keyOn(data: KeynikData, layerId: string, token: string): KeynikKey | undefined {
  const layerKey = data.layerKeys[token];
  if (layerKey) return { kind: layerKey.action, token, layer: layerKey.layer };
  const entry = entryOn(data, layerId, token);
  if (!entry) return undefined;
  if (entry.transparent) return { kind: 'transparent', token };
  // `steps: []` mit `transparent: false` heißt: Die Taste sendet nichts (`off`) oder merkt nur einen Umschalter
  if (entry.steps.length === 0 && entry.hold.length === 0 && entry.one_shot.length === 0) return { kind: 'off', token };
  return { kind: token in data.keys ? 'named' : 'char', token };
}

/** Der Eintrag der Tasten-Datei: erst `layer_send` der Ebene, dann `keys`, dann `chars` */
export const entryOn = (data: KeynikData, layerId: string, token: string): KeynikEntry | undefined => data.layerSend[layerId]?.[token] ?? data.keys[token] ?? data.chars[token];

/** Die Taste mit diesem Index auf der Ebene */
export function keyAt(data: KeynikData, layer: KeynikLayer, index: number): KeynikKey {
  const token = layer.tokens[index]!;
  const key = keyOn(data, layer.id, token);
  if (!key) throw new Error(`Keynik: Ebene ${layer.id}, Taste ${index}: „${token}“ kennt die Tasten-Datei nicht (weder Ebenentaste noch Eintrag unter layer_send, keys oder chars)`);
  return key;
}

/** Ein Zeichen, das das Spiel tippen lässt: kein Steuerzeichen (Enter und Tab schreiben `\n` und `\t`, das Spiel kennt sie als Tasten, nicht als Zeichen) */
export const isPrintable = (c: string): boolean => /^\P{C}$/u.test(c);

/**
 * Die Zeichen, die die Taste an diesem Platz auf der Ebene schreibt, ohne und mit Shift (`text` ihres Eintrags und `shifted` der Ebene); `null`, wo sie kein druckbares
 * Zeichen schreibt (Ebenentaste, durchlässig, ohne Funktion, benannte Taste wie Pfeil oder Tab, wartende Tottaste)
 */
export function writesAt(data: KeynikData, layer: KeynikLayer, index: number): { plain: string | null; shift: string | null } {
  const key = keyAt(data, layer, index);
  if (key.kind !== 'char' && key.kind !== 'named') return { plain: null, shift: null };
  const printable = (c: string | null | undefined): string | null => (c !== null && c !== undefined && isPrintable(c) ? c : null);
  return { plain: printable(entryOn(data, layer.id, key.token)!.text), shift: printable(data.shifted[layer.id]?.[key.token]) };
}

/**
 * Die Ebenen, die gelten, wenn `active` sie nennt: von oben (höchste Nummer) nach unten, die Grundebene gilt immer und steht zuletzt. Wie die Firmware: Eine durchlässige
 * Taste gibt an die nächsttiefere Ebene weiter.
 */
export function layerStack(data: KeynikData, active: (layer: KeynikLayer) => boolean): readonly KeynikLayer[] {
  const on = data.layers.filter((l) => l.id !== data.base && active(l));
  return [...on.sort((a, b) => b.number - a.number), baseLayerOf(data)];
}
