// Nur Entwicklung (`npm run dev`): der Tastatur-Emulator des Projekts Keynik als Weg zur Tastatur (ADR-0010). `ws://127.0.0.1:PORT/hid` überträgt dieselben
// 32-Byte-Pakete wie WebHID, binär, in beide Richtungen. Wie `emulatorInput.ts` wird dieses Modul nur hinter `import.meta.env.DEV` geladen und gehört
// nicht ins gebaute Spiel (Test: `emulatorInput.dist.test.ts`).

import { PACKET_SIZE } from '../domain/keyboardProtocol.ts';
import type { KeyboardDevice, KeyboardTransport } from '../domain/keyboardState.ts';
import { locateEmulator, locateInBrowser, wanted, type EmulatorEnv, type Locate } from './emulatorInput.ts';
import { ADAPTER_MARK } from './emulatorMark.ts';

export interface HidSocketLike {
  binaryType: string;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e?: { code?: number; reason?: string }) => void) | null;
  onerror: (() => void) | null;
  send(data: Uint8Array): void;
  close(): void;
  readonly readyState: number;
}

export interface EmulatorLinkEnv extends Pick<EmulatorEnv, 'fetch' | 'log'> {
  WebSocket: (new (url: string) => HidSocketLike) & { OPEN: number };
}

/** Der Code, mit dem der Emulator `/hid` schließt, wenn sich die emulierte Tastatur nicht am USB angemeldet hat (nach höchstens 30 s Warten, „try again later“) */
const HID_NOT_ENUMERATED = 1013;

/**
 * Öffnet `ws://…/hid`; `null`, wenn die Verbindung nicht zustande kommt. Der Emulator nimmt die Verbindung erst an, wenn die emulierte Tastatur am USB angemeldet ist
 * (wie bei einer echten): Bis dahin bleibt der Aufbau offen, und das Warten ist kein Fehler (höchstens 30 s, dann schließt er gleich nach dem Öffnen mit Code
 * `HID_NOT_ENUMERATED` und einem Grund, ohne ein Paket). Dann steht eine verständliche Zeile in der Konsole (`warned`: je Adapter einmal, kein Zeilenregen bei den
 * Wiederholungen der Suche), und die Verbindung endet wie jede andere; wiederholt wird nur im Takt der Suche (`SEARCH_MS`), nicht sofort.
 */
function connect(env: EmulatorLinkEnv, port: number, warned: { shown: boolean }): Promise<KeyboardTransport | null> {
  return new Promise((resolve) => {
    const socket = new env.WebSocket(`ws://127.0.0.1:${port}/hid`);
    socket.binaryType = 'arraybuffer';
    let onPacket: (packet: Uint8Array) => void = () => undefined;
    let onClose: () => void = () => undefined;
    let open = false;
    let closed = false;
    socket.onopen = () => {
      open = true;
      env.log(`Tastatur-Emulator (${ADAPTER_MARK}): Ebenen-Meldungen über Port ${port}`);
      resolve({
        send(packet) {
          if (socket.readyState === env.WebSocket.OPEN) socket.send(packet);
        },
        onPacket: (fn) => (onPacket = fn),
        onClose: (fn) => (onClose = fn),
        close() {
          closed = true;
          socket.close();
        },
      });
    };
    socket.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer && e.data.byteLength >= PACKET_SIZE) onPacket(new Uint8Array(e.data));
    };
    const end = (e?: { code?: number; reason?: string }) => {
      if (e?.code === HID_NOT_ENUMERATED && !warned.shown) {
        warned.shown = true;
        env.log(
          `Tastatur-Emulator (${ADAPTER_MARK}): Port ${port} hat /hid mit Code ${HID_NOT_ENUMERATED} geschlossen${e.reason ? ` („${e.reason}“)` : ''}: ` +
            'Die emulierte Tastatur hat sich am USB nicht angemeldet (der Emulator wartet dafür höchstens 30 s). Ebenen-Meldungen gibt es erst, wenn sie angemeldet ist; ZEHN sucht später wieder.',
        );
      }
      if (!open) resolve(null);
      else if (!closed) {
        closed = true;
        onClose();
      }
    };
    socket.onclose = end;
    socket.onerror = () => end();
  });
}

/** Der Emulator als Weg zur Tastatur: sucht den Port still (`locate`, im Browser dieselbe Suche wie `startEmulatorInput`; kein Dialog, kein `request`) */
export function emulatorDevice(env: EmulatorLinkEnv, locate: Locate = () => locateEmulator(env)): KeyboardDevice {
  const warned = { shown: false };
  return {
    supported: true,
    async find() {
      const port = (await locate())?.port;
      return port === undefined ? null : connect(env, port, warned);
    },
  };
}

/** Mit den echten Browser-Objekten (aus `main.tsx`); `undefined`, wo der Adapter nicht gewollt ist (andere Adresse, Browser-Tests) */
export function emulatorDeviceInBrowser(): KeyboardDevice | undefined {
  if (!wanted(location.hostname, import.meta.env.VITE_EMULATOR as string | undefined)) return undefined;
  return emulatorDevice({ fetch: (url, init) => fetch(url, init), WebSocket: WebSocket as unknown as EmulatorLinkEnv['WebSocket'], log: (text) => console.info(text) }, locateInBrowser);
}

/** Mehrere Wege hintereinander (`main.tsx`: zuerst der Emulator, ohne ihn WebHID): gefunden wird auf dem ersten, der etwas findet; Erlaubnis holt der erste Weg, der einen Dialog hat */
export function firstDevice(...devices: KeyboardDevice[]): KeyboardDevice {
  const usable = devices.filter((d) => d.supported);
  const asking = usable.find((d) => d.request);
  const watchers = usable.filter((d) => d.onAvailable);
  return {
    supported: usable.length > 0,
    async find() {
      for (const d of usable) {
        const found = await d.find();
        if (found) return found;
      }
      return null;
    },
    ...(asking && { request: () => asking.request!() }),
    ...(watchers.length > 0 && {
      onAvailable(fn: () => void) {
        const stops = watchers.map((d) => d.onAvailable!(fn));
        return () => stops.forEach((stop) => stop());
      },
    }),
  };
}
