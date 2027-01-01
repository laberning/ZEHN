// Leser und Schreiber des Protokolls der Tastatur: alles wird aus der Beschreibung der Firmware gerechnet. Die Pakete als Hex-Text sind von Hand
// aus den Tabellen der Beschreibung abgelesen (unabhängig vom Leser); die Protokollfassungen werden mit einer erweiterten Beschreibung geprüft.

import { describe, expect, it } from 'vitest';
import { PACKET_SIZE, PROTOCOL, identityOf, readField, readPacket, request, stateOf, writePacket, type ProtocolDescription } from './keyboardProtocol.ts';
import { DEFAULT_LAYOUT } from './layoutRegistry.ts';
import { identityPacket, layerState, packetOf, statePacket, unknownPacket } from '../test/keyboard.ts';

const hex = (s: string): number[] => (s.replace(/\s/g, '').match(/../g) ?? []).map((b) => parseInt(b, 16));
const full = (...bytes: number[]): Uint8Array => Uint8Array.from([...bytes, ...new Array<number>(PACKET_SIZE - bytes.length).fill(0)]);

describe('die Beschreibung', () => {
  it('liegt vor: 32-Byte-Pakete, Kennung „KN“, drei Befehle, fünf Arten, alle Felder haben Platz, Länge, Art und Protokollfassung', () => {
    expect(PACKET_SIZE).toBe(32);
    expect(PROTOCOL.magic).toEqual([0x4b, 0x4e]);
    expect(Object.keys(PROTOCOL.commands)).toEqual(['identify', 'get_state', 'subscribe']);
    expect(Object.keys(PROTOCOL.kinds)).toEqual(['identify', 'get_state', 'subscribe', 'change', 'unknown']);
    for (const specs of [PROTOCOL.request, PROTOCOL.header, ...Object.values(PROTOCOL.payloads)]) {
      for (const f of Object.values(specs)) {
        expect(f.offset + f.size).toBeLessThanOrEqual(PACKET_SIZE);
        expect(['uint', 'bits', 'ascii']).toContain(f.type);
        expect(f.since).toBeGreaterThanOrEqual(1);
      }
    }
  });
  it('Felder liegen nie übereinander', () => {
    for (const [payload, specs] of Object.entries(PROTOCOL.payloads)) {
      const used = new Set<number>();
      for (const f of [...Object.values(PROTOCOL.header), ...Object.values(specs)]) {
        for (let i = f.offset; i < f.offset + f.size; i++) {
          expect(used.has(i), `${payload} Byte ${i}`).toBe(false);
          used.add(i);
        }
      }
    }
  });
});

describe('request: Befehle an die Tastatur', () => {
  it('identify, get_state und subscribe: Kennung, Befehl, Angabe; immer 32 Bytes', () => {
    expect([...request('identify').slice(0, 4)]).toEqual([0x4b, 0x4e, 1, 0]);
    expect([...request('get_state').slice(0, 4)]).toEqual([0x4b, 0x4e, 2, 0]);
    expect([...request('subscribe', 10).slice(0, 4)]).toEqual([0x4b, 0x4e, 3, 10]);
    for (const c of ['identify', 'get_state', 'subscribe'] as const) expect(request(c, 1)).toHaveLength(PACKET_SIZE);
    expect(request('subscribe', 10).slice(4).every((b) => b === 0)).toBe(true);
  });
  it('die Angabe wird auf den Bereich des Feldes begrenzt und gerundet', () => {
    expect(request('subscribe', 999)[3]).toBe(255);
    expect(request('subscribe', -3)[3]).toBe(0);
    expect(request('subscribe', 2.6)[3]).toBe(3);
  });
  it('ein Befehl, den die Beschreibung nicht kennt, ist ein Fehler', () => {
    expect(() => request('reboot' as 'identify')).toThrow(/reboot/);
  });
});

describe('readPacket: Ausweis', () => {
  it('liest die Antwort auf identify (Ebenenzahl, Fassungsnummer und Kennzahl der Belegung, Name als Text)', () => {
    const p = readPacket(hex('4b4e 01 02 06 03 99 18 eb 81 6b65796e696b2d7177657274 7a2d3436 000000000000'));
    expect(p).toMatchObject({ kind: 'identify', version: 2, payload: 'identity' });
    // der Name steht als Text im Paket (Byte für Byte), Fassungsnummer 3 und die Kennzahl 0x81eb1899 als Zahlen
    const name = String.fromCharCode(...hex('6b65796e696b2d71776572747a2d3436'));
    expect(p && identityOf(p)).toEqual({ name, revision: 3, hash: 0x81eb1899, layerCount: 6, protocolVersion: 2 });
    expect(name).toBe(DEFAULT_LAYOUT.identity.name); // der Name der Standardbelegung, wie die Firmware ihn sendet
  });
  it('die Kennzahl ist ohne Vorzeichen (4 Bytes, hohes Bit gesetzt)', () => {
    const p = readPacket(identityPacket({ layout_hash: 0xffffffff }))!;
    expect(identityOf(p)?.hash).toBe(0xffffffff);
  });
  it('ein Name über die ganze Länge (22 Zeichen) wird nicht abgeschnitten, ein kürzerer bei der ersten 0 beendet', () => {
    expect(identityOf(readPacket(identityPacket({ layout_name: 'ABCDEFGHIJKLMNOPQRSTUV' }))!)?.name).toBe('ABCDEFGHIJKLMNOPQRSTUV');
    expect(identityOf(readPacket(identityPacket({ layout_name: '' }))!)?.name).toBe('');
  });
});

describe('readPacket: Zustand', () => {
  it('liest alle Felder an den Plätzen der Beschreibung, mehrbytige Bits niedriges Byte zuerst', () => {
    // Art 2 (get_state), Protokollfassung 2; oberste Ebene 3, Shift gehalten (Bit 1), Shift rechts gemerkt (Bit 5), noch 7 s;
    // Ebenen 0, 2, 3 und 9 aktiv, 2 und 9 eingerastet, Grundebene 0
    const p = readPacket(hex('4b4e 02 02 03 02 20 07 0d020000 04020000 01000000'));
    expect(p).toMatchObject({ kind: 'get_state', payload: 'state', fields: { subscription_seconds: 7 } });
    expect(p && stateOf(p)).toEqual({ topLayer: 3, mods: 0x02, oneshotMods: 0x20, layers: 0x020d, lockedLayers: 0x0204, defaultLayers: 1 });
  });
  it('die oberste Hälfte der 32 Bit zählt (Ebene 31)', () => {
    const p = readPacket(statePacket('change', layerState([31], [], { defaultLayers: 0 })))!;
    expect(stateOf(p)?.layers).toBe(2 ** 31);
    expect(((stateOf(p)?.layers ?? 0) & (1 << 31)) !== 0).toBe(true);
  });
  it('Antworten und Meldungen aller drei Arten sind Zustände', () => {
    for (const kind of ['get_state', 'subscribe', 'change'] as const) {
      const p = readPacket(statePacket(kind, layerState([], [2])))!;
      expect(p.kind).toBe(kind);
      expect(stateOf(p)).toEqual(layerState([], [2]));
    }
  });
  it('ein Zustand ist kein Ausweis und umgekehrt', () => {
    expect(stateOf(readPacket(identityPacket())!)).toBeUndefined();
    expect(identityOf(readPacket(statePacket('change', layerState()))!)).toBeUndefined();
  });
});

describe('readPacket: fremde und unbekannte Pakete', () => {
  it('ohne Kennung, mit falscher Kennung, zu kurz oder leer: nichts', () => {
    expect(readPacket(full(0x01, 0x12, 0, 0))).toBeUndefined(); // ein VIA-Paket
    expect(readPacket(full(0x4b, 0x4d, 1, 1))).toBeUndefined();
    expect(readPacket([0x4b, 0x4e, 1])).toBeUndefined();
    expect(readPacket([])).toBeUndefined();
  });
  it('ein Ausweis mit fremder Kennung wird überlesen', () => {
    const packet = identityPacket();
    expect(identityOf(readPacket(packet)!)?.name).toBe(DEFAULT_LAYOUT.identity.name);
    packet.set([0x41, 0x42]);
    expect(readPacket(packet)).toBeUndefined();
  });
  it('eine Art, die die Beschreibung nicht kennt, ergibt nichts', () => {
    expect(readPacket(full(0x4b, 0x4e, 4, 1))).toBeUndefined();
    expect(readPacket(full(0x4b, 0x4e, 0x7f, 1))).toBeUndefined();
  });
  it('die Antwort auf einen unbekannten Befehl nennt den Befehl', () => {
    const p = readPacket(unknownPacket(9))!;
    expect(p).toMatchObject({ kind: 'unknown', payload: 'unknown', fields: { command: 9 } });
    expect(stateOf(p)).toBeUndefined();
    expect(identityOf(p)).toBeUndefined();
  });
});

describe('Protokollfassungen: nie auf eine genaue prüfen', () => {
  /** Eine spätere Protokollfassung der Beschreibung: ein Feld `extra` ab Protokollfassung 2 in freien Bytes am Ende des Zustands, ein weiteres ab Protokollfassung 3 */
  const later: ProtocolDescription = {
    ...PROTOCOL,
    payloads: {
      ...PROTOCOL.payloads,
      state: { ...PROTOCOL.payloads.state, extra: { offset: 20, size: 2, type: 'uint', since: 2 }, newest: { offset: 22, size: 1, type: 'uint', since: 3 } },
    },
  };
  const packet = (version: number, size = PACKET_SIZE) =>
    packetOf('change', 'state', { top_layer: 2, layers: 4, default_layers: 1, extra: 0x0102, newest: 9 }, version, size, later);

  it('Protokollfassung 1: neuere Felder gelten als unbekannt, was Fassung 1 hat, wird gelesen', () => {
    const p = readPacket(packet(1), later)!;
    expect(p.fields).toMatchObject({ top_layer: 2, layers: 4, extra: undefined, newest: undefined });
    expect(p.version).toBe(1);
  });
  it('Protokollfassung 2: das Feld ab Fassung 2 wird gelesen, das ab Fassung 3 nicht', () => {
    const p = readPacket(packet(2), later)!;
    expect(p.fields).toMatchObject({ extra: 0x0102, newest: undefined });
  });
  it('Protokollfassung 255 und die bekannte Beschreibung: gelesen wie die bekannte; was die Beschreibung nicht kennt, wird überlesen', () => {
    const p = readPacket(packet(255))!;
    expect(stateOf(p)).toEqual({ topLayer: 2, mods: 0, oneshotMods: 0, layers: 4, lockedLayers: 0, defaultLayers: 1 });
    expect(p.version).toBe(255);
    expect(Object.keys(p.fields)).not.toContain('extra');
    expect(readPacket(packet(255), later)!.fields).toMatchObject({ extra: 0x0102, newest: 9 });
  });
  it('Pakete mit Bytes hinter dem bekannten Teil (länger als 32 Bytes) werden gelesen, der Rest überlesen', () => {
    const long = new Uint8Array(PACKET_SIZE + 8).fill(0xee);
    long.set(statePacket('change', layerState([], [3]), 2));
    expect(stateOf(readPacket(long)!)).toEqual(layerState([], [3]));
  });
  it('kürzere Pakete: Felder hinter dem Ende sind unbekannt und zählen als 0; der Zustand bleibt lesbar', () => {
    const cut = statePacket('change', layerState([], [3])).slice(0, 12); // endet nach `layers`
    const p = readPacket(cut)!;
    expect(p.fields).toMatchObject({ layers: 8, locked_layers: undefined, default_layers: undefined });
    expect(stateOf(p)).toEqual({ topLayer: 3, mods: 0, oneshotMods: 0, layers: 8, lockedLayers: 0, defaultLayers: 0 });
  });
  it('ist schon die oberste Ebene hinter dem Ende, ist es kein Zustand; ein Ausweis ohne Ebenenzahl ebenso kein Ausweis', () => {
    expect(stateOf(readPacket(statePacket('change', layerState()).slice(0, 4))!)).toBeUndefined();
    expect(identityOf(readPacket(identityPacket().slice(0, 4))!)).toBeUndefined();
  });
  it('readField: zu neu für die gemeldete Fassung oder hinter dem Ende ist unbekannt', () => {
    const f = { offset: 4, size: 2, type: 'uint', since: 2 } as const;
    expect(readField(full(0, 0, 0, 0, 5, 1), f, 1)).toBeUndefined();
    expect(readField(full(0, 0, 0, 0, 5, 1), f, 2)).toBe(0x0105);
    expect(readField([0, 0, 0, 0, 5], f, 2)).toBeUndefined();
  });
});

describe('writePacket', () => {
  it('ein Feld, das die Beschreibung nicht kennt, ist ein Fehler', () => {
    expect(() => writePacket(PROTOCOL.header, { nothing: 1 })).toThrow(/nothing/);
  });
  it('schreibt Zahlen niedriges Byte zuerst, Text mit Nullen aufgefüllt und Bytefolgen unverändert', () => {
    const out = writePacket(PROTOCOL.payloads.identity, { layout_hash: 0x01020304, layout_name: 'AB' });
    expect([...out.slice(6, 10)]).toEqual([4, 3, 2, 1]);
    expect([...out.slice(10, 13)]).toEqual([0x41, 0x42, 0]);
    expect([...writePacket(PROTOCOL.header, { magic: [1, 2] }).slice(0, 3)]).toEqual([1, 2, 0]);
  });
});
