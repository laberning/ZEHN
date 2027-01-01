// Die geteilte Keynik-Tastatur (ADR-0009): versetzte Spalten und Daumentasten, Tastenzahl und Lage aus den Daten. Zahlen und Sonderzeichen liegen auf Ebenen, die eine
// Haltetaste öffnet. Der Browser sieht die Ebenentasten nicht: Die Tastatur verarbeitet sie selbst und sendet nur das fertige Zeichen,
// manchmal mit einem Umschalt oder Alt Gr, das die Firmware dazu schickt. Deshalb heißt ein Platz nach dem Code, den er auf der Grundebene sendet,
// und die Taste eines Zeichens wird aus dem Zeichen bestimmt, nicht aus dem Code des Ereignisses.
// Was auf welcher Taste liegt, wo die Tasten sitzen, welcher Finger sie drückt, wo die Finger ruhen und wie jedes Zeichen getippt wird, steht nur in den Dateien der
// Belegung (Tastatur-Datei und Tasten-Datei des Projekts Keynik, Register: layoutRegistry.ts); hier steht nichts davon. `buildKeynik` setzt daraus Form und Belegung
// zusammen: Der Finger, die Ruhetaste und die Lage einer Taste stehen in ihrem Eintrag der Tastatur-Datei, die Griffe in `typing`, die Zeichen mit Shift in `shifted`,
// die Ebenentasten in `layer_keys`; der Platz einer Taste ist der Tastencode ihres ersten Schritts auf der Grundebene. Gebaut wird jede Belegung des Registers;
// `builtFor` wählt nach dem Ausweis der Tastatur.

import { LAYER_PLACES, faceOf, keyLabel, longestNameWord, sentenceName } from './keynikLabels.ts';
import { KEYNIK_LAYOUTS } from './layoutRegistry.ts';
import {
  createLayout,
  type Board,
  type BoardKey,
  type Charmap,
  type ChoiceKeys,
  type Extra,
  type Finger,
  type GripSpec,
  type KeyChars,
  type KeyboardLayout,
  type Layer,
  type LayerChars,
} from './keyboard.ts';
import { gripShiftHand, isUsable, lockableLayers } from './keynikRules.ts';
import type { KeyboardIdentity } from './keyboardState.ts';
import { baseLayerOf, entryOn, isPrintable, keyAt, layerOf, type FingerName, type KeynikData, type KeynikKeyPlace } from './keynikData.ts';

// ---------- Plätze ----------

/** Die Finger der Tastatur-Datei als Finger des Spiels: die Daumentasten sind die der Hand, die sie drückt */
const FINGER_OF: Readonly<Record<Exclude<FingerName, 'thumb'>, string>> = { pinky: 'Pinky', ring: 'Ring', middle: 'Middle', index: 'Index' };
const fingerOf = (key: Pick<KeynikKeyPlace, 'finger' | 'hand'>): Finger =>
  key.finger === 'thumb' ? (key.hand === 'left' ? 'lThumb' : 'rThumb') : (`${key.hand === 'left' ? 'l' : 'r'}${FINGER_OF[key.finger]}` as Finger);

/**
 * Ein Platz der Tastatur in der Reihenfolge der Daten (Tastenindex): der Code der Taste dort auf der Grundebene und ihr Finger. Steht ein Zeichen auf mehreren
 * Tasten der Grundebene (etwa ein zweites ß), heißt der erste Platz wie der Code, jeder weitere bekommt eine Nummer angehängt (`Minus#2`)
 */
export interface BuiltPlace {
  index: number;
  code: string;
  finger: Finger;
}

/**
 * Die Zusatztasten zum Wählen von Antworten: die Zeichen der Grundebene auf den Plätzen, auf denen eine Ebene mit Haltetaste (`held`) die Pfeiltasten ↑ und ↓ trägt
 * (ihr Tastencode ist `ArrowUp` und `ArrowDown`, ohne Umschalter); bei mehreren die erste nach `order`. Fehlen die Pfeiltasten oder schreibt einer der Plätze auf der
 * Grundebene kein Zeichen, gibt es keine.
 */
function choiceKeysOf(keynik: KeynikData, held: ReadonlyMap<string, Layer>): ChoiceKeys | undefined {
  const base = baseLayerOf(keynik);
  const found: Partial<Record<'up' | 'down', string>> = {};
  for (const layer of keynik.layers) {
    if (!held.has(layer.id)) continue;
    for (const [i, token] of layer.tokens.entries()) {
      if (keyAt(keynik, layer, i).kind !== 'named') continue;
      const [step] = entryOn(keynik, layer.id, token)?.steps ?? [];
      const dir = step?.modifiers.length === 0 ? ({ ArrowUp: 'up', ArrowDown: 'down' } as const)[step.code as 'ArrowUp' | 'ArrowDown'] : undefined;
      const under = faceOf(keynik, base, i, false);
      if (dir !== undefined && under?.kind === 'char') found[dir] ??= under.text.toLowerCase();
    }
  }
  return found.up && found.down ? { up: found.up, down: found.down } : undefined;
}

/** Der Platz einer Taste der Grundebene: der Tastencode des ersten Schritts (ohne Umschalter); `undefined` mit der Begründung, wenn sie keinen hat */
function placeCode(keynik: KeynikData, token: string): { code: string } | { problem: string } {
  const [step] = entryOn(keynik, keynik.base, token)?.steps ?? [];
  if (!step) return { problem: 'sendet nichts' };
  if (step.code === null) return { problem: 'hat keinen Tastencode' };
  if (step.modifiers.length) return { problem: `lässt sich nicht ohne ${step.modifiers.join(' und ')} tippen` };
  return { code: step.code };
}

/** Die Plätze in der Reihenfolge der Daten (Code auf der Grundebene, Finger) und die Haltetasten der Ebenen (Kennung der Ebene → Taste) */
function placesOf(keynik: KeynikData): { places: readonly BuiltPlace[]; layerAt: ReadonlyMap<string, Layer> } {
  const baseLayer = baseLayerOf(keynik);
  const places: BuiltPlace[] = [];
  const layerAt = new Map<string, Layer>();
  /** Wie viele Plätze diesen Code schon senden */
  const sent = new Map<string, number>();
  for (const [n, k] of keynik.keyboard.keys.entries()) {
    const key = keyAt(keynik, baseLayer, n);
    const where = `${baseLayer.title}, Taste ${n}`;
    const finger = fingerOf(k);
    let code: string;
    if (key.kind === 'char' || key.kind === 'named') {
      const placed = placeCode(keynik, key.token);
      if ('problem' in placed) throw new Error(`Belegung: „${key.token}“ ${placed.problem} (${where}); auf der Grundebene muss jede Taste einen Tastencode haben`);
      code = placed.code;
    } else if (key.kind === 'hold') {
      const place = LAYER_PLACES[key.layer];
      if (!place) throw new Error(`Belegung: die Ebenentaste „${key.layer}“ hat keinen Platznamen (LAYER_PLACES in keynikLabels.ts; ${where})`);
      const other = places.findIndex((p) => p.code === place);
      if (layerAt.has(key.layer)) throw new Error(`Belegung: die Ebene „${key.layer}“ hat zwei Haltetasten auf der Grundebene (Taste ${other} und ${n}); das Spiel kennt je Ebene eine`);
      code = place;
      layerAt.set(key.layer, { code, finger, name: sentenceName(keynik, key) });
    } else {
      throw new Error(`Belegung: „${key.token}“ steht auf der Grundebene nicht zur Wahl (${where})`);
    }
    const nth = (sent.get(code) ?? 0) + 1;
    sent.set(code, nth);
    if (nth > 1) {
      // Umschalttaste, Enter und Leertaste erkennen Bild und Gespräche am Code (Ring, Farbe, Hervorheben): Eine benannte Taste gibt es deshalb nur einmal
      if (key.kind !== 'char') throw new Error(`Belegung: „${key.token}“ steht auf der Grundebene mehr als einmal (Platz ${code}, ${where}); nur Zeichen dürfen auf mehreren Tasten liegen`);
      code = `${code}#${nth}`;
    }
    places.push({ index: n, code, finger });
  }
  return { places, layerAt };
}

/**
 * Was die Daten tippen lassen (`isUsable`): je Zeichen der beste brauchbare Griff (`grips`, die Daten nennen die besten zuerst), die Plätze mit irgendeinem brauchbaren
 * Griff (`typed`) und das Zeichen je (Ebene, Taste, Shift) darunter (`written`)
 */
function gripsOf(keynik: KeynikData, places: readonly BuiltPlace[], layerAt: ReadonlyMap<string, Layer>): { grips: ReadonlyMap<string, GripSpec>; typed: ReadonlySet<number>; written: (layer: string, key: number, shift: boolean) => string | undefined } {
  const grips = new Map<string, GripSpec>();
  const typed = new Set<number>();
  const chars = new Map<string, string>();
  const slot = (layer: string, key: number, shift: boolean): string => `${layer}|${key}|${shift ? 1 : 0}`;
  for (const [char, list] of Object.entries(keynik.typing)) {
    if (!isPrintable(char)) continue;
    const usable = list.filter((g) => isUsable(keynik, g));
    for (const g of usable) {
      typed.add(g.key);
      if (!chars.has(slot(g.layer, g.key, g.shift))) chars.set(slot(g.layer, g.key, g.shift), char);
    }
    const [grip] = usable;
    if (!grip) continue;
    const held = grip.layer === keynik.base ? undefined : layerAt.get(grip.layer);
    // die Haltetaste des Griffs muss die sein, die die Grundebene für die Ebene nennt
    if (grip.layer !== keynik.base && (!held || grip.layerKeys.length !== 1 || places[grip.layerKeys[0]!]!.code !== held.code)) {
      throw new Error(`Belegung: der Griff für „${char}“ erreicht die Ebene „${grip.layer}“ nicht über deren Haltetaste auf der Grundebene`);
    }
    grips.set(char, { code: places[grip.key]!.code, ...(grip.shift ? { shift: gripShiftHand(keynik, grip)! } : {}), ...(held ? { layer: held.code } : {}) });
  }
  return { grips, typed, written: (layer, key, shift) => chars.get(slot(layer, key, shift)) };
}

/** Die Grundstellung: wo jeder Finger ruht (Hand und Finger stehen im Eintrag der Taste). Jeder Finger, der ein Zeichen tippt, braucht eine Ruhetaste. */
function homeOf(keyboard: KeynikData['keyboard'], places: readonly BuiltPlace[], typed: ReadonlySet<number>): Partial<Record<Finger, string>> {
  const home: Partial<Record<Finger, string>> = {};
  for (const { index, code, finger } of places) {
    if (!keyboard.keys[index]!.resting) continue;
    if (finger in home) throw new Error(`Belegung: der Finger ${finger} hat zwei Ruhetasten (${home[finger]} und ${code})`);
    home[finger] = code;
  }
  const homeless = places.find((p) => typed.has(p.index) && !(p.finger in home));
  if (homeless) throw new Error(`Belegung: der Finger ${homeless.finger} tippt auf der Tastatur ${keyboard.id} (Taste ${homeless.index}), hat aber keine Ruhetaste (resting)`);
  return home;
}

/** Die Reihe einer Taste im Bild, von der Reihe der Ruhetasten aus: 0 Zahlenreihe, 1 obere Reihe, 2 Grundreihe, 3 untere Reihe, 4 Daumen */
function boardRows(keyboard: KeynikData['keyboard']): (k: KeynikKeyPlace) => BoardKey['row'] {
  const restRows = new Set(keyboard.keys.filter((k) => k.resting && k.finger !== 'thumb').map((k) => k.row));
  if (restRows.size === 0) throw new Error(`Belegung: die Tastatur ${keyboard.id} hat keine Ruhetasten (resting)`);
  if (restRows.size > 1) throw new Error(`Belegung: die Finger ohne Daumen ruhen in den Reihen ${[...restRows].join(' und ')}; ZEHN rechnet mit einer Grundreihe`);
  const homeRow = [...restRows][0]!;
  return (k) => {
    const found = k.finger === 'thumb' ? 4 : k.row - homeRow + 2;
    if (found < 0 || found > 4) throw new Error(`Belegung: Zeile ${k.row + 1} liegt zu weit von der Grundreihe (Zeile ${homeRow + 1})`);
    return found as BoardKey['row'];
  };
}

/** Was die Ebenen mit Haltetaste je Platz zeigen (`faceOf` wie mit Verbindung, ohne Shift): Zeichen, Namen und die Einrast-Tasten */
function layerCharsOf(keynik: KeynikData, places: readonly BuiltPlace[], layerAt: ReadonlyMap<string, Layer>): LayerChars[] {
  return [...layerAt].map(([id, layer]) => {
    const chars: Record<string, string> = {};
    const names: Record<string, string> = {};
    const locks: string[] = [];
    const data = layerOf(keynik, id);
    for (const { index, code } of places) {
      const face = faceOf(keynik, data, index, false);
      if (!face?.text) continue;
      if (face.kind === 'char') chars[code] = face.text;
      names[code] = face.text;
      if (face.layerKey?.action === 'lock') locks.push(code);
    }
    return { layer, chars, names, locks };
  });
}

/** Die Tastatur aus den Daten der Belegung samt den Haltetasten ihrer Ebenen (Fehler bei Daten, die nicht passen) */
export function buildKeynik(keynik: KeynikData): { layout: KeyboardLayout; board: Board; layers: Readonly<Record<string, Layer>>; places: readonly BuiltPlace[] } {
  const { keyboard } = keynik;
  const rowOf = boardRows(keyboard);
  const { places, layerAt } = placesOf(keynik);
  const { grips, typed, written } = gripsOf(keynik, places, layerAt);

  const keys: BoardKey[] = [];
  const extras: Extra[] = [];
  const charmap: Record<string, KeyChars> = {};
  const baseLayer = baseLayerOf(keynik);
  for (const { index: n, code, finger } of places) {
    const k = keyboard.keys[n]!;
    const key = keyAt(keynik, baseLayer, n);
    // `''` für Zeichentasten
    const label = keyLabel(keynik, key);
    const at = { x: k.x, y: k.y, ...(k.rotation ? { rot: k.rotation } : {}), ...(k.height !== 1 ? { h: k.height } : {}), ...(k.width !== 1 ? { w: k.width } : {}) };
    // Hat die Taste irgendwo ein tippbares Zeichen (auf der Grundebene, mit Shift, auf einer Ebene), ist sie eine Taste mit Zeichen; sonst nur eine mit Aufschrift
    if (!typed.has(n)) {
      extras.push({ code, label: label || faceOf(keynik, baseLayer, n, false)!.text, name: sentenceName(keynik, key), at });
      continue;
    }
    const shift = written(keynik.base, n, true);
    charmap[code] = { base: written(keynik.base, n, false) ?? '', ...(shift ? { shift } : {}) };
    // die Hubbel sitzen, wo die Zeigefinger ruhen
    keys.push({ code, row: rowOf(k), finger, ...(k.resting && k.finger === 'index' ? { bump: true } : {}), ...(label ? { label } : {}), at });
  }

  const board: Board = { keys, home: homeOf(keyboard, places, typed), shape: { width: keyboard.size[0], height: keyboard.size[1], extras, nameWord: longestNameWord(keynik) } };
  return {
    layout: createLayout('corne', board, charmap as Charmap, {
      layers: layerCharsOf(keynik, places, layerAt),
      grips,
      choiceKeys: choiceKeysOf(keynik, layerAt),
      locks: lockableLayers(keynik, (k) => sentenceName(keynik, k)),
    }),
    board,
    layers: Object.fromEntries(layerAt),
    places,
  };
}

/** Eine gebaute Belegung: die Daten, aus denen sie entstand, und was `buildKeynik` daraus macht */
export type BuiltLayout = ReturnType<typeof buildKeynik> & { data: KeynikData };

/** Alle Belegungen des Registers, gebaut, in der Ordnung des Registers (die erste ist die Standardbelegung) */
export const BUILT_LAYOUTS: readonly BuiltLayout[] = KEYNIK_LAYOUTS.map((data) => ({ ...buildKeynik(data), data }));

/**
 * Welche Belegung gilt? Die mit der Kennzahl (`layout_hash`) aus dem Ausweis der Tastatur; ohne Ausweis oder mit einer Kennzahl, die das Register nicht kennt,
 * die Standardbelegung (die Tastatur meldet ihre Ebenen trotzdem)
 */
export function builtFor(identity: Pick<KeyboardIdentity, 'hash'> | null | undefined, built: readonly BuiltLayout[] = BUILT_LAYOUTS): BuiltLayout {
  return (identity && built.find((b) => b.data.identity.hash === identity.hash)) || built[0]!;
}

/** Die gebaute Belegung zu einer Tastatur aus `builtFor` (für das Bild: Beschriftung nach dem Zustand); `undefined` für jede andere Tastatur */
export const builtOf = (layout: KeyboardLayout, built: readonly BuiltLayout[] = BUILT_LAYOUTS): BuiltLayout | undefined => built.find((b) => b.layout === layout);
