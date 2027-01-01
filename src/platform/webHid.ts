// WebHID als Weg zur Tastatur (ADR-0010): Raw HID einer Tastatur mit der Keynik-Firmware (Kennung am USB aus den Ausweisen der Belegungen, `usbIdsOf`; Usage Page und Usage aus `protocol.json`, `HID_USAGE`).
// `find` sucht nur unter den schon erlaubten Geräten (still), `request` zeigt den Dialog des Browsers und darf nur aus einem Klick aufgerufen werden.
// Aufgerufen wird `request` nur über den Knopf „Tastatur verbinden“ (`app/keyboardLink.ts`, `connect`); getestet wird mit einem nachgebauten `navigator.hid`.

import { HID_USAGE, PACKET_SIZE } from '../domain/keyboardProtocol.ts';
import type { KeyboardDevice, KeyboardTransport } from '../domain/keyboardState.ts';
import { usbIdsOf } from '../domain/layoutRegistry.ts';

/** Die Kennung einer Tastatur am USB (`keyboard.usb` des Ausweises) */
type UsbId = ReturnType<typeof usbIdsOf>[number];
const USAGE_PAGE = HID_USAGE.page;
const USAGE = HID_USAGE.usage;

// Die Typen von WebHID fehlen in der Standardbibliothek von TypeScript: nur, was hier gebraucht wird.
interface HidCollection {
  usagePage: number;
  usage: number;
}
export interface HidDeviceLike {
  vendorId: number;
  productId: number;
  opened: boolean;
  collections: readonly HidCollection[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', fn: (e: { data: DataView }) => void): void;
  removeEventListener(type: 'inputreport', fn: (e: { data: DataView }) => void): void;
}
export interface HidLike {
  getDevices(): Promise<HidDeviceLike[]>;
  requestDevice(options: { filters: { vendorId: number; productId: number; usagePage: number; usage: number }[] }): Promise<HidDeviceLike[]>;
  addEventListener(type: 'connect' | 'disconnect', fn: (e: { device: HidDeviceLike }) => void): void;
  removeEventListener(type: 'connect' | 'disconnect', fn: (e: { device: HidDeviceLike }) => void): void;
}

const isOurs = (ids: readonly UsbId[], d: HidDeviceLike): boolean =>
  ids.some((id) => d.vendorId === id.vendorId && d.productId === id.productId) && d.collections.some((c) => c.usagePage === USAGE_PAGE && c.usage === USAGE);

/** Öffnet das Gerät (falls nötig) und macht daraus einen Weg; `null`, wenn es sich nicht öffnen lässt (z. B. von VIA oder einem anderen Programm belegt) */
async function transportOf(hid: HidLike, device: HidDeviceLike): Promise<KeyboardTransport | null> {
  try {
    if (!device.opened) await device.open();
  } catch {
    return null;
  }
  let onPacket: (packet: Uint8Array) => void = () => undefined;
  let onClose: () => void = () => undefined;
  let closed = false;
  const input = (e: { data: DataView }) => onPacket(new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength));
  const gone = (e: { device: HidDeviceLike }) => {
    if (e.device !== device || closed) return;
    detach();
    onClose();
  };
  const detach = () => {
    closed = true;
    device.removeEventListener('inputreport', input);
    hid.removeEventListener('disconnect', gone);
  };
  device.addEventListener('inputreport', input);
  hid.addEventListener('disconnect', gone);
  return {
    send(packet) {
      if (closed) return;
      const data = new Uint8Array(PACKET_SIZE);
      data.set(packet.subarray(0, PACKET_SIZE));
      device.sendReport(0, data).catch(() => undefined); // abgezogen: das meldet `disconnect`
    },
    onPacket: (fn) => (onPacket = fn),
    onClose: (fn) => (onClose = fn),
    close() {
      if (closed) return;
      detach();
      void device.close().catch(() => undefined);
    },
  };
}

/** Der Weg über WebHID; `hid` ist `navigator.hid` (fehlt in Browsern ohne WebHID), `ids` die Kennungen der Tastaturen, die das Spiel kennt (leer: findet keine) */
export function webHidDevice(hid: HidLike | undefined, ids: readonly UsbId[]): KeyboardDevice {
  return {
    supported: hid !== undefined,
    async find() {
      if (!hid) return null;
      // mehrere erlaubte Tastaturen: die erste, die sich öffnen lässt (eine kann von einem anderen Programm belegt sein)
      for (const device of (await hid.getDevices()).filter((d) => isOurs(ids, d))) {
        const transport = await transportOf(hid, device);
        if (transport) return transport;
      }
      return null;
    },
    async request() {
      // ohne bekannte Kennung kein Dialog: eine leere Liste von Filtern böte dem Kind jedes HID-Gerät des Rechners an
      if (!hid || ids.length === 0) return null;
      const [device] = await hid.requestDevice({ filters: ids.map((id) => ({ ...id, usagePage: USAGE_PAGE, usage: USAGE })) });
      return device ? transportOf(hid, device) : null;
    },
    onAvailable(fn) {
      if (!hid) return () => undefined;
      const appeared = (e: { device: HidDeviceLike }) => {
        if (isOurs(ids, e.device)) fn();
      };
      hid.addEventListener('connect', appeared);
      return () => hid.removeEventListener('connect', appeared);
    },
  };
}

/** Der Weg über `navigator.hid` des Browsers (aus `main.tsx`); ohne WebHID nicht unterstützt */
export const browserWebHid = (): KeyboardDevice => webHidDevice((navigator as { hid?: HidLike }).hid, usbIdsOf());
