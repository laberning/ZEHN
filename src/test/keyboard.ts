// Hilfen für Tests rund um die Tastatur (ADR-0010): Zustände aus Ebenen bauen und Pakete, wie die Firmware sie schickt. Die Pakete entstehen aus der
// Beschreibung des Protokolls (`writePacket`), nicht aus Zahlen im Test.

import { PACKET_SIZE, PROTOCOL, request, writePacket, type PayloadName, type ProtocolDescription } from '../domain/keyboardProtocol.ts';
import type { KeyboardState, KeyboardTransport } from '../domain/keyboardState.ts';
import { DEFAULT_LAYOUT } from '../domain/layoutRegistry.ts';
import { BUILT_LAYOUTS } from '../domain/keynikBoard.ts';
import { entryOn, keyAt, layerOf, type KeynikData, type KeynikKey, type KeynikLayer } from '../domain/keynikData.ts';
import { LAYER_PLACES } from '../domain/keynikLabels.ts';
import { createGameStore, type GameStore } from '../app/store.ts';
import type { Profile } from '../domain/profile.ts';
import { memoryRepository } from '../platform/memoryRepository.ts';
import { fixedEnv, profile, soundRecorder } from './factories.ts';

/** Die Standardbelegung des Registers, gebaut, und unter kurzen Namen, woran die Tests sie prüfen */
export const DEFAULT_BUILT = BUILT_LAYOUTS[0]!;
export const KEYNIK = DEFAULT_LAYOUT;
export const KEYNIK_KEYBOARD = DEFAULT_BUILT.layout;
export const KEYNIK_BOARD = DEFAULT_BUILT.board;
export const KEYNIK_PLACES = DEFAULT_BUILT.places;
export const LAYER_NUMBERS = KEYNIK_KEYBOARD.keystrokeFor('1')!.layer!;
export const LAYER_SYMBOLS = KEYNIK_KEYBOARD.keystrokeFor('{')!.layer!;

/** Die Ebenen nach dem Platz ihrer Haltetaste (`LAYER_PLACES`), die Medien als die Ebene mit `when`: Kennungen und Nummern sind Arbeitsnamen der Quelle und stehen in keinem Test */
const PLACE_OF = { arrows: 'ThumbArrows', numbers: 'LayerNumbers', symbols: 'LayerSymbols' } as const;
export type LayerRole = keyof typeof PLACE_OF | 'media';
export const layerIn = (data: KeynikData, role: LayerRole): KeynikLayer =>
  role === 'media' ? data.layers.find((l) => l.when.length > 0)! : layerOf(data, Object.keys(LAYER_PLACES).find((id) => LAYER_PLACES[id] === PLACE_OF[role])!);
/** Die Ebenen der Standardbelegung: `layerState([LAYERS.numbers.number])` */
export const LAYERS: Readonly<Record<LayerRole, KeynikLayer>> = { arrows: layerIn(KEYNIK, 'arrows'), numbers: layerIn(KEYNIK, 'numbers'), symbols: layerIn(KEYNIK, 'symbols'), media: layerIn(KEYNIK, 'media') };

/** Das Kürzel der Taste, die auf der Ebene (ohne Angabe: der Grundebene) den Tastencode `code` sendet, ohne Umschalter */
export function tokenFor(data: KeynikData, code: string, layer: KeynikLayer = layerOf(data, data.base)): string {
  const found = layer.tokens.find((t) => {
    const [step] = entryOn(data, layer.id, t)?.steps ?? [];
    return step?.code === code && step.modifiers.length === 0;
  });
  if (found === undefined) throw new Error(`Test: keine Taste mit dem Code ${code} auf der Ebene ${layer.title}`);
  return found;
}

/** Das Kürzel der Ebenentaste, die die Ebene hält (`hold`) oder einrastet (`lock`) */
export const layerKeyToken = (data: KeynikData, role: LayerRole, action: 'hold' | 'lock'): string => Object.entries(data.layerKeys).find(([, k]) => k.action === action && k.layer === layerIn(data, role).id)![0];

/** Ein Kürzel dieser Art (etwa durchlässig oder ohne Funktion), wo immer es auf einer Ebene steht */
export function tokenOfKind(data: KeynikData, kind: KeynikKey['kind']): string {
  for (const layer of data.layers) for (let i = 0; i < layer.tokens.length; i++) if (keyAt(data, layer, i).kind === kind) return layer.tokens[i]!;
  throw new Error(`Test: keine Taste der Art ${kind}`);
}

/** Ebenen (Nummern) als Bits */
export const bits = (...layers: number[]): number => layers.reduce((b, n) => b | (1 << n), 0);

/** Ein Zustand: `held` gehaltene, `locked` eingerastete Ebenen (beide stehen in `layers`), Grundebene 0 */
export function layerState(held: readonly number[] = [], locked: readonly number[] = [], more: Partial<KeyboardState> = {}): KeyboardState {
  return { topLayer: Math.max(0, ...held, ...locked), mods: 0, oneshotMods: 0, layers: bits(...held, ...locked), lockedLayers: bits(...locked), defaultLayers: 1, ...more };
}

const NAMES: Readonly<Record<keyof KeyboardState, string>> = {
  topLayer: 'top_layer',
  mods: 'mods',
  oneshotMods: 'oneshot_mods',
  layers: 'layers',
  lockedLayers: 'locked_layers',
  defaultLayers: 'default_layers',
};

/** Ein Paket von der Tastatur: Art (Name), Inhalt und seine Felder (Namen der Beschreibung), Protokollfassung `version` (ohne Angabe die der Beschreibung, wie die Firmware sie meldet) */
export function packetOf(kind: string, payload: PayloadName, fields: Readonly<Record<string, number | string>>, version = PROTOCOL.version, size?: number, protocol: ProtocolDescription = PROTOCOL): Uint8Array {
  const specs = { ...protocol.header, ...protocol.payloads[payload] };
  return writePacket(specs, { magic: protocol.magic, kind: protocol.kinds[kind]!.number, version, ...fields }, size);
}

/** Ein Zustandspaket der Art `get_state`, `subscribe` oder `change` */
export function statePacket(kind: 'get_state' | 'subscribe' | 'change', state: KeyboardState, version = PROTOCOL.version, extra: Readonly<Record<string, number>> = {}): Uint8Array {
  const fields: Record<string, number> = { subscription_seconds: 10, ...extra };
  for (const [key, name] of Object.entries(NAMES)) fields[name] = state[key as keyof KeyboardState];
  return packetOf(kind, 'state', fields, version);
}

/** Der Ausweis, den die Tastatur mit der Standardbelegung des Registers meldet (Ebenenzahl 6 wie die Firmware der Corne), als Wert wie `identityOf` ihn liest */
export const DEFAULT_IDENTITY = { ...DEFAULT_LAYOUT.identity, layerCount: 6, protocolVersion: PROTOCOL.version };

/** Die Antwort auf `identify`: standardmäßig der Ausweis der Standardbelegung des Registers */
export function identityPacket(over: Readonly<Record<string, number | string>> = {}, version = PROTOCOL.version): Uint8Array {
  const { name, revision, hash } = DEFAULT_LAYOUT.identity;
  return packetOf('identify', 'identity', { layer_count: 6, layout_revision: revision, layout_hash: hash, layout_name: name, ...over }, version);
}

/** Die Antwort auf einen Befehl, den die Firmware nicht kennt */
export const unknownPacket = (command: number): Uint8Array => packetOf('unknown', 'unknown', { command });

/** Was gesendet wurde, als Kürzel: I = identify, G = get_state, S10 = subscribe für 10 Sekunden, S0 = abbestellt */
export const label = (p: Uint8Array): string => {
  if (p.every((b, i) => b === request('identify')[i])) return 'I';
  if (p.every((b, i) => b === request('get_state')[i])) return 'G';
  if (p.every((b, i) => b === request('subscribe', p[3])[i])) return `S${p[3]}`;
  return '?';
};

/** Ein nachgebauter Weg, der aufschreibt, was gesendet wird, und Pakete von der „Tastatur“ schickt */
export function fakeTransport() {
  const sent: Uint8Array[] = [];
  let toLink: (p: Uint8Array) => void = () => undefined;
  let lost: () => void = () => undefined;
  const t: KeyboardTransport & { closed: boolean } = {
    closed: false,
    send: (p) => sent.push(p),
    onPacket: (fn) => (toLink = fn),
    onClose: (fn) => (lost = fn),
    close() {
      t.closed = true;
    },
  };
  const device = {
    t,
    sent,
    log: () => sent.map(label),
    /** der Ausweis als Antwort auf `identify` */
    identify: (over: Record<string, number | string> = {}, version = PROTOCOL.version) => toLink(identityPacket(over, version)),
    /** der Zustand als Antwort auf `get_state` */
    answer: (state: KeyboardState = layerState(), version = PROTOCOL.version) => toLink(statePacket('get_state', state, version)),
    /** die Antwort auf `subscribe` */
    ordered: (state: KeyboardState = layerState()) => toLink(statePacket('subscribe', state)),
    /** eine ungefragte Meldung einer Änderung */
    message: (state: KeyboardState, version = PROTOCOL.version) => toLink(statePacket('change', state, version)),
    /** Ausweis und Zustand: die Tastatur gilt als verbunden */
    ready: (state: KeyboardState = layerState()) => {
      device.identify();
      device.answer(state);
    },
    raw: (p: Uint8Array) => toLink(p),
    foreignPacket: () => toLink(new Uint8Array(PACKET_SIZE).fill(1)),
    lose: () => lost(),
  };
  return device;
}

/** Ein Store, in dem der erste der Agenten gewählt ist; ohne Angabe einer mit Keynik-Tastatur */
export async function corneStore(...agents: Profile[]): Promise<GameStore> {
  const profiles = agents.length ? agents : [profile({ keyboard: 'corne' })];
  const store = createGameStore({ repo: memoryRepository(profiles), sound: soundRecorder(), env: fixedEnv() });
  await store.getState().init();
  store.getState().selectProfile(profiles[0]!.id);
  return store;
}
