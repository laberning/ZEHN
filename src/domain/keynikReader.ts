// Die Dateien des Projekts Keynik lesen (ADR-0009): aus dem Ordner `share` einer Belegung (Kopien unter `layouts/keynik/`) nur die drei erzeugten JSON-Dateien
// `<Belegung>.identity.json` (Ausweis, Zusammenfassung, Prüfsummen, USB-Kennung), `<Belegung>.board.json` (jede Taste mit Lage, Hand, Finger, Ruhetaste, Knöpfe, je Ebene
// der Name jeder Taste) und `<Belegung>.keys.json` (was jede Taste sendet und schreibt, Beschriftungen, Shift-Ergebnisse, Ebenentasten, alle Griffe je Zeichen), dazu
// `protocol.json` (`keyboardProtocol.ts`). Die YAML-Dateien der Kopien liest kein Code: Sie sind für Menschen und für die Prüfsumme da. Das Feld `pc` der Tasten-Datei
// (was ein Rechner aus dem Tastaturbericht macht) liest nur der Adapter für den Emulator (`dev/emulatorPc.ts`); das gebaute Spiel enthält es nicht (siehe das Register).
// Hier wird nichts gerechnet, nur gelesen und geprüft: kein Zählen von Spalten, kein Spiegeln, keine Finger- oder Ruhetastenregel, kein Name einer Ebene.
//
// Streng, soweit die Zusage der Quelle es erlaubt: `format` muss `SHARE_FORMAT` sein (in Ausweis, Tasten-Datei und Tastatur-Datei; die Zahl gilt für den ganzen Ordner
// und steigt, wenn ein Feld umbenannt wird, wegfällt oder etwas anderes bedeutet), unbekannte Felder werden überlesen (es kommen nur Felder hinzu), ein Feld,
// das ZEHN braucht, muss da sein und passen (Meldung mit Datei und Feld). Die Prüfsummen rechnen der Befehl `npm run keyboards:check` und ein Test über die
// rohen Bytes nach (`verifyChecksums`); der Browser rechnet sie nicht.

import type { Hand } from './keyboard.ts';
import type { LayoutIdentity } from './keyboardState.ts';
import { FINGER_NAMES, keyAt, type FingerName, type KeynikData, type KeynikEntry, type KeynikKeyPlace, type KeynikKeyboard, type KeynikLabelled, type KeynikLayer, type KeynikLayerKey, type KeynikLegend, type KeynikGrip, type KeynikStep } from './keynikData.ts';
import { bool, int, list, num, obj, str, strOrNull, strings, type Obj } from './keynikJson.ts';

/** Das einzige Format, das ZEHN liest (`format` in Ausweis, Tasten-Datei und Tastatur-Datei) */
export const SHARE_FORMAT = 6;

/** Die gelesenen (geparsten) Dateien einer Belegung */
export interface KeynikFiles {
  identity: unknown;
  board: unknown;
  keys: unknown;
}

// ---------- Hilfen zum Lesen (die allgemeinen: `keynikJson.ts`) ----------

/** Der Index einer der `count` Tasten der Tastatur-Datei */
function keyIndex(v: unknown, where: string, count: number): number {
  const index = int(v, where);
  if (index < 0 || index >= count) throw new Error(`Keynik: ${where}: Taste ${index} gibt es nicht (${count} Tasten)`);
  return index;
}

const HANDS: readonly Hand[] = ['left', 'right'];
function hand(v: unknown, where: string): Hand {
  if (!HANDS.includes(v as Hand)) throw new Error(`Keynik: ${where}: left oder right erwartet, gefunden ${JSON.stringify(v)}`);
  return v as Hand;
}

/** `format` einer Datei: es muss das Format sein, das ZEHN liest (der Wert gilt für den ganzen Ordner) */
function checkFormat(top: Obj, file: string): void {
  if (top.format !== SHARE_FORMAT) throw new Error(`Keynik: ${file}, format: ${JSON.stringify(top.format)}, ZEHN liest nur Format ${SHARE_FORMAT}`);
}

type LayerHead = Pick<KeynikLayer, 'id' | 'number' | 'order' | 'title'>;

/** Die Nummer einer Ebene ist ihr Bit im Zustand der Tastatur (`hasLayer`): nur 0 bis 31 */
function layerNumber(v: unknown, where: string): number {
  const number = int(v, where);
  if (number < 0 || number > 31) throw new Error(`Keynik: ${where}: Nummer 0 bis 31 erwartet, gefunden ${number}`);
  return number;
}

/** Der Kopf einer Ebene, wie beide Dateien ihn nennen */
const readLayerHead = (l: Obj, at: string): LayerHead => ({ id: str(l.id, `${at} > id`), number: layerNumber(l.number, `${at} > number`), order: int(l.order, `${at} > order`), title: str(l.title, `${at} > title`) });

/** Ebenen in der Reihenfolge des Layouts (`order`) */
const byOrder = <T extends LayerHead>(layers: T[]): T[] => layers.sort((a, b) => a.order - b.order);

// ---------- Ausweis und Prüfsummen ----------

/** Der Ausweis einer Belegung (`<Belegung>.identity.json`), gelesen: was ZEHN braucht */
export interface KeynikIdentityFile {
  /** `layout.id` */
  id: string;
  identity: LayoutIdentity;
  /** `usb`: Kennung am USB (`null`: nicht über USB); `pressCount`: alles, was die Firmware als Taste zählt (mit dem Druck der Knöpfe), so viele Einträge hat `keys` der Tastatur-Datei */
  keyboard: { id: string; name: string; pressCount: number; usb: { vendorId: number; productId: number } | null };
  /** Dateinamen im Ordner `share` je Rolle (`files`; nur Namen, die ZEHN braucht, müssen da sein) */
  files: { keys: string; board: string; protocol: string };
  /** alle Dateien, die `files` nennt */
  fileNames: readonly string[];
  /** Datei → SHA-256 (64 Hexziffern) über ihre Bytes; je Datei des Ordners außer dem Ausweis selbst */
  sha256: Readonly<Record<string, string>>;
}

/** Name der Ausweis-Datei einer Belegung */
export const identityFileOf = (id: string): string => `${id}.identity.json`;

/** Die Belegungen in einer Liste von Dateinamen: jede `<Belegung>.identity.json` (ohne Unterordner) */
export const layoutIdsIn = (names: readonly string[]): string[] =>
  names
    .filter((n) => n.endsWith('.identity.json') && !n.includes('/'))
    .map((n) => n.slice(0, -'.identity.json'.length))
    .sort();

function fileName(v: unknown, where: string): string {
  const name = str(v, where);
  // nur Pfade im Ordner share, mit `/` getrennt: nicht absolut, kein `.` oder `..`, kein Rückstrich und kein Laufwerk (`C:`)
  if (name === '' || name.startsWith('/') || /[\\:]/.test(name) || name.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error(`Keynik: ${where}: „${name}“ ist kein Dateiname im Ordner share`);
  }
  return name;
}

/** `keyboard.usb`: `{vendor_id, product_id}` als Zahlen, `null` ohne USB */
function usbOf(v: unknown, where: string): { vendorId: number; productId: number } | null {
  if (v === null) return null;
  const o = obj(v, where);
  return { vendorId: int(o.vendor_id, `${where} > vendor_id`), productId: int(o.product_id, `${where} > product_id`) };
}

/** Liest den Ausweis; `file` ist sein Name (für Meldungen). `format` muss `SHARE_FORMAT` sein, unbekannte Felder werden überlesen, die gebrauchten müssen da sein. */
export function readIdentityFile(input: unknown, file: string): KeynikIdentityFile {
  const top = obj(input, file);
  checkFormat(top, file);
  const this_layout = obj(top.this_layout, `${file}, this_layout`);
  const layout = obj(top.layout, `${file}, layout`);
  const keyboard = obj(top.keyboard, `${file}, keyboard`);
  const files = obj(top.files, `${file}, files`);
  const sums = obj(top.sha256, `${file}, sha256`);
  const sha256: Record<string, string> = {};
  for (const [name, sum] of Object.entries(sums)) {
    fileName(name, `${file}, sha256`);
    if (typeof sum !== 'string' || !/^[0-9a-f]{64}$/.test(sum)) throw new Error(`Keynik: ${file}, sha256 > ${name}: 64 Hexziffern erwartet`);
    sha256[name] = sum;
  }
  const fileNames = Object.entries(files).map(([role, name]) => fileName(name, `${file}, files > ${role}`));
  return {
    id: str(layout.id, `${file}, layout > id`),
    identity: {
      name: str(this_layout.layout_name, `${file}, this_layout > layout_name`),
      revision: int(this_layout.layout_revision, `${file}, this_layout > layout_revision`),
      hash: int(this_layout.layout_hash, `${file}, this_layout > layout_hash`),
    },
    keyboard: {
      id: str(keyboard.id, `${file}, keyboard > id`),
      name: str(keyboard.name, `${file}, keyboard > name`),
      pressCount: int(keyboard.press_count, `${file}, keyboard > press_count`),
      usb: usbOf(keyboard.usb, `${file}, keyboard > usb`),
    },
    files: {
      keys: fileName(files.keys, `${file}, files > keys`),
      board: fileName(files.board, `${file}, files > board`),
      protocol: fileName(files.protocol, `${file}, files > protocol`),
    },
    fileNames,
    sha256,
  };
}

/**
 * Rechnet die Prüfsumme jeder Datei, die der Ausweis nennt, über die rohen Bytes nach und bricht bei einer fehlenden oder abweichenden ab (Datei, beide Werte).
 * Jede Datei, die `files` nennt, muss eine haben. `sha256` liefert die Prüfsumme als 64 kleingeschriebene Hexziffern (Befehl und Tests reichen die von Node hinein;
 * der Browser rechnet keine).
 */
export function verifyChecksums(identity: KeynikIdentityFile, read: (name: string) => Uint8Array | undefined, sha256: (bytes: Uint8Array) => string): void {
  const file = identityFileOf(identity.id);
  for (const name of identity.fileNames) {
    if (!(name in identity.sha256)) throw new Error(`Keynik: ${file}: die Datei ${name} hat in sha256 keine Prüfsumme`);
  }
  for (const [name, expected] of Object.entries(identity.sha256)) {
    const bytes = read(name);
    if (bytes === undefined) throw new Error(`Keynik: ${file}: die Datei ${name} fehlt (Prüfsumme laut Ausweis ${expected})`);
    const actual = sha256(bytes);
    if (actual !== expected) throw new Error(`Keynik: ${name}: Prüfsumme ${actual}, laut ${file} ${expected} (die Kopie ist veraltet oder geändert; frisch aus dem Ordner share kopieren)`);
  }
}

// ---------- Tastatur-Datei ----------

/** Liest `<Belegung>.board.json`: die Tasten in der einen Reihenfolge, die Ebenen mit dem Namen jeder Taste, die Maße */
function readBoardFile(input: unknown, file: string, identity: KeynikIdentityFile): { keyboard: KeynikKeyboard; layers: (LayerHead & { tokens: string[] })[] } {
  const top = obj(input, file);
  checkFormat(top, file);
  if (top.layout_id !== identity.id) throw new Error(`Keynik: ${file}, layout_id: ${JSON.stringify(top.layout_id)}, laut Ausweis „${identity.id}“`);
  if (top.keyboard_id !== identity.keyboard.id) throw new Error(`Keynik: ${file}, keyboard_id: ${JSON.stringify(top.keyboard_id)}, laut Ausweis „${identity.keyboard.id}“`);
  const size = list(top.size, `${file}, size`);
  if (size.length !== 2) throw new Error(`Keynik: ${file}, size: [Breite, Höhe] erwartet`);
  const keys = list(top.keys, `${file}, keys`).map((raw, n): KeynikKeyPlace => {
    const at = `${file}, keys > ${n}`;
    const k = obj(raw, at);
    const side = hand(k.hand, `${at} > hand`);
    if (!FINGER_NAMES.includes(k.finger as FingerName)) throw new Error(`Keynik: ${at} > finger: unbekannter Finger ${JSON.stringify(k.finger)} (bekannt: ${FINGER_NAMES.join(', ')})`);
    return {
      hand: side,
      row: int(k.row, `${at} > row`),
      x: num(k.x, `${at} > x`),
      y: num(k.y, `${at} > y`),
      rotation: num(k.rotation, `${at} > rotation`),
      width: num(k.width, `${at} > width`),
      height: num(k.height, `${at} > height`),
      finger: k.finger as FingerName,
      resting: bool(k.resting, `${at} > resting`),
    };
  });
  if (keys.length === 0) throw new Error(`Keynik: ${file}, keys: keine Tasten`);
  const layers = list(top.layers, `${file}, layers`).map((raw, n) => {
    const at = `${file}, layers > ${n}`;
    const l = obj(raw, at);
    const tokens = strings(l.keys, `${at} > keys`);
    if (tokens.length !== keys.length) throw new Error(`Keynik: ${at} > keys: ${keys.length} Tasten erwartet (so viele hat keys), gefunden ${tokens.length}`);
    return { ...readLayerHead(l, at), tokens };
  });
  if (layers.length === 0) throw new Error(`Keynik: ${file}, layers: keine Ebenen`);
  return {
    keyboard: { id: identity.keyboard.id, name: identity.keyboard.name, usb: identity.keyboard.usb, size: [num(size[0], `${file}, size > 0`), num(size[1], `${file}, size > 1`)], keys },
    layers: byOrder(layers),
  };
}

// ---------- Tasten-Datei ----------

function legendOf(v: unknown, where: string): KeynikLegend {
  const o = obj(v, where);
  return {
    tap: str(o.tap, `${where} > tap`),
    name: str(o.name, `${where} > name`),
  };
}

function readEntry(v: unknown, where: string): KeynikEntry {
  const o = obj(v, where);
  const steps = list(o.steps, `${where} > steps`).map((s, n): KeynikStep => {
    const at = `${where} > steps > ${n}`;
    const step = obj(s, at);
    return { code: strOrNull(step.code, `${at} > code`), modifiers: strings(step.modifiers, `${at} > modifiers`) };
  });
  return {
    text: strOrNull(o.text, `${where} > text`),
    steps,
    hold: strings(o.hold, `${where} > hold`),
    one_shot: strings(o.one_shot, `${where} > one_shot`),
    transparent: bool(o.transparent, `${where} > transparent`),
  };
}

const readEntries = (v: unknown, where: string): Record<string, KeynikEntry> => Object.fromEntries(Object.entries(obj(v, where)).map(([token, e]) => [token, readEntry(e, `${where} > ${token}`)]));
const readLabelled = (v: unknown, where: string): Record<string, KeynikLabelled> =>
  Object.fromEntries(Object.entries(obj(v, where)).map(([token, e]) => [token, { ...readEntry(e, `${where} > ${token}`), legend: legendOf(obj(e, `${where} > ${token}`).legend, `${where} > ${token} > legend`) }]));

/** Liest die Tasten-Datei und prüft sie gegen Ausweis und Tastatur-Datei */
function readKeysFile(
  input: unknown,
  file: string,
  identity: KeynikIdentityFile,
  keyCount: number,
): Omit<KeynikData, 'id' | 'name' | 'identity' | 'keyboard' | 'layers' | 'base'> & { heads: (LayerHead & { when: string[] })[] } {
  const top = obj(input, file);
  checkFormat(top, file);
  if (top.layout_id !== identity.id) throw new Error(`Keynik: ${file}, layout_id: ${JSON.stringify(top.layout_id)}, laut Ausweis „${identity.id}“`);
  const layers = byOrder(
    list(top.layers, `${file}, layers`).map((raw, n) => {
      const at = `${file}, layers > ${n}`;
      const l = obj(raw, at);
      return { ...readLayerHead(l, at), when: strings(l.when, `${at} > when`) };
    }),
  );
  const systems = strings(top.os, `${file}, os`);
  const layerKeys: Record<string, KeynikLayerKey> = {};
  for (const [token, raw] of Object.entries(obj(top.layer_keys, `${file}, layer_keys`))) {
    const at = `${file}, layer_keys > ${token}`;
    const k = obj(raw, at);
    if (k.action !== 'hold' && k.action !== 'lock') throw new Error(`Keynik: ${at} > action: hold oder lock erwartet, gefunden ${JSON.stringify(k.action)}`);
    const layer = str(k.layer, `${at} > layer`);
    if (!layers.some((l) => l.id === layer)) throw new Error(`Keynik: ${at} > layer: die Ebene „${layer}“ gibt es nicht`);
    layerKeys[token] = { action: k.action, layer, legend: legendOf(k.legend, `${at} > legend`) };
  }
  // das Feld darf fehlen (so legt es die Quelle fest), dann gilt `false`
  const doubleTapLock = top.double_tap_lock === undefined ? false : bool(top.double_tap_lock, `${file}, double_tap_lock`);
  const keys = readLabelled(top.keys, `${file}, keys`);
  const chars = readLabelled(top.chars, `${file}, chars`);
  for (const token of Object.keys(keys)) if (token in chars) throw new Error(`Keynik: ${file}: „${token}“ steht unter keys und unter chars`);
  const layerSend = Object.fromEntries(Object.entries(obj(top.layer_send, `${file}, layer_send`)).map(([id, tokens]) => [id, readEntries(tokens, `${file}, layer_send > ${id}`)]));
  const shifted = Object.fromEntries(
    Object.entries(obj(top.shifted, `${file}, shifted`)).map(([id, tokens]) => [id, Object.fromEntries(Object.entries(obj(tokens, `${file}, shifted > ${id}`)).map(([t, v]) => [t, strOrNull(v, `${file}, shifted > ${id} > ${t}`)]))]),
  );
  const typing = Object.fromEntries(
    Object.entries(obj(top.typing, `${file}, typing`)).map(([char, grips]) => [
      char,
      list(grips, `${file}, typing > ${char}`).map((raw, n): KeynikGrip => {
        const at = `${file}, typing > ${char} > ${n}`;
        const g = obj(raw, at);
        const layer = str(g.layer, `${at} > layer`);
        const key = keyIndex(g.key, `${at} > key`, keyCount);
        if (!layers.some((l) => l.id === layer)) throw new Error(`Keynik: ${at} > layer: die Ebene „${layer}“ gibt es nicht`);
        const layerKeys = list(g.layer_keys, `${at} > layer_keys`).map((k, i) => keyIndex(k, `${at} > layer_keys > ${i}`, keyCount));
        const press = list(g.press, `${at} > press`).map((k, i) => keyIndex(k, `${at} > press > ${i}`, keyCount));
        if (press[press.length - 1] !== key) throw new Error(`Keynik: ${at} > press: die letzte Taste muss die Taste des Griffs sein (${key})`);
        return { layer, key, shift: bool(g.shift, `${at} > shift`), dead: bool(g.dead, `${at} > dead`), os: strings(g.os, `${at} > os`), needs: strings(g.needs, `${at} > needs`), layerKeys, press, ...(g.together !== undefined && g.together !== null ? { together: g.together } : {}) };
      }),
    ]),
  );
  const required = strings(top.required, `${file}, required`);
  for (const c of required) if (!(typing[c]?.length)) throw new Error(`Keynik: ${file}: das Zeichen „${c}“ steht unter required, aber unter typing nicht`);
  return { systems, layerKeys, doubleTapLock, keys, chars, layerSend, shifted, typing, heads: layers };
}

/**
 * Liest die drei Dateien einer Belegung (JSON schon geparst) und prüft sie gegeneinander: `format`, Kennung der Belegung und der Tastatur, gleiche Ebenen in
 * beiden Dateien (Bezeichner, Nummer, `order`, Titel), eindeutige Nummern und `order` mit der Grundebene auf 0, jede Taste jeder Ebene bekannt, Tastenzahl laut Ausweis
 * (`press_count`), jedes Pflichtzeichen mit einem Griff. Die Ebenen stehen in der Reihenfolge des Layouts (`order`); ihre Nummern können Lücken haben.
 * Fehler nennen Datei und Stelle.
 */
export function readKeynik(files: KeynikFiles, name: string): KeynikData {
  const ident = readIdentityFile(files.identity, name);
  const board = readBoardFile(files.board, ident.files.board, ident);
  const { heads, ...keys } = readKeysFile(files.keys, ident.files.keys, ident, board.keyboard.keys.length);

  // die Ebenen beider Dateien müssen dieselben sein; die Namen der Tasten kommen aus der Tastatur-Datei, `when` aus der Tasten-Datei
  if (board.layers.length !== heads.length || board.layers.some((l, i) => l.id !== heads[i]!.id || l.number !== heads[i]!.number || l.order !== heads[i]!.order || l.title !== heads[i]!.title)) {
    throw new Error(`Keynik: ${ident.files.board} > layers und ${ident.files.keys} > layers nennen nicht dieselben Ebenen in derselben Ordnung`);
  }
  const here: KeynikLayer[] = board.layers.map((l, i) => ({ ...l, when: heads[i]!.when }));
  if (new Set(here.map((l) => l.number)).size !== here.length || new Set(here.map((l) => l.order)).size !== here.length) {
    throw new Error(`Keynik: ${ident.files.keys} > layers: number und order müssen je Ebene eindeutig sein`);
  }
  for (const l of here) {
    for (const w of l.when) {
      if (!here.some((o) => o.id === w)) throw new Error(`Keynik: ${ident.files.keys} > layers > ${l.id} > when: die Ebene „${w}“ gibt es nicht`);
      if (w === l.id || w === here[0]!.id) throw new Error(`Keynik: ${ident.files.keys} > layers > ${l.id} > when: „${w}“ ist die Ebene selbst oder die Grundebene`);
    }
  }
  if (here[0]!.order !== 0) throw new Error(`Keynik: ${ident.files.keys} > layers: die Grundebene (order 0) fehlt`);
  if (board.keyboard.keys.length !== ident.keyboard.pressCount) {
    throw new Error(`Keynik: ${ident.files.board} > keys hat ${board.keyboard.keys.length} Tasten, laut ${identityFileOf(ident.id)} zählt die Firmware ${ident.keyboard.pressCount} (press_count)`);
  }
  for (const id of Object.keys({ ...keys.layerSend, ...keys.shifted })) if (!here.some((l) => l.id === id)) throw new Error(`Keynik: ${ident.files.keys}: layer_send oder shifted nennt die Ebene „${id}“, die es nicht gibt`);

  const data: KeynikData = { id: ident.id, name: ident.identity.name, identity: ident.identity, keyboard: board.keyboard, base: here[0]!.id, layers: here, ...keys };
  for (const layer of here) for (const n of layer.tokens.keys()) keyAt(data, layer, n);
  return data;
}

/** Die drei Dateien einer Belegung aus ihrem Ordner `share`, geparst: Ausweis lesen, die Dateinamen daraus, dann Tastatur- und Tasten-Datei; `read` gibt den Text einer Datei */
export function shareFiles(id: string, read: (name: string) => string): KeynikFiles {
  const file = identityFileOf(id);
  const identity = JSON.parse(read(file)) as unknown;
  const { files } = readIdentityFile(identity, file);
  return { identity, board: JSON.parse(read(files.board)) as unknown, keys: JSON.parse(read(files.keys)) as unknown };
}

/** Die Belegung aus ihrem Ordner `share`, gelesen und geprüft wie im Register (ohne Prüfsummen, `verifyChecksums`) */
export const parseShare = (id: string, read: (name: string) => string): KeynikData => readKeynik(shareFiles(id, read), identityFileOf(id));

/** Der Ausweis einer Belegung in einer Zeile, für die Ausgabe von `npm run keyboards:check` */
export const describeIdentity = (i: KeynikIdentityFile): string => `${i.identity.name} Fassung ${i.identity.revision}, Kennzahl ${i.identity.hash}, Tastatur ${i.keyboard.id}`;
