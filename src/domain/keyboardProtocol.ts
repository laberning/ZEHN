// Das Protokoll, über das die Tastatur ihre Ebenen meldet (ADR-0010): Pakete bauen und lesen, ohne eine einzige Platz-Zahl im Code.
// Plätze, Längen, Nummern der Befehle und Arten stehen in der Beschreibung `layouts/keynik/protocol.json`: der unveränderten Kopie der Datei `protocol.json`
// aus dem Ordner `share` des Projekts Keynik (siehe README dort), für alle Belegungen gleich; der Ausweis je Belegung (`this_layout`) steht im Register.
// Leser und Schreiber rechnen alles daraus.
// Raw HID, 32 Bytes; die Firmware antwortet nur auf Pakete mit der Kennung (`magic`), und gemeldet wird nur auf Bestellung.
//
// Protokollfassungen: `version` in jedem Paket wird nie auf einen Wert geprüft. Ein Feld mit `since` über der gemeldeten Protokollfassung gilt als unbekannt, ebenso
// eines, das hinter dem Ende des Pakets liegt; Bytes, die die Beschreibung nicht kennt, werden überlesen.

import description from '../../layouts/keynik/protocol.json';
import type { KeyboardIdentity, KeyboardState } from './keyboardState.ts';

export interface FieldSpec {
  offset: number;
  size: number;
  /** `uint` und `bits` (niedriges Byte zuerst) sind Zahlen, `ascii` ist Text mit Nullen aufgefüllt */
  type: 'uint' | 'bits' | 'ascii';
  /** ab dieser Protokollfassung gibt es das Feld */
  since: number;
}

/** Was ein Paket von der Tastatur trägt */
export type PayloadName = 'identity' | 'state' | 'unknown';

/** Aufbau der Datei (nur, was ZEHN liest) */
export interface ProtocolDescription {
  /** Protokollfassung, die die Firmware der Kopie meldet; der Leser prüft sie nie (siehe oben), die Pakete der Tests tragen sie */
  version: number;
  magic: readonly number[];
  packet_bytes: number;
  /** Die Schnittstelle am USB, über die die Pakete laufen (Raw HID von VIA) */
  transport: { hid_usage_page: number; hid_usage: number };
  request: Readonly<Record<string, FieldSpec>>;
  commands: Readonly<Record<string, { number: number }>>;
  kinds: Readonly<Record<string, { number: number; payload: PayloadName }>>;
  header: Readonly<Record<string, FieldSpec>>;
  payloads: Readonly<Record<PayloadName, Readonly<Record<string, FieldSpec>>>>;
}

/** Die Beschreibung der Firmware, so wie sie im Repository liegt */
export const PROTOCOL = description as unknown as ProtocolDescription;

/** Länge jedes Pakets in beide Richtungen */
export const PACKET_SIZE = PROTOCOL.packet_bytes;

/** Usage Page und Usage der Raw-HID-Schnittstelle (`transport` der Beschreibung), für die Wahl des Geräts über WebHID */
export const HID_USAGE = { page: PROTOCOL.transport.hid_usage_page, usage: PROTOCOL.transport.hid_usage };

/** Die Befehle an die Tastatur (Namen wie in der Beschreibung) */
export type CommandName = 'identify' | 'get_state' | 'subscribe';

/** Wert eines Feldes: Zahl, Text oder `undefined` (unbekannt) */
export type FieldValue = number | string | undefined;

/** Ein gelesenes Paket: Art (Name aus der Beschreibung), Protokollfassung, Inhalt und alle Felder des Inhalts */
export interface Packet {
  kind: string;
  version: number;
  payload: PayloadName;
  fields: Readonly<Record<string, FieldValue>>;
}

/** Zahl aus `size` Bytes, niedriges Byte zuerst (auch 4 Bytes ohne Vorzeichen) */
function readNumber(data: ArrayLike<number>, f: FieldSpec): number {
  let value = 0;
  for (let i = 0; i < f.size; i++) value += (data[f.offset + i] ?? 0) * 256 ** i;
  return value;
}

function readText(data: ArrayLike<number>, f: FieldSpec): string {
  let text = '';
  for (let i = 0; i < f.size; i++) {
    const byte = data[f.offset + i] ?? 0;
    if (byte === 0) break;
    text += String.fromCharCode(byte);
  }
  return text;
}

/** Ein Feld lesen; `version` ist die gemeldete Protokollfassung. Unbekannt (`undefined`): zu neu für diese Protokollfassung oder hinter dem Ende des Pakets. */
export function readField(data: ArrayLike<number>, f: FieldSpec, version: number): FieldValue {
  if (f.since > version || f.offset + f.size > data.length) return undefined;
  return f.type === 'ascii' ? readText(data, f) : readNumber(data, f);
}

/** Ein Feld schreiben (Gegenstück zu `readField`) */
function writeField(out: Uint8Array, f: FieldSpec, value: number | string): void {
  if (typeof value === 'string') {
    for (let i = 0; i < f.size; i++) out[f.offset + i] = value.charCodeAt(i) || 0;
    return;
  }
  let rest = value;
  for (let i = 0; i < f.size; i++) {
    out[f.offset + i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
}

/**
 * Baut ein Paket aus Feldern der Beschreibung (Schlüssel: Name des Feldes; was fehlt, bleibt 0). Gilt für beide Richtungen; die Tests bauen damit
 * Antworten eines nachgebauten Geräts.
 */
export function writePacket(specs: Readonly<Record<string, FieldSpec>>, values: Readonly<Record<string, number | string | readonly number[]>>, size = PACKET_SIZE): Uint8Array {
  const out = new Uint8Array(size);
  for (const [name, value] of Object.entries(values)) {
    const f = specs[name];
    if (!f) throw new Error(`Das Protokoll kennt kein Feld „${name}“`);
    if (typeof value === 'object') out.set(value, f.offset);
    else writeField(out, f, value);
  }
  return out;
}

/** Ein Befehl an die Tastatur, z. B. `request('subscribe', 10)` */
export function request(command: CommandName, argument = 0, protocol: ProtocolDescription = PROTOCOL): Uint8Array {
  const info = protocol.commands[command];
  if (!info) throw new Error(`Das Protokoll kennt keinen Befehl „${command}“`);
  const limit = 256 ** protocol.request.argument!.size - 1;
  return writePacket(protocol.request, { magic: protocol.magic, command: info.number, argument: Math.max(0, Math.min(limit, Math.round(argument))) }, protocol.packet_bytes);
}

/**
 * Liest ein Paket von der Tastatur. Pakete ohne Kennung (VIA, andere Geräte), zu kurze und solche mit einer Art, die die Beschreibung nicht kennt,
 * ergeben `undefined`. Die Protokollfassung wird nur gelesen, nie verglichen.
 */
export function readPacket(data: ArrayLike<number>, protocol: ProtocolDescription = PROTOCOL): Packet | undefined {
  const { magic, kind, version } = protocol.header;
  if (!magic || !kind || !version) return undefined;
  const end = Math.max(...Object.values(protocol.header).map((f) => f.offset + f.size));
  if (data.length < end) return undefined;
  if (protocol.magic.some((byte, i) => data[magic.offset + i] !== byte)) return undefined;
  const number = readNumber(data, kind);
  const named = Object.entries(protocol.kinds).find(([, k]) => k.number === number);
  if (!named) return undefined;
  const reported = readNumber(data, version);
  const [name, { payload }] = named;
  const fields: Record<string, FieldValue> = {};
  for (const [field, spec] of Object.entries(protocol.payloads[payload])) fields[field] = readField(data, spec, reported);
  return { kind: name, version: reported, payload, fields };
}

/** Die Zahl eines Feldes; fehlt es (unbekannt), gilt `0`: bei einer älteren Firmware stehen in neueren Feldern Nullen */
const num = (p: Packet, name: string): number => (typeof p.fields[name] === 'number' ? (p.fields[name] as number) : 0);

/** Der Ausweis aus einem Paket mit dem Inhalt `identity`; `undefined`, wenn es keiner ist oder die Zahl der Ebenen fehlt */
export function identityOf(p: Packet): KeyboardIdentity | undefined {
  if (p.payload !== 'identity' || p.fields.layer_count === undefined) return undefined;
  return {
    name: typeof p.fields.layout_name === 'string' ? p.fields.layout_name : '',
    revision: num(p, 'layout_revision'),
    hash: num(p, 'layout_hash'),
    layerCount: num(p, 'layer_count'),
    protocolVersion: p.version,
  };
}

/** Der Zustand aus einem Paket mit dem Inhalt `state` (jeder Art: Antwort oder Meldung); `undefined`, wenn es keiner ist oder die oberste Ebene fehlt */
export function stateOf(p: Packet): KeyboardState | undefined {
  if (p.payload !== 'state' || p.fields.top_layer === undefined) return undefined;
  return {
    topLayer: num(p, 'top_layer'),
    mods: num(p, 'mods'),
    oneshotMods: num(p, 'oneshot_mods'),
    layers: num(p, 'layers'),
    lockedLayers: num(p, 'locked_layers'),
    defaultLayers: num(p, 'default_layers'),
  };
}
