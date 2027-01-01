import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEYNIK_LAYOUTS } from '../domain/layoutRegistry.ts';
import { PORT_COUNT, REQUEST_TIMEOUT_MS, listen, locateEmulator, sharedLocator, startEmulatorInput, wanted, type EmulatorEnv, type WebSocketLike } from './emulatorInput.ts';
import { pcFor } from './emulatorPc.ts';
import { portFetch } from '../test/emulatorFetch.ts';

const PC = pcFor(undefined);

class FakeSocket implements WebSocketLike {
  static last: FakeSocket | undefined;
  onmessage: WebSocketLike['onmessage'] = null;
  onclose: WebSocketLike['onclose'] = null;
  onerror: WebSocketLike['onerror'] = null;
  constructor(public url: string) {
    FakeSocket.last = this;
  }
  close() {}
  send(data: number[]) {
    this.onmessage?.({ data: JSON.stringify({ report: { keyboard: true, data } }) });
  }
}

const envFor = (ports: Record<number, unknown>, timers: (() => void)[] = []): EmulatorEnv & { logs: string[] } => {
  const logs: string[] = [];
  return {
    logs,
    fetch: portFetch(ports),
    WebSocket: FakeSocket as unknown as EmulatorEnv['WebSocket'],
    document,
    window,
    setTimeout: (fn) => timers.push(fn),
    log: (t) => logs.push(t),
  };
};

/** Nur der Port des gefundenen Emulators */
const findPort = async (env: Pick<EmulatorEnv, 'fetch'>, knows?: (hash: number) => boolean) => (await locateEmulator(env, knows))?.port;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('locateEmulator', () => {
  it('nimmt den ersten Port, dessen config.json den Emulator ausweist', async () => {
    expect(await findPort(envFor({ 8046: { vendorId: 1 }, 8047: { emulator: 'keynik' } }))).toBe(8047);
  });
  it('ohne Emulator: undefined', async () => {
    expect(await findPort(envFor({}))).toBeUndefined();
  });
  // Die Herstellerkennung ist je Tastatur verschieden; das Feld `emulator` der config.json ist die Antwort darauf
  it('das Feld emulator „keynik“ genügt, mit jeder Kennung', async () => {
    expect(await findPort(envFor({ 8046: { emulator: 'keynik', vendorId: 0x6401 } }))).toBe(8046);
    expect(await findPort(envFor({ 8046: { emulator: 'keynik' } }))).toBe(8046);
    // das Feld `encoders` (mit dem Druck jedes Knopfes) liest ZEHN nicht: es stört nicht
    expect(await findPort(envFor({ 8046: { emulator: 'keynik', vendorId: 0x6401, encoders: [{ press: { key: 'Mute', name: 'Stumm' } }, { press: null }] } }))).toBe(8046);
  });
  it('ohne das Feld emulator ist es kein Emulator, auch mit der Kennung einer Tastatur der Daten', async () => {
    const known = KEYNIK_LAYOUTS[0]!.keyboard.usb!;
    expect(await findPort(envFor({ 8046: { vendorId: known.vendorId, productId: known.productId } }))).toBeUndefined();
    expect(await findPort(envFor({ 8046: { vendorId: known.vendorId }, 8047: { emulator: 'keynik' } }))).toBe(8047);
  });
  it('ein anderer Wert im Feld emulator ist ein anderes Programm', async () => {
    expect(await findPort(envFor({ 8046: { emulator: 'anders', vendorId: 1 }, 8047: { emulator: 'keynik' } }))).toBe(8047);
    expect(await findPort(envFor({ 8046: { emulator: 5 } }))).toBeUndefined();
  });
  it('locateEmulator nennt dazu die Kennzahl der Belegung, die er meldet (ohne: undefined)', async () => {
    const known = KEYNIK_LAYOUTS[0]!.identity.hash;
    expect(await locateEmulator(envFor({ 8047: { emulator: 'keynik', this_layout: { layout_hash: known } } }))).toEqual({ port: 8047, hash: known });
    expect(await locateEmulator(envFor({ 8047: { emulator: 'keynik' } }))).toEqual({ port: 8047, hash: undefined });
  });
  it('sucht den ganzen Bereich ab: Lücken ändern nichts, und der erste Emulator mit bekannter Kennzahl gewinnt vor dem ersten erkannten', async () => {
    const em = (hash: number) => ({ emulator: 'keynik', this_layout: { layout_name: 'X', layout_revision: 1, layout_hash: hash } });
    const knows = (hash: number) => hash === 2;
    expect(await findPort(envFor({ 8048: em(1), 8050: em(2), 8051: em(2) }), knows)).toBe(8050);
    // keiner kennt das Register: der erste erkannte; ohne `this_layout` gilt der Emulator als erkannt, aber unbekannt
    expect(await findPort(envFor({ 8047: { emulator: 'keynik' }, 8049: em(1) }), knows)).toBe(8047);
    // ein Emulator hinter einer Lücke wird gefunden
    expect(await findPort(envFor({ 8049: em(2) }), knows)).toBe(8049);
    // die Kennzahl des Registers (Standard): eine, die das Spiel kennt, schlägt eine fremde davor
    const known = KEYNIK_LAYOUTS[0]!.identity.hash;
    expect(await findPort(envFor({ 8046: em(known + 1), 8047: em(known) }))).toBe(8047);
  });
  it('sucht 8046 bis 8085 (40 Ports), fragt alle gleichzeitig mit Zeitlimit und wertet in Portreihenfolge aus', async () => {
    const asked: number[] = [];
    let signals = 0;
    const pending: (() => void)[] = [];
    const fetch = (url: string, init?: { signal?: AbortSignal }) => {
      const port = Number(/:(\d+)\//.exec(url)![1]);
      asked.push(port);
      if (init?.signal instanceof AbortSignal) signals++;
      // der letzte Port antwortet zuerst, ein früherer später: gewinnt trotzdem der frühere
      return new Promise<{ ok: boolean; json: () => Promise<unknown> }>((resolve, reject) => {
        const answer = () => (port === 8085 || port === 8070 ? resolve({ ok: true, json: async () => ({ emulator: 'keynik' }) }) : reject(new Error('refused')));
        if (port === 8070) pending.push(answer);
        else answer();
      });
    };
    const found = findPort({ fetch });
    await Promise.resolve();
    expect(asked).toHaveLength(PORT_COUNT);
    pending.forEach((f) => f());
    expect(await found).toBe(8070);
    expect(PORT_COUNT).toBe(40);
    expect([asked[0], asked.at(-1)]).toEqual([8046, 8085]);
    expect(signals).toBe(40);
  });
  it('der letzte Port des Bereichs gilt, der nächste nicht', async () => {
    expect(await findPort(envFor({ 8085: { emulator: 'keynik' } }))).toBe(8085);
    expect(await findPort(envFor({ 8086: { emulator: 'keynik' } }))).toBeUndefined();
  });
  it('ein Port, der nicht antwortet, hält die Suche nur das Zeitlimit auf', async () => {
    const fetch = (url: string, init?: { signal?: AbortSignal }) =>
      url.includes(':8050/')
        ? new Promise<never>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('Zeitlimit'))))
        : envFor({ 8047: { emulator: 'keynik' } }).fetch(url);
    const t0 = Date.now();
    expect(await findPort({ fetch })).toBe(8047);
    expect(Date.now() - t0).toBeLessThan(REQUEST_TIMEOUT_MS + 1500);
  });
  it('übergeht ein anderes Programm, das keine Daten des Emulators liefert', async () => {
    const env = envFor({ 8047: { emulator: 'keynik' } });
    const fetch = vi.fn(async (url: string) => (url.includes(':8046/') ? { ok: true, json: () => Promise.reject(new Error('kein JSON')) } : env.fetch(url)));
    expect(await findPort({ fetch })).toBe(8047);
  });
});

describe('sharedLocator', () => {
  it('teilt eine laufende Suche und ihr Ergebnis, bis die Frist um ist; dann sucht sie neu', async () => {
    const timers: (() => void)[] = [];
    const env = envFor({ 8047: { emulator: 'keynik' } }, timers);
    const fetch = vi.fn(env.fetch);
    const locate = sharedLocator({ ...env, fetch });
    const [a, b] = await Promise.all([locate(), locate()]);
    expect(a).toEqual({ port: 8047, hash: undefined });
    expect(b).toBe(a);
    expect(await locate()).toBe(a);
    expect(fetch).toHaveBeenCalledTimes(PORT_COUNT);
    timers.forEach((expire) => expire()); // `SHARE_MS` sind um
    await locate();
    expect(fetch).toHaveBeenCalledTimes(2 * PORT_COUNT);
  });
});

describe('wanted', () => {
  it('nur auf dem eigenen Rechner und nicht abgeschaltet', () => {
    expect(wanted('localhost', undefined)).toBe(true);
    expect(wanted('127.0.0.1', '')).toBe(true);
    expect(wanted('[::1]', undefined)).toBe(true);
    expect(wanted('192.168.1.20', undefined)).toBe(false);
    expect(wanted('localhost', 'off')).toBe(false);
  });
});

describe('listen', () => {
  it('sendet Tastaturereignisse ans Fenster', () => {
    const seen: string[] = [];
    const on = (e: Event) => seen.push(`${e.type} ${(e as KeyboardEvent).key}`);
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', on);
    listen(envFor({}), 8046, () => {}, PC);
    FakeSocket.last!.send([0, 0, 4]);
    FakeSocket.last!.send([0, 0]);
    window.removeEventListener('keydown', on);
    window.removeEventListener('keyup', on);
    expect(seen).toEqual(['keydown a', 'keyup a']);
  });
  it('füllt und leert ein Textfeld und meldet es React über input', () => {
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    const inputs = vi.fn();
    field.addEventListener('input', inputs);
    listen(envFor({}), 8046, () => {}, PC);
    const s = FakeSocket.last!;
    s.send([0x02, 0, 4]); // Shift + a
    s.send([0, 0]);
    s.send([0, 0, 5]);
    s.send([0, 0]);
    expect(field.value).toBe('Ab');
    s.send([0, 0, 42]);
    expect(field.value).toBe('A');
    expect(inputs).toHaveBeenCalledTimes(3);
  });
  it('im Textfeld: Alt Gr schreibt auch als Strg + Alt, Strg oder Alt allein nicht; maxLength gilt', () => {
    document.body.innerHTML = '<input id="f" maxlength="2">';
    const field = document.getElementById('f') as HTMLInputElement;
    field.focus();
    listen(envFor({}), 8046, () => {}, PC);
    const s = FakeSocket.last!;
    s.send([0x05, 0, 20]); // Strg + Alt + q = @
    s.send([0, 0]);
    s.send([0x01, 0, 4]); // Strg + a: Kürzel
    s.send([0, 0]);
    s.send([0x04, 0, 4]); // Alt (links) + a: auch ein Kürzel, schreibt nichts
    s.send([0, 0]);
    expect(field.value).toBe('@');
    s.send([0x40, 0, 20]); // Alt Gr + q
    s.send([0, 0]);
    s.send([0, 0, 4]); // über maxLength
    s.send([0, 0]);
    expect(field.value).toBe('@@');
  });
  it('lässt ein Textfeld in Ruhe, wenn jemand das Ereignis verhindert', () => {
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    const stop = (e: Event) => e.preventDefault();
    field.addEventListener('keydown', stop);
    listen(envFor({}), 8046, () => {}, PC);
    FakeSocket.last!.send([0, 0, 4]);
    expect(field.value).toBe('');
  });
  it('lässt bei Abbruch gedrückte Tasten los und meldet das Ende einmal', () => {
    const ups: string[] = [];
    const on = (e: Event) => ups.push((e as KeyboardEvent).code);
    window.addEventListener('keyup', on);
    const onClose = vi.fn();
    listen(envFor({}), 8046, onClose, PC);
    FakeSocket.last!.send([0, 0, 4]);
    FakeSocket.last!.onclose!();
    FakeSocket.last!.onerror!();
    window.removeEventListener('keyup', on);
    expect(ups).toEqual(['KeyA']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('Tab gibt den Fokus weiter (Shift + Tab zurück) und markiert ein Textfeld ganz', () => {
    document.body.innerHTML = '<input id="a" value="Lena"><button id="b" disabled>x</button><input id="c" value="Fuchs"><button id="d">ok</button>';
    (document.getElementById('a') as HTMLInputElement).focus();
    listen(envFor({}), 8046, () => {}, PC);
    const s = FakeSocket.last!;
    s.send([0, 0, 43]);
    s.send([0, 0]);
    const c = document.getElementById('c') as HTMLInputElement;
    expect(document.activeElement).toBe(c);
    expect([c.selectionStart, c.selectionEnd]).toEqual([0, 5]);
    s.send([0, 0, 4]);
    s.send([0, 0]);
    expect(c.value).toBe('a');
    s.send([0, 0, 43]);
    s.send([0, 0]);
    expect(document.activeElement?.id).toBe('d');
    s.send([0x02, 0, 43]);
    s.send([0, 0]);
    expect(document.activeElement?.id).toBe('c');
  });
  it('Enter und Leertaste drücken einen Knopf mit Fokus, wenn niemand das Ereignis verhindert', () => {
    document.body.innerHTML = '<button id="b">ok</button>';
    const button = document.getElementById('b') as HTMLButtonElement;
    const click = vi.fn();
    button.addEventListener('click', click);
    button.focus();
    listen(envFor({}), 8046, () => {}, PC);
    const s = FakeSocket.last!;
    s.send([0, 0, 40]);
    s.send([0, 0, 44]);
    s.send([0, 0]);
    expect(click).toHaveBeenCalledTimes(2);
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', stop);
    s.send([0, 0, 40]);
    s.send([0, 0]);
    window.removeEventListener('keydown', stop);
    expect(click).toHaveBeenCalledTimes(2);
  });
  it('ignoriert Meldungen, die kein Tastaturbericht sind', () => {
    const on = vi.fn();
    window.addEventListener('keydown', on);
    listen(envFor({}), 8046, () => {}, PC);
    FakeSocket.last!.onmessage!({ data: 'kein json' });
    FakeSocket.last!.onmessage!({ data: JSON.stringify({ status: {} }) });
    FakeSocket.last!.onmessage!({ data: JSON.stringify({ report: { keyboard: false, data: [0, 0, 4] } }) });
    window.removeEventListener('keydown', on);
    expect(on).not.toHaveBeenCalled();
  });
});

describe('startEmulatorInput', () => {
  it('ohne Emulator höchstens eine Zeile, sucht weiter, verbindet später', async () => {
    const timers: (() => void)[] = [];
    const ports: Record<number, unknown> = {};
    const env = envFor(ports, timers);
    startEmulatorInput(env);
    await vi.waitFor(() => expect(timers).toHaveLength(1));
    timers.shift()!();
    await vi.waitFor(() => expect(timers).toHaveLength(1));
    expect(env.logs).toHaveLength(1);
    ports[8046] = { emulator: 'keynik' };
    FakeSocket.last = undefined;
    timers.shift()!();
    await vi.waitFor(() => expect(FakeSocket.last?.url).toBe('ws://127.0.0.1:8046/ui'));
    FakeSocket.last!.onclose!();
    expect(timers).toHaveLength(1);
  });
});
