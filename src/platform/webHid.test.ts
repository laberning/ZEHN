import { describe, expect, it, vi } from 'vitest';
import { request } from '../domain/keyboardProtocol.ts';
import { usbIdsOf } from '../domain/layoutRegistry.ts';
import { browserWebHid, webHidDevice, type HidDeviceLike, type HidLike } from './webHid.ts';

/** Die Kennung der Tastatur(en) des Registers, so wie die Ausweise sie nennen (`keyboard.usb`): nichts davon steht im Code */
const IDS = usbIdsOf();
const [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] = IDS as [(typeof IDS)[number]];

type Listener = (e: never) => void;

function fakeDevice(over: Partial<HidDeviceLike> = {}) {
  const listeners = new Set<Listener>();
  const device = {
    vendorId: VENDOR_ID,
    productId: PRODUCT_ID,
    opened: false,
    collections: [{ usagePage: 0xff60, usage: 0x61 }],
    open: vi.fn(async () => {
      device.opened = true;
    }),
    close: vi.fn(async () => {
      device.opened = false;
    }),
    sendReport: vi.fn(async () => undefined),
    addEventListener: (_: string, fn: Listener) => listeners.add(fn),
    removeEventListener: (_: string, fn: Listener) => listeners.delete(fn),
    ...over,
  } as unknown as HidDeviceLike & { open: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn>; sendReport: ReturnType<typeof vi.fn> };
  return {
    device,
    listeners,
    input: (bytes: number[]) => [...listeners].forEach((fn) => fn({ data: new DataView(new Uint8Array(bytes).buffer) } as never)),
  };
}

function fakeHid(devices: HidDeviceLike[], requested: HidDeviceLike[] = []) {
  const byType = new Map<string, Set<Listener>>();
  const of = (type: string) => byType.get(type) ?? byType.set(type, new Set()).get(type)!;
  const listeners = { get size() { return [...byType.values()].reduce((n, set) => n + set.size, 0); } };
  const hid = {
    getDevices: vi.fn(async () => devices),
    requestDevice: vi.fn(async () => requested),
    addEventListener: (type: string, fn: Listener) => of(type).add(fn),
    removeEventListener: (type: string, fn: Listener) => of(type).delete(fn),
  } as unknown as HidLike & { getDevices: ReturnType<typeof vi.fn>; requestDevice: ReturnType<typeof vi.fn> };
  const emit = (type: string, device: HidDeviceLike) => [...of(type)].forEach((fn) => fn({ device } as never));
  return { hid, disconnect: (device: HidDeviceLike) => emit('disconnect', device), connect: (device: HidDeviceLike) => emit('connect', device), listeners };
}

describe('webHidDevice', () => {
  it('ohne WebHID: nicht unterstützt, nichts zu finden, keine Erlaubnis zu holen', async () => {
    const d = webHidDevice(undefined, IDS);
    expect(d.supported).toBe(false);
    expect(await d.find()).toBeNull();
    expect(await d.request!()).toBeNull();
  });

  it('find fragt nur die schon erlaubten Geräte, nie den Dialog', async () => {
    const { hid } = fakeHid([]);
    const d = webHidDevice(hid, IDS);
    expect(d.supported).toBe(true);
    expect(await d.find()).toBeNull();
    expect(hid.getDevices).toHaveBeenCalled();
    expect(hid.requestDevice).not.toHaveBeenCalled();
  });

  it('find nimmt nur die Corne mit dem Raw-HID-Kanal: Kennung und Usage müssen passen', async () => {
    const other = fakeDevice({ vendorId: 1 }).device;
    const keyboardOnly = fakeDevice({ collections: [{ usagePage: 1, usage: 6 }] }).device;
    const { hid } = fakeHid([other, keyboardOnly]);
    expect(await webHidDevice(hid, IDS).find()).toBeNull();
    const ours = fakeDevice();
    const { hid: hid2 } = fakeHid([other, ours.device]);
    expect(await webHidDevice(hid2, IDS).find()).not.toBeNull();
    expect(ours.device.open).toHaveBeenCalled();
  });

  it('die Kennung kommt aus den Daten: jede Tastatur des Registers ist ein Filter, jede andere Kennung (auch mit gleicher Hersteller-Kennung) wird nicht genommen', async () => {
    expect(IDS.length).toBeGreaterThan(0);
    const second = { vendorId: VENDOR_ID + 1, productId: PRODUCT_ID };
    const { hid } = fakeHid([fakeDevice({ productId: PRODUCT_ID + 1 }).device, fakeDevice({ vendorId: second.vendorId }).device]);
    expect(await webHidDevice(hid, IDS).find()).toBeNull();
    expect(await webHidDevice(hid, [...IDS, second]).find()).not.toBeNull();
    await webHidDevice(hid, [...IDS, second]).request!();
    expect(hid.requestDevice).toHaveBeenCalledWith({ filters: [IDS, [second]].flat().map((id) => ({ ...id, usagePage: 0xff60, usage: 0x61 })) });
    expect(await webHidDevice(hid, []).find()).toBeNull(); // ohne bekannte Tastatur findet es keine
  });

  it('ein Gerät, das sich nicht öffnen lässt (belegt), ergibt nichts', async () => {
    const busy = fakeDevice({ open: vi.fn(async () => Promise.reject(new Error('belegt'))) });
    expect(await webHidDevice(fakeHid([busy.device]).hid, IDS).find()).toBeNull();
  });

  it('request zeigt den Dialog mit Kennung und Usage und öffnet das gewählte Gerät', async () => {
    const chosen = fakeDevice();
    const { hid } = fakeHid([], [chosen.device]);
    const transport = await webHidDevice(hid, IDS).request!();
    expect(transport).not.toBeNull();
    expect(hid.requestDevice).toHaveBeenCalledWith({ filters: IDS.map((id) => ({ ...id, usagePage: 0xff60, usage: 0x61 })) });
    expect(await webHidDevice(fakeHid([], []).hid, IDS).request!()).toBeNull(); // nichts gewählt
  });

  it('lässt sich die erste erlaubte Tastatur nicht öffnen (von einem anderen Programm belegt), gilt die nächste', async () => {
    const busy = fakeDevice();
    busy.device.open.mockRejectedValue(new Error('belegt'));
    const free = fakeDevice();
    const transport = await webHidDevice(fakeHid([busy.device, free.device]).hid, IDS).find();
    transport!.send(request('identify'));
    expect(free.device.sendReport).toHaveBeenCalledTimes(1);
  });

  it('ohne bekannte Kennung erscheint kein Dialog', async () => {
    const { hid } = fakeHid([], [fakeDevice().device]);
    expect(await webHidDevice(hid, []).request!()).toBeNull();
    expect(hid.requestDevice).not.toHaveBeenCalled(); // eine leere Liste von Filtern zeigte jedes HID-Gerät
  });

  it('Pakete gehen als Bericht 0 mit 32 Bytes raus und kommen als Bytes an', async () => {
    const k = fakeDevice();
    const t = (await webHidDevice(fakeHid([k.device]).hid, IDS).find())!;
    const got: number[][] = [];
    t.onPacket((p) => got.push([...p]));
    t.send(request('identify'));
    expect(k.device.sendReport).toHaveBeenCalledTimes(1);
    const [id, data] = k.device.sendReport.mock.calls[0]! as [number, Uint8Array];
    expect(id).toBe(0);
    expect(data).toHaveLength(32);
    expect([...data.slice(0, 3)]).toEqual([0x4b, 0x4e, 1]);
    k.input([0x4b, 0x4e, 1]);
    expect(got).toEqual([[0x4b, 0x4e, 1]]);
  });

  it('ein Fehler beim Senden bricht nichts ab', async () => {
    const k = fakeDevice({ sendReport: vi.fn(async () => Promise.reject(new Error('weg'))) });
    const t = (await webHidDevice(fakeHid([k.device]).hid, IDS).find())!;
    expect(() => t.send(request('identify'))).not.toThrow();
    await Promise.resolve();
  });

  it('close: Hörer weg, Gerät geschlossen, danach wird nichts mehr gesendet', async () => {
    const k = fakeDevice();
    const h = fakeHid([k.device]);
    const t = (await webHidDevice(h.hid, IDS).find())!;
    t.close();
    t.close();
    expect(k.device.close).toHaveBeenCalledTimes(1);
    expect(k.listeners.size).toBe(0);
    expect(h.listeners.size).toBe(0);
    t.send(request('identify'));
    expect(k.device.sendReport).not.toHaveBeenCalled();
  });

  it('abgezogen: onClose, nur für dieses Gerät', async () => {
    const k = fakeDevice();
    const h = fakeHid([k.device]);
    const t = (await webHidDevice(h.hid, IDS).find())!;
    let closed = 0;
    t.onClose(() => closed++);
    h.disconnect(fakeDevice().device);
    expect(closed).toBe(0);
    h.disconnect(k.device);
    expect(closed).toBe(1);
    expect(k.listeners.size).toBe(0);
  });

  it('onAvailable meldet nur die Corne, die dazukommt, und hört auf Wunsch auf', () => {
    const h = fakeHid([]);
    const d = webHidDevice(h.hid, IDS);
    let n = 0;
    const stop = d.onAvailable!(() => n++);
    h.connect(fakeDevice().device);
    h.connect(fakeDevice({ vendorId: 1 }).device);
    expect(n).toBe(1);
    stop();
    h.connect(fakeDevice().device);
    expect(n).toBe(1);
    expect(h.listeners.size).toBe(0);
    expect(webHidDevice(undefined, IDS).onAvailable!(() => undefined)()).toBeUndefined();
  });
});

describe('browserWebHid', () => {
  it('liest navigator.hid: ohne WebHID nicht unterstützt, mit WebHID unterstützt', () => {
    const had = Object.getOwnPropertyDescriptor(navigator, 'hid');
    expect(browserWebHid().supported).toBe(false);
    Object.defineProperty(navigator, 'hid', { value: fakeHid([]).hid, configurable: true });
    expect(browserWebHid().supported).toBe(true);
    if (had) Object.defineProperty(navigator, 'hid', had);
    else delete (navigator as { hid?: unknown }).hid;
  });
});
