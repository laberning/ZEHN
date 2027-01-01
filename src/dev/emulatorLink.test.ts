import { describe, expect, it } from 'vitest';
import { PACKET_SIZE, request } from '../domain/keyboardProtocol.ts';
import type { KeyboardDevice } from '../domain/keyboardState.ts';
import { fakeTransport } from '../test/keyboard.ts';
import { portFetch } from '../test/emulatorFetch.ts';
import { emulatorDevice, firstDevice, type HidSocketLike, type EmulatorLinkEnv } from './emulatorLink.ts';

class FakeSocket implements HidSocketLike {
  static last: FakeSocket | undefined;
  static autoOpen = true;
  binaryType = 'blob';
  onopen: (() => void) | null = null;
  onmessage: HidSocketLike['onmessage'] = null;
  onclose: HidSocketLike['onclose'] = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  sent: Uint8Array[] = [];
  closed = false;
  static OPEN = 1;
  constructor(public url: string) {
    FakeSocket.last = this;
    if (FakeSocket.autoOpen) queueMicrotask(() => this.open());
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(data: Uint8Array) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
}

const env = (ports: number[] = [8046]): EmulatorLinkEnv & { logs: string[] } => {
  const logs: string[] = [];
  return {
    logs,
    WebSocket: FakeSocket as unknown as EmulatorLinkEnv['WebSocket'],
    fetch: portFetch(Object.fromEntries(ports.map((port) => [port, { emulator: 'keynik', instance: 'intern, nicht zugesagt' }]))),
    log: (t) => logs.push(t),
  };
};

describe('emulatorDevice', () => {
  it('ist unterstützt und hat keinen Dialog (kein request)', () => {
    const d = emulatorDevice(env());
    expect(d.supported).toBe(true);
    expect(d.request).toBeUndefined();
  });

  it('ohne Emulator: nichts zu finden', async () => {
    expect(await emulatorDevice(env([])).find()).toBeNull();
  });

  it('verbindet sich binär mit /hid auf dem gefundenen Port und reicht Pakete in beide Richtungen', async () => {
    FakeSocket.autoOpen = true;
    const e = env([8047]);
    e.fetch = async (url) => ({ ok: true, json: async () => (url.includes(':8046/') ? { emulator: 'anders' } : { emulator: 'keynik' }) });
    const t = (await emulatorDevice(e).find())!;
    const socket = FakeSocket.last!;
    expect(socket.url).toBe('ws://127.0.0.1:8047/hid');
    expect(socket.binaryType).toBe('arraybuffer');
    expect(e.logs.join()).toContain('zehn-emulator-adapter');
    const got: number[][] = [];
    t.onPacket((p) => got.push([...p.slice(0, 3)]));
    t.send(request('identify'));
    expect(socket.sent).toHaveLength(1);
    socket.onmessage?.({ data: new Uint8Array(PACKET_SIZE).fill(7).buffer });
    socket.onmessage?.({ data: '{"status":1}' }); // Text und kurze Pakete überliest es
    socket.onmessage?.({ data: new ArrayBuffer(4) });
    expect(got).toEqual([[7, 7, 7]]);
  });

  it('sendet nur, solange die Verbindung offen ist; close schließt und meldet kein Ende', async () => {
    FakeSocket.autoOpen = true;
    const t = (await emulatorDevice(env()).find())!;
    const socket = FakeSocket.last!;
    let ended = 0;
    t.onClose(() => ended++);
    socket.readyState = 3;
    t.send(request('identify'));
    expect(socket.sent).toHaveLength(0);
    t.close();
    socket.onclose?.();
    expect(socket.closed).toBe(true);
    expect(ended).toBe(0);
  });

  it('bricht die Verbindung ab, meldet der Weg das Ende (einmal)', async () => {
    FakeSocket.autoOpen = true;
    const t = (await emulatorDevice(env()).find())!;
    const socket = FakeSocket.last!;
    let ended = 0;
    t.onClose(() => ended++);
    socket.onclose?.();
    socket.onerror?.();
    expect(ended).toBe(1);
  });

  it('kommt die Verbindung nicht zustande, ist nichts da', async () => {
    FakeSocket.autoOpen = false;
    const p = emulatorDevice(env()).find();
    await new Promise((r) => setTimeout(r, 0));
    FakeSocket.last!.onerror?.();
    expect(await p).toBeNull();
    FakeSocket.autoOpen = true;
  });

  it('wartet, solange der Emulator die Verbindung noch nicht annimmt (die Anmeldung am USB dauert): kein Fehler, kein Abbruch, kein Zeitlimit des Adapters', async () => {
    FakeSocket.autoOpen = false;
    const e = env();
    let result: unknown = 'offen';
    const p = emulatorDevice(e).find().then((t) => (result = t));
    await new Promise((r) => setTimeout(r, 20));
    expect(result).toBe('offen');
    expect(e.logs).toEqual([]);
    FakeSocket.last!.open(); // jetzt ist die Tastatur angemeldet
    expect(await p).not.toBeNull();
    FakeSocket.autoOpen = true;
  });

  it('Code 1013 nach dem Öffnen (nicht angemeldet): eine verständliche Zeile mit dem Grund, das Ende wird einmal gemeldet, und weitere 1013 wiederholen die Zeile nicht', async () => {
    FakeSocket.autoOpen = true;
    const e = env();
    const device = emulatorDevice(e);
    const t = (await device.find())!;
    let ended = 0;
    t.onClose(() => ended++);
    FakeSocket.last!.onclose?.({ code: 1013, reason: 'Die Tastatur hat sich am USB nicht angemeldet' });
    FakeSocket.last!.onclose?.({ code: 1013, reason: 'Die Tastatur hat sich am USB nicht angemeldet' });
    expect(ended).toBe(1);
    const lines = e.logs.filter((l) => l.includes('1013'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Port 8046');
    expect(lines[0]).toContain('Die Tastatur hat sich am USB nicht angemeldet');
    expect(lines[0]).toContain('30 s');
    // die nächste Suche (der Takt der Suche, nicht sofort) verbindet sich neu und schreibt die Zeile nicht noch einmal
    const again = (await device.find())!;
    again.onClose(() => ended++);
    FakeSocket.last!.onclose?.({ code: 1013, reason: 'x' });
    expect(ended).toBe(2);
    expect(e.logs.filter((l) => l.includes('1013'))).toHaveLength(1);
  });

  it('Code 1013 schon vor dem Öffnen: nichts gefunden (null), ebenfalls mit der Zeile; ein anderer Code oder ein Fehler schreibt sie nicht', async () => {
    FakeSocket.autoOpen = false;
    const e = env();
    const p = emulatorDevice(e).find();
    await new Promise((r) => setTimeout(r, 0));
    FakeSocket.last!.onclose?.({ code: 1013, reason: 'nicht angemeldet' });
    expect(await p).toBeNull();
    expect(e.logs.join()).toContain('nicht angemeldet');
    const quiet = env();
    const q = emulatorDevice(quiet).find();
    await new Promise((r) => setTimeout(r, 0));
    FakeSocket.last!.onclose?.({ code: 1006 });
    expect(await q).toBeNull();
    expect(quiet.logs).toEqual([]);
    FakeSocket.autoOpen = true;
  });
});

describe('firstDevice', () => {
  const dev = (over: Partial<KeyboardDevice>): KeyboardDevice => ({ supported: true, find: async () => null, ...over });

  it('findet auf dem ersten Weg, der etwas findet; unbrauchbare Wege zählen nicht', async () => {
    const k = fakeTransport();
    const d = firstDevice(dev({ supported: false, find: async () => fakeTransport().t }), dev({}), dev({ find: async () => k.t }));
    expect(d.supported).toBe(true);
    expect(await d.find()).toBe(k.t);
    expect(firstDevice(dev({ supported: false })).supported).toBe(false);
  });

  it('Erlaubnis und neue Geräte kommen von den Wegen, die sie haben', async () => {
    const k = fakeTransport();
    let fired = 0;
    const stops: string[] = [];
    const d = firstDevice(
      dev({}),
      dev({ request: async () => k.t, onAvailable: (fn) => (fn(), () => stops.push('b')) }),
      dev({ onAvailable: (fn) => (fn(), () => stops.push('c')) }),
    );
    expect(await d.request!()).toBe(k.t);
    const stop = d.onAvailable!(() => fired++);
    expect(fired).toBe(2);
    stop();
    expect(stops).toEqual(['b', 'c']);
    expect(firstDevice(dev({})).request).toBeUndefined();
    expect(firstDevice(dev({})).onAvailable).toBeUndefined();
  });
});
