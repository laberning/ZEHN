import { describe, expect, it } from 'vitest';
import { PACKET_SIZE, PROTOCOL, request } from '../domain/keyboardProtocol.ts';
import type { KeyboardDevice, KeyboardIdentity, KeyboardState, KeyboardTransport } from '../domain/keyboardState.ts';
import { memoryRepository } from '../platform/memoryRepository.ts';
import { fixedEnv, profile, soundRecorder } from '../test/factories.ts';
import { DEFAULT_IDENTITY, corneStore, fakeTransport, label, layerState, packetOf, unknownPacket } from '../test/keyboard.ts';
import { ANSWER_MS, ORDER_SECONDS, RENEW_MS, SEARCH_MS, keepConnected, openLink, type KeyboardLink } from './keyboardLink.ts';
import type { LinkEnv } from './ports.ts';
import { createGameStore } from './store.ts';

/** Gesteuerte Zeit und Sichtbarkeit */
function fakeEnv() {
  let now = 0;
  let hidden = false;
  const timers = new Map<number, { at: number; every?: number; fn: () => void }>();
  const watchers = new Set<() => void>();
  let id = 0;
  const env: LinkEnv = {
    every(ms, fn) {
      const key = id++;
      timers.set(key, { at: now + ms, every: ms, fn });
      return () => timers.delete(key);
    },
    after(ms, fn) {
      const key = id++;
      timers.set(key, { at: now + ms, fn });
      return () => timers.delete(key);
    },
    hidden: () => hidden,
    onVisibility(fn) {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
  };
  return {
    env,
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [key, t] = next;
        now = t.at;
        if (t.every) t.at += t.every;
        else timers.delete(key);
        t.fn();
      }
      now = end;
    },
    setHidden(value: boolean) {
      hidden = value;
      for (const w of [...watchers]) w();
    },
    pending: () => timers.size,
  };
}

const events = () => {
  const states: (KeyboardState | null)[] = [];
  const identities: (KeyboardIdentity | null)[] = [];
  const ends: string[] = [];
  return {
    states,
    identities,
    ends,
    onState: (s: KeyboardState | null) => states.push(s),
    onIdentity: (i: KeyboardIdentity | null) => identities.push(i),
    quiet: 0,
    onQuiet() {
      this.quiet++;
    },
    onEnd: (r: 'foreign' | 'mute' | 'lost') => ends.push(r),
  };
};

describe('openLink: Ausweis und Zustand zuerst', () => {
  it('fragt zuerst nach dem Ausweis, dann nach dem Zustand; ohne Bild wird nichts bestellt', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev);
    expect(k.log()).toEqual(['I']);
    expect(ev.states).toEqual([]);
    k.identify();
    expect(k.log()).toEqual(['I', 'G']);
    expect(ev.identities).toEqual([DEFAULT_IDENTITY]);
    expect(ev.states).toEqual([]); // „verbunden“ erst mit dem Zustand
    k.answer(layerState([], [2]));
    expect(ev.states).toEqual([layerState([], [2])]);
    advance(60_000);
    expect(k.log()).toEqual(['I', 'G']);
    expect(pending()).toBe(0);
  });

  it('mit Bild von Anfang an: nach dem Zustand sofort bestellen (ohne zweites get_state), alle 5 Sekunden erneuern', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    openLink(k.t, env, events(), true);
    k.ready();
    expect(k.log()).toEqual(['I', 'G', `S${ORDER_SECONDS}`]);
    advance(RENEW_MS);
    advance(RENEW_MS);
    expect(k.log()).toEqual(['I', 'G', 'S10', 'S10', 'S10']);
  });

  it('der Bedarf kommt später: zuerst get_state, dann bestellen', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const link = openLink(k.t, env, events());
    k.ready();
    link.want(true);
    expect(k.log()).toEqual(['I', 'G', 'G', 'S10']);
    link.want(true); // schon bestellt: nichts Neues
    advance(RENEW_MS);
    expect(k.log()).toEqual(['I', 'G', 'G', 'S10', 'S10']);
  });

  it('der Bedarf kommt vor dem Zustand: bestellt wird erst mit dem Zustand', () => {
    const { env } = fakeEnv();
    const k = fakeTransport();
    const link = openLink(k.t, env, events());
    link.want(true);
    k.identify();
    expect(k.log()).toEqual(['I', 'G']);
    k.answer();
    expect(k.log()).toEqual(['I', 'G', 'S10']);
  });

  it('jede Meldung ändert den Zustand; Antworten und Meldungen jeder Art zählen, auch Protokollfassungen über 1', () => {
    const { env } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev);
    k.ready();
    k.ordered(layerState([], [2]));
    k.message(layerState([3], [2]));
    k.message(layerState([], [], { mods: 0x02 }), 2);
    k.message(layerState([1]), 255);
    expect(ev.states.map((s) => s && [s.layers, s.lockedLayers, s.mods])).toEqual([[0, 0, 0], [4, 4, 0], [12, 4, 0], [0, 0, 2], [2, 0, 0]]);
  });

  it('Pakete, um die ZEHN nicht gebeten hat, bringen nichts durcheinander', () => {
    const { env } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev);
    k.foreignPacket(); // ohne Kennung
    k.raw(new Uint8Array(PACKET_SIZE)); // VIA-artig, leer
    k.message(layerState([2])); // vor dem Ausweis: noch keine bekannte Tastatur
    expect(ev.states).toEqual([]);
    k.identify();
    k.raw(unknownPacket(9)); // Antwort an ein anderes Programm auf einen unbekannten Befehl
    k.raw(packetOf('unknown', 'unknown', {}, 1, 4)); // zu kurz für den Inhalt
    k.raw(Uint8Array.from([...PROTOCOL.magic, 0x42, 1])); // eine Art, die wir nicht kennen
    k.identify({ layout_name: 'Anders' }); // noch ein Ausweis (Antwort an ein anderes Programm)
    expect(ev.identities).toHaveLength(1);
    expect(ev.states).toEqual([]);
    k.answer();
    k.raw(unknownPacket(7));
    k.raw(Uint8Array.from([...PROTOCOL.magic, 0x42, 1]));
    k.identify({ layout_name: 'Anders' });
    expect(ev.states).toHaveLength(1);
    expect(ev.ends).toEqual([]);
  });

  it('eine Meldung, die ein anderes Programm bestellt hat, hält den Zustand aktuell, auch ohne eigenen Bedarf', () => {
    const { env } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev);
    k.ready();
    k.message(layerState([], [2]));
    expect(ev.states.at(-1)).toEqual(layerState([], [2]));
    expect(k.log()).toEqual(['I', 'G']);
  });

  it('eine andere Firmware antwortet nicht: nach 2 Sekunden „foreign“, geschlossen, nichts bestellt', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.foreignPacket(); // ein Paket ohne Kennung zählt nicht
    advance(ANSWER_MS);
    expect(ev.ends).toEqual(['foreign']);
    expect(k.t.closed).toBe(true);
    expect(k.log()).toEqual(['I']);
    expect(ev.states).toEqual([null]);
    expect(ev.identities).toEqual([null]);
    expect(pending()).toBe(0);
  });

  it('ein Zustand ohne Ausweis genügt nicht: Die Tastatur gilt nicht als verbunden', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.answer();
    k.message(layerState([2]));
    advance(ANSWER_MS);
    expect(ev.ends).toEqual(['foreign']);
    expect(ev.states.filter((s) => s !== null)).toEqual([]);
    expect(k.log()).toEqual(['I']);
  });

  it('ein Ausweis, aber kein Zustand (Antwort auf get_state bleibt aus): nach 2 Sekunden „mute“, nie ein Zustand, nie bestellt', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.identify();
    advance(ANSWER_MS - 1);
    expect(ev.ends).toEqual([]);
    k.raw(unknownPacket(2)); // die Firmware kennt get_state nicht
    advance(1);
    expect(ev.ends).toEqual(['mute']);
    expect(ev.states).toEqual([null]);
    expect(k.log()).toEqual(['I', 'G']);
    expect(k.t.closed).toBe(true);
    expect(pending()).toBe(0);
  });

  it('close: schließen, Ausweis und Zustand weg, keine Zeitgeber mehr, nie abbestellt; ein zweites close tut nichts', () => {
    const { env, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    const link = openLink(k.t, env, ev, true);
    k.ready();
    link.close();
    link.close();
    expect(k.log()).toEqual(['I', 'G', 'S10']);
    expect(k.t.closed).toBe(true);
    expect(ev.states.at(-1)).toBeNull();
    expect(ev.identities.at(-1)).toBeNull();
    expect(ev.ends).toEqual([]); // vom Schließen selbst kommt keine Meldung
    expect(pending()).toBe(0);
    const before = ev.states.length;
    k.message(layerState([2])); // Nachzügler ändern nichts mehr
    expect(ev.states).toHaveLength(before);
  });

  it('endet die Verbindung von außen: Zustand und Ausweis weg, Meldung „lost“, nichts mehr senden', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.ready();
    k.lose();
    expect(ev.ends).toEqual(['lost']);
    expect(ev.states.at(-1)).toBeNull();
    expect(ev.identities.at(-1)).toBeNull();
    advance(RENEW_MS * 2);
    expect(k.log()).toEqual(['I', 'G', 'S10']);
    expect(pending()).toBe(0);
  });

  it('die Pakete sind die der Beschreibung', () => {
    const { env } = fakeEnv();
    const k = fakeTransport();
    openLink(k.t, env, events(), true);
    k.ready();
    expect(k.sent).toEqual([request('identify'), request('get_state'), request('subscribe', 10)]);
  });
});

describe('openLink: geschlossen, während ein Hörer eine Meldung bekommt', () => {
  it('mit dem Ausweis oder dem ersten Zustand: danach wird nichts gesendet oder bestellt, kein Zeitgeber bleibt', () => {
    for (const at of ['onIdentity', 'onState'] as const) {
      const { env, pending } = fakeEnv();
      const k = fakeTransport();
      const link: KeyboardLink = openLink(k.t, env, { ...events(), [at]: () => link.close() }, true);
      k.identify();
      k.answer();
      link.want(true);
      expect(k.t.closed, at).toBe(true);
      expect(k.log(), at).toEqual(at === 'onIdentity' ? ['I'] : ['I', 'G']);
      expect(pending(), at).toBe(0);
    }
  });
});

describe('openLink: Bestellung nach Bedarf, nie abbestellt', () => {
  /** Alles, was bis jetzt gesendet wurde, enthält nie ein Abbestellen (subscribe 0) */
  const neverUnsubscribed = (k: ReturnType<typeof fakeTransport>) => expect(k.log()).not.toContain('S0');

  it('fällt der Bedarf weg, hört das Erneuern beim nächsten Takt auf; der Zustand gilt als veraltet; es wird nie abbestellt', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    const link = openLink(k.t, env, ev, true);
    k.ready();
    k.ordered();
    advance(2000);
    link.want(false);
    expect(ev.states.at(-1)).not.toBeNull(); // der Bildschirm kann gleich wieder ein Bild haben
    advance(RENEW_MS);
    expect(ev.states.at(-1)).toBeNull();
    advance(60_000);
    expect(k.log()).toEqual(['I', 'G', 'S10']); // seit der ersten Bestellung nichts mehr
    neverUnsubscribed(k);
    expect(pending()).toBe(0);
  });

  it('die Bestellung endet spätestens zehn Sekunden nach dem letzten Gebrauch', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const link = openLink(k.t, env, events(), true);
    k.ready();
    // Die Zeit jeder Bestellung mitschreiben
    let now = 0;
    const times: number[] = [];
    const orig = k.t.send;
    k.t.send = (p) => {
      if (label(p) === 'S10') times.push(now);
      orig(p);
    };
    const step = (ms: number) => {
      advance(ms);
      now += ms;
    };
    link.want(true);
    for (let i = 0; i < 7; i++) step(1000); // 7 Sekunden in Gebrauch
    link.want(false); // letzter Gebrauch bei 7 s
    for (let i = 0; i < 30; i++) step(1000);
    const lastOrder = Math.max(...times, 0);
    expect(lastOrder).toBeLessThanOrEqual(7000);
    expect(lastOrder + ORDER_SECONDS * 1000).toBeLessThanOrEqual(7000 + 10_000);
  });

  it('wechselt der Bildschirm (Bild weg und gleich wieder da, noch vor dem nächsten Takt), ändert sich nichts: nichts neu bestellt, Zustand bleibt', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    const link = openLink(k.t, env, ev, true);
    k.ready();
    const states = ev.states.length;
    link.want(false);
    link.want(true);
    expect(k.log()).toEqual(['I', 'G', 'S10']);
    expect(ev.states).toHaveLength(states);
    advance(RENEW_MS);
    expect(k.log()).toEqual(['I', 'G', 'S10', 'S10']);
  });

  it('nach einer ausgelaufenen Bestellung beginnt der neue Bedarf mit get_state, dann subscribe', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const link = openLink(k.t, env, events(), true);
    k.ready();
    link.want(false);
    advance(RENEW_MS);
    advance(RENEW_MS);
    link.want(true);
    expect(k.log()).toEqual(['I', 'G', 'S10', 'G', 'S10']);
    advance(RENEW_MS);
    expect(k.log().at(-1)).toBe('S10');
    neverUnsubscribed(k);
  });

  it('im Hintergrund der Seite: nicht erneuern, Zustand veraltet, nicht abbestellen; zurück: get_state, dann bestellen', () => {
    const { env, advance, setHidden } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.ready();
    setHidden(true);
    expect(ev.states.at(-1)).toBeNull();
    advance(20_000);
    expect(k.log()).toEqual(['I', 'G', 'S10']);
    setHidden(false);
    expect(k.log()).toEqual(['I', 'G', 'S10', 'G', 'S10']);
    advance(RENEW_MS);
    expect(k.log().at(-1)).toBe('S10');
    neverUnsubscribed(k);
  });

  it('im Hintergrund geöffnet: erst bei der Rückkehr bestellen; ohne Bedarf kommt nach der Rückkehr nichts', () => {
    const { env, setHidden } = fakeEnv();
    setHidden(true);
    const k = fakeTransport();
    const link = openLink(k.t, env, events(), true);
    k.ready();
    expect(k.log()).toEqual(['I', 'G']);
    setHidden(false);
    expect(k.log()).toEqual(['I', 'G', 'G', 'S10']);
    link.want(false);
    setHidden(true);
    setHidden(false);
    expect(k.log()).toEqual(['I', 'G', 'G', 'S10']);
  });

  it('der Wechsel der Sichtbarkeit vor dem Zustand ändert nichts', () => {
    const { env, setHidden } = fakeEnv();
    const k = fakeTransport();
    openLink(k.t, env, events(), true);
    setHidden(true);
    setHidden(false);
    expect(k.log()).toEqual(['I']);
  });
});

describe('openLink: bleibt die Antwort aus, verfällt der Zustand', () => {
  it('antwortet die Tastatur nicht mehr auf die erneuerte Bestellung: nach 2 Sekunden Zustand weg (onQuiet), weiter erneuern, der nächste Zustand gilt', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.ready(layerState([], [2]));
    k.ordered(layerState([], [2]));
    advance(RENEW_MS); // erneuert, die Tastatur schweigt (schläft, VIA hat die Antwort genommen)
    advance(ANSWER_MS - 1);
    expect(ev.states.at(-1)).toEqual(layerState([], [2]));
    advance(1);
    expect(ev.states.at(-1)).toBeNull(); // kein Schloss mehr aus einem alten Zustand
    expect(ev.quiet).toBe(1);
    expect(ev.ends).toEqual([]);
    advance(RENEW_MS - ANSWER_MS);
    expect(k.log().filter((l) => l === 'S10')).toHaveLength(3); // es wird weiter erneuert, nie abbestellt
    k.ordered(layerState()); // die Antwort auf die dritte Bestellung
    expect(ev.states.at(-1)).toEqual(layerState());
    advance(ANSWER_MS);
    expect(ev.quiet).toBe(1);
    expect(ev.states.at(-1)).toEqual(layerState());
  });

  it('eine Meldung zwischen Bestellung und Zeitgrenze zählt als Antwort', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.ready();
    advance(ANSWER_MS - 1);
    k.message(layerState([3]));
    advance(RENEW_MS);
    expect(ev.quiet).toBe(0);
    expect(ev.states.at(-1)).toEqual(layerState([3]));
  });

  it('schweigt die Tastatur dauerhaft: höchstens eine Bestellung alle 5 Sekunden (12 je Minute), nie get_state oder identify im Takt, die Verbindung bleibt offen', () => {
    const { env, advance } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    openLink(k.t, env, ev, true);
    k.ready();
    const before = k.log().length;
    advance(60_000);
    const sent = k.log().slice(before);
    expect(sent).toEqual(Array(60_000 / RENEW_MS).fill('S10'));
    expect(ev.ends).toEqual([]);
    expect(ev.states.slice(1).every((s) => s === null)).toBe(true); // nur der erste Zustand, danach veraltet
  });

  it('Bild weg und gleich wieder da (Übung, dann Spielhalle) während der Wartezeit: keine zweite Wartezeit, kein neues Paket; die Antwort zählt', () => {
    const { env, advance, pending } = fakeEnv();
    const k = fakeTransport();
    const ev = events();
    const link = openLink(k.t, env, ev, true);
    k.ready();
    advance(500);
    link.want(false);
    link.want(true);
    expect(pending()).toBe(2); // Takt und eine Wartezeit
    advance(ANSWER_MS - 600);
    k.ordered();
    advance(ANSWER_MS);
    expect(ev.quiet).toBe(0);
    expect(k.log()).toEqual(['I', 'G', 'S10']);
  });

  it('Seite im Hintergrund oder geschlossen während der Wartezeit: keine Wartezeit feuert danach', () => {
    for (const leave of ['hidden', 'close', 'lost'] as const) {
      const { env, advance, pending, setHidden } = fakeEnv();
      const k = fakeTransport();
      const ev = events();
      const link = openLink(k.t, env, ev, true);
      k.ready();
      advance(ANSWER_MS / 2);
      if (leave === 'hidden') setHidden(true);
      else if (leave === 'close') link.close();
      else k.lose();
      expect(pending()).toBe(0);
      advance(60_000);
      expect(ev.quiet).toBe(0);
      expect(k.log()).toEqual(['I', 'G', 'S10']);
    }
  });
});

describe('keepConnected', () => {
  async function setup(keyboard: 'standard' | 'corne', device: Partial<KeyboardDevice> & { finds?: (KeyboardTransport | null)[] } = {}) {
    const store = createGameStore({ repo: memoryRepository([profile({ keyboard })]), sound: soundRecorder(), env: fixedEnv() });
    await store.getState().init();
    store.getState().selectProfile('p1');
    const time = fakeEnv();
    const finds = device.finds ?? [];
    let calls = 0;
    const dev: KeyboardDevice = {
      supported: device.supported ?? true,
      find: async () => {
        calls++;
        return finds.shift() ?? null;
      },
    };
    const stop = keepConnected(store, dev, time.env);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    await flush();
    return { store, time, stop, flush, finds, calls: () => calls };
  }

  it('mit einer Corne verbindet es still und legt den Zustand in den Store; ohne Zustand ist er null', async () => {
    const k = fakeTransport();
    const { store, flush } = await setup('corne', { finds: [k.t] });
    expect(store.getState().keyboardState).toBeNull();
    k.ready();
    k.message(layerState([3]));
    await flush();
    expect(store.getState().keyboardState).toMatchObject({ topLayer: 3, layers: 8 });
  });

  it('mit der normalen Tastatur oder wenn der Weg nicht geht, wird nicht einmal gesucht', async () => {
    const k = fakeTransport();
    const normal = await setup('standard', { finds: [k.t] });
    expect(normal.calls()).toBe(0);
    const unsupported = await setup('corne', { finds: [fakeTransport().t], supported: false });
    expect(unsupported.calls()).toBe(0);
  });

  it('findet es nichts, sucht es alle 10 Sekunden weiter', async () => {
    const k = fakeTransport();
    const { time, flush, calls } = await setup('corne', { finds: [null, null, k.t] });
    expect(calls()).toBe(1);
    time.advance(SEARCH_MS);
    await flush();
    expect(calls()).toBe(2);
    time.advance(SEARCH_MS);
    await flush();
    expect(calls()).toBe(3);
    expect(k.log()).toEqual(['I']);
  });

  it('im Hintergrund wird nicht gesucht', async () => {
    const { time, flush, calls } = await setup('corne', { finds: [null, null] });
    time.setHidden(true);
    time.advance(SEARCH_MS);
    await flush();
    expect(calls()).toBe(1);
    time.setHidden(false);
    time.advance(SEARCH_MS);
    await flush();
    expect(calls()).toBe(2);
  });

  it('endet die Verbindung, sucht es von vorn und der Zustand ist weg', async () => {
    const first = fakeTransport();
    const second = fakeTransport();
    const { store, time, flush, calls } = await setup('corne', { finds: [first.t, second.t] });
    first.ready();
    first.message(layerState([2]));
    first.lose();
    expect(store.getState().keyboardState).toBeNull();
    time.advance(SEARCH_MS);
    await flush();
    expect(calls()).toBe(2);
    second.ready();
    expect(store.getState().keyboardState).not.toBeNull();
  });

  it('eine andere Firmware wird einmal erkannt und nicht wieder versucht', async () => {
    const foreign = fakeTransport();
    const { store, time, flush, calls } = await setup('corne', { finds: [foreign.t, fakeTransport().t] });
    time.advance(2000);
    time.advance(SEARCH_MS * 3);
    await flush();
    expect(calls()).toBe(1);
    expect(foreign.t.closed).toBe(true);
    expect(store.getState().keyboardState).toBeNull();
  });

  it('wechselt der Agent zu einer anderen Tastatur, wird geschlossen (nie abbestellt) und der Zustand gelöscht', async () => {
    const k = fakeTransport();
    const { store, flush } = await setup('corne', { finds: [k.t] });
    k.ready();
    k.message(layerState([2]));
    await flush();
    expect(store.getState().keyboardState).not.toBeNull();
    store.getState().logout();
    expect(k.t.closed).toBe(true);
    expect(k.log()).not.toContain('S0');
    expect(store.getState().keyboardState).toBeNull();
  });

  it('kommt der Weg erst nach dem Wechsel zurück, wird er gleich wieder geschlossen', async () => {
    const k = fakeTransport();
    const store = await corneStore();
    const time = fakeEnv();
    let release: (t: KeyboardTransport) => void = () => undefined;
    keepConnected(store, { supported: true, find: () => new Promise((r) => (release = r)) }, time.env);
    store.getState().logout();
    release(k.t);
    await new Promise((r) => setTimeout(r, 0));
    expect(k.t.closed).toBe(true);
    expect(k.sent).toEqual([]);
  });

  it('wechselt man während der Suche zu einem Agenten, der getrennt hat, bleibt der Knopf zum Verbinden da (Status „idle“)', async () => {
    const k = fakeTransport();
    const detached = profile({ id: 'p2', keyboard: 'corne' });
    detached.settings.keyboardDetached = true;
    const store = await corneStore(profile({ keyboard: 'corne' }), detached);
    let release: (t: KeyboardTransport) => void = () => undefined;
    keepConnected(store, { supported: true, find: () => new Promise((r) => (release = r)) }, fakeEnv().env);
    store.getState().logout();
    store.getState().selectProfile('p2');
    release(k.t);
    await new Promise((r) => setTimeout(r, 0));
    expect(k.t.closed).toBe(true);
    expect(store.getState().keyboardLink).toBe('idle');
  });

  it('meldet der Weg ein neues Gerät, wird auch nach „keine passende Firmware“ und „meldet keine Ebenen“ wieder gesucht', async () => {
    for (const reason of ['foreign', 'mute'] as const) {
      const [first, second] = [fakeTransport(), fakeTransport()];
      const finds = [first.t, second.t];
      const store = await corneStore();
      const time = fakeEnv();
      let appear = (): void => undefined;
      keepConnected(store, { supported: true, find: async () => finds.shift() ?? null, onAvailable: (fn) => ((appear = fn), () => undefined) }, time.env);
      await new Promise((r) => setTimeout(r, 0));
      if (reason === 'mute') first.identify();
      time.advance(ANSWER_MS);
      expect(store.getState().keyboardLink, reason).toBe('foreign');
      appear();
      await new Promise((r) => setTimeout(r, 0));
      expect(second.log(), reason).toEqual(['I']);
    }
  });

  it('ein Fehler beim Suchen zählt wie „nicht da“', async () => {
    const store = await corneStore();
    const time = fakeEnv();
    let calls = 0;
    keepConnected(store, { supported: true, find: () => (calls++ === 0 ? Promise.reject(new Error('gesperrt')) : Promise.resolve(null)) }, time.env);
    await new Promise((r) => setTimeout(r, 0));
    time.advance(SEARCH_MS);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(2);
  });

  it('die zurückgegebene Funktion beendet alles', async () => {
    const k = fakeTransport();
    const { store, stop, time } = await setup('corne', { finds: [k.t] });
    k.ready();
    stop();
    expect(k.t.closed).toBe(true);
    expect(store.getState().keyboardState).toBeNull();
    expect(time.pending()).toBe(0);
    store.getState().logout();
    store.getState().selectProfile('p1'); // nach dem Beenden reagiert nichts mehr
  });
});

describe('keepConnected: Ausweis, Bedarf und „Ebenen live“', () => {
  async function setup(finds: (KeyboardTransport | null)[]) {
    const store = await corneStore();
    const time = fakeEnv();
    const stop = keepConnected(store, { supported: true, find: async () => finds.shift() ?? null }, time.env);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    await flush();
    return { store, time, stop, flush, link: () => store.getState().keyboardLink };
  }

  it('der Ausweis liegt im Store: Name, Fassungsnummer, Kennzahl und Zahl der Ebenen; „live“ erst mit dem Zustand', async () => {
    const k = fakeTransport();
    const { store, link } = await setup([k.t]);
    expect(link()).toBe('connecting');
    k.identify();
    expect(store.getState().keyboardIdentity).toEqual(DEFAULT_IDENTITY);
    expect(link()).toBe('connecting'); // noch kein Zustand gelesen
    expect(store.getState().keyboardState).toBeNull();
    k.answer(layerState([], [2]));
    expect(link()).toBe('live');
    expect(store.getState().keyboardState).toEqual(layerState([], [2]));
  });

  it('antwortet die Tastatur auf get_state nicht, steht nie „live“; der Zustand bleibt leer (die Erkennung aus den Fehlern bleibt an)', async () => {
    const k = fakeTransport();
    const { store, time, link } = await setup([k.t]);
    k.identify();
    time.advance(ANSWER_MS);
    expect(link()).toBe('foreign');
    expect(store.getState().keyboardState).toBeNull();
    expect(store.getState().keyboardIdentity).toBeNull();
    expect(k.t.closed).toBe(true);
  });

  it('schweigt die Tastatur auf die erneuerte Bestellung, steht nicht mehr „live“, der Zustand ist weg (Erkennung aus den Fehlern); mit der nächsten Antwort wieder „live“', async () => {
    const k = fakeTransport();
    const { store, time, link } = await setup([k.t]);
    store.getState().wantKeyboard();
    k.ready(layerState([], [2]));
    k.ordered(layerState([], [2]));
    expect(link()).toBe('live');
    time.advance(RENEW_MS + ANSWER_MS);
    expect(link()).toBe('connecting');
    expect(store.getState().keyboardState).toBeNull();
    expect(store.getState().keyboardIdentity).not.toBeNull(); // die Verbindung bleibt offen
    time.advance(RENEW_MS - ANSWER_MS);
    k.ordered(layerState());
    expect(link()).toBe('live');
    expect(store.getState().keyboardState).toEqual(layerState());
    expect(k.log()).not.toContain('S0');
  });

  it('schweigt die Tastatur dauerhaft, steht ruhig „Verbinde …“: kein Blinken im Takt, der Store ändert sich nach der ersten stillen Runde nicht mehr', async () => {
    const k = fakeTransport();
    const { store, time, link } = await setup([k.t]);
    store.getState().wantKeyboard();
    k.ready();
    time.advance(ANSWER_MS);
    expect(link()).toBe('connecting');
    let changes = 0;
    const stop = store.subscribe(() => changes++);
    time.advance(60_000);
    stop();
    expect(changes).toBe(0);
    expect(link()).toBe('connecting');
  });

  it('Ausweis ohne Zustand: „foreign“; nicht im Takt erneut versucht, aber beim nächsten Bild noch einmal', async () => {
    const mute = fakeTransport();
    const again = fakeTransport();
    const { store, time, flush, link } = await setup([mute.t, again.t]);
    const first = store.getState().wantKeyboard();
    mute.identify();
    time.advance(ANSWER_MS);
    expect(link()).toBe('foreign');
    time.advance(SEARCH_MS * 3);
    await flush();
    expect(link()).toBe('foreign'); // keine Schleife
    const other = store.getState().wantKeyboard(); // ein zweites Bild neben dem ersten ist kein neuer Bedarf
    await flush();
    expect(link()).toBe('foreign');
    first();
    other();
    store.getState().wantKeyboard(); // ein neuer Bildschirm mit Tastaturbild
    await flush();
    expect(link()).toBe('connecting');
    again.ready();
    expect(link()).toBe('live');
  });

  it('ein Paket mit der Kennung, aber ohne Ausweis: „foreign“', async () => {
    const k = fakeTransport();
    const { time, link } = await setup([k.t]);
    k.answer();
    time.advance(ANSWER_MS);
    expect(link()).toBe('foreign');
  });

  it('bestellt wird nur, solange ein Bild dem Zustand folgt: ohne Bild nichts, mit Bild bestellen und erneuern, nach dem Bild läuft es aus', async () => {
    const k = fakeTransport();
    const { store, time } = await setup([k.t]);
    k.ready();
    time.advance(30_000);
    expect(k.log()).toEqual(['I', 'G']); // kein Bild: keine Bestellung
    const release = store.getState().wantKeyboard();
    expect(k.log()).toEqual(['I', 'G', 'G', 'S10']);
    time.advance(RENEW_MS);
    expect(k.log().at(-1)).toBe('S10');
    release();
    release(); // zweimal abmelden zählt einmal
    expect(store.getState().keyboardWanted).toBe(0);
    const sent = k.sent.length;
    time.advance(RENEW_MS * 4);
    expect(k.sent).toHaveLength(sent);
    expect(k.log()).not.toContain('S0');
    expect(store.getState().keyboardState).toBeNull(); // veraltet, solange niemand bestellt
  });

  it('zwei Bilder zugleich: bestellt wird, bis das letzte weg ist', async () => {
    const k = fakeTransport();
    const { store, time } = await setup([k.t]);
    k.ready();
    const a = store.getState().wantKeyboard();
    const b = store.getState().wantKeyboard();
    expect(k.log().filter((l) => l === 'S10')).toHaveLength(1);
    a();
    time.advance(RENEW_MS);
    expect(k.log().filter((l) => l === 'S10')).toHaveLength(2);
    b();
    time.advance(RENEW_MS * 3);
    expect(k.log().filter((l) => l === 'S10')).toHaveLength(2);
  });

  it('war schon ein Bild da, bevor die Tastatur gefunden wurde, wird gleich nach dem Zustand bestellt', async () => {
    const store = await corneStore();
    store.getState().wantKeyboard();
    const k = fakeTransport();
    keepConnected(store, { supported: true, find: async () => k.t }, fakeEnv().env);
    await new Promise((r) => setTimeout(r, 0));
    k.ready();
    expect(k.log()).toEqual(['I', 'G', 'S10']);
  });

  it('gleiche Meldungen ändern den Store nicht (kein Flackern); jede echte Änderung schon', async () => {
    const k = fakeTransport();
    const { store } = await setup([k.t]);
    k.ready(layerState([2]));
    const first = store.getState().keyboardState;
    let changes = 0;
    const stop = store.subscribe((s, prev) => {
      if (s.keyboardState !== prev.keyboardState) changes++;
    });
    k.message(layerState([2]));
    k.ordered(layerState([2]));
    k.message(layerState([2], [], { mods: 0 }));
    expect(changes).toBe(0);
    expect(store.getState().keyboardState).toBe(first);
    k.message(layerState([2], [], { mods: 0x02 }));
    expect(changes).toBe(1);
    stop();
  });

  it('endet die Verbindung, sind Ausweis und Zustand weg', async () => {
    const k = fakeTransport();
    const { store } = await setup([k.t]);
    k.ready();
    k.lose();
    expect(store.getState().keyboardIdentity).toBeNull();
    expect(store.getState().keyboardState).toBeNull();
  });
});

describe('keepConnected: Anzeige im Bild und Verbinden per Klick', () => {
  async function setup(opts: { keyboard?: 'standard' | 'corne'; supported?: boolean; finds?: (KeyboardTransport | null)[]; requests?: (KeyboardTransport | null)[]; withRequest?: boolean; detached?: boolean } = {}) {
    const base = profile({ keyboard: opts.keyboard ?? 'corne' });
    const p = opts.detached ? { ...base, settings: { ...base.settings, keyboardDetached: true } } : base;
    const store = createGameStore({ repo: memoryRepository([p]), sound: soundRecorder(), env: fixedEnv() });
    await store.getState().init();
    store.getState().selectProfile('p1');
    const time = fakeEnv();
    const finds = opts.finds ?? [];
    const requests = opts.requests ?? [];
    const calls = { find: 0, request: 0 };
    let appeared: () => void = () => undefined;
    const dev: KeyboardDevice = {
      supported: opts.supported ?? true,
      find: async () => (calls.find++, finds.shift() ?? null),
      onAvailable: (fn) => ((appeared = fn), () => undefined),
      ...(opts.withRequest === false ? {} : { request: async () => (calls.request++, requests.shift() ?? null) }),
    };
    const stop = keepConnected(store, dev, time.env);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    await flush();
    return { store, time, stop, flush, calls, appear: () => appeared(), link: () => store.getState().keyboardLink, detached: () => store.getState().current?.settings.keyboardDetached };
  }

  it('ohne Corne oder ohne unterstützten Weg: nichts anzubieten, nie ein Dialog', async () => {
    const normal = await setup({ keyboard: 'standard' });
    expect(normal.link()).toBe('off');
    const unsupported = await setup({ supported: false });
    expect(unsupported.link()).toBe('off');
    await unsupported.store.getState().connectKeyboard();
    expect(unsupported.calls.request).toBe(0);
  });

  it('nichts gefunden: „idle“ (Knopf), und die Suche fragt nie nach einer Erlaubnis', async () => {
    const { link, time, flush, calls } = await setup();
    expect(link()).toBe('idle');
    for (let i = 0; i < 3; i++) {
      time.advance(SEARCH_MS);
      await flush();
    }
    expect(calls.find).toBe(4);
    expect(calls.request).toBe(0);
  });

  it('still gefunden: verbindet, dann „live“ mit der ersten Antwort', async () => {
    const k = fakeTransport();
    const { link, flush } = await setup({ finds: [k.t] });
    expect(link()).toBe('connecting');
    k.ready();
    await flush();
    expect(link()).toBe('live');
  });

  it('der Klick holt die Erlaubnis; schon erlaubte Geräte verbinden ohne Dialog', async () => {
    const asked = fakeTransport();
    const first = await setup({ requests: [asked.t] });
    expect(first.calls.request).toBe(0);
    await first.store.getState().connectKeyboard();
    expect(first.calls.request).toBe(1);
    asked.ready();
    expect(first.link()).toBe('live');

    const known = fakeTransport();
    const second = await setup({ finds: [null, known.t] });
    await second.store.getState().connectKeyboard();
    expect(second.calls.request).toBe(0);
    known.ready();
    expect(second.link()).toBe('live');
  });

  it('bricht der Nutzer den Dialog ab, bleibt es beim Knopf', async () => {
    const { store, link, calls } = await setup({ requests: [null] });
    await store.getState().connectKeyboard();
    expect(calls.request).toBe(1);
    expect(link()).toBe('idle');
  });

  it('ein Weg ohne Dialog (Emulator) verbindet über die stille Suche', async () => {
    const k = fakeTransport();
    const { store, link, calls } = await setup({ withRequest: false, finds: [null, k.t] });
    await store.getState().connectKeyboard();
    expect(calls.request).toBe(0);
    k.ready();
    expect(link()).toBe('live');
  });

  it('Trennen schließt, merkt es sich im Profil und sucht nicht mehr; Verbinden hebt es auf', async () => {
    const k = fakeTransport();
    const { store, link, time, flush, calls, detached } = await setup({ finds: [k.t], requests: [fakeTransport().t] });
    k.ready();
    await store.getState().disconnectKeyboard();
    expect(detached()).toBe(true);
    expect(k.t.closed).toBe(true);
    expect(store.getState().keyboardState).toBeNull();
    expect(link()).toBe('idle');
    const finds = calls.find;
    time.advance(SEARCH_MS * 3);
    await flush();
    expect(calls.find).toBe(finds);
    expect(calls.request).toBe(0);
    await store.getState().connectKeyboard();
    expect(detached()).toBe(false);
    expect(calls.request).toBe(1);
  });

  /** Ein Weg, dessen stille Suche hängt, bis der Test sie beantwortet */
  async function slowSearch(requested: KeyboardTransport | null) {
    const base = profile({ keyboard: 'corne' });
    const repo = memoryRepository([base, { ...base, id: 'p2', settings: { ...base.settings, keyboardDetached: true } }]);
    const store = createGameStore({ repo, sound: soundRecorder(), env: fixedEnv() });
    await store.getState().init();
    store.getState().selectProfile('p1');
    const answers: ((t: KeyboardTransport | null) => void)[] = [];
    const calls = { find: 0, request: 0 };
    const dev: KeyboardDevice = {
      supported: true,
      find: () => (calls.find++, new Promise((r) => answers.push(r))),
      request: async () => (calls.request++, requested),
    };
    keepConnected(store, dev, fakeEnv().env);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    return { store, calls, flush, answer: (t: KeyboardTransport | null) => answers.shift()?.(t) };
  }

  it('ein Klick während einer stillen Suche geht nicht verloren: er wartet auf sie und fragt dann einmal', async () => {
    const asked = fakeTransport();
    const { store, calls, flush, answer } = await slowSearch(asked.t);
    expect(calls.find).toBe(1);
    const click = store.getState().connectKeyboard();
    await flush();
    expect(calls.request).toBe(0); // die stille Suche läuft noch
    answer(null);
    await flush();
    answer(null); // die stille Suche des Klicks
    await click;
    expect(calls.request).toBe(1);
    asked.ready();
    expect(store.getState().keyboardLink).toBe('live');
  });

  it('findet die stille Suche etwas, während der Klick wartet, fragt der Klick nicht mehr', async () => {
    const found = fakeTransport();
    const { store, calls, answer } = await slowSearch(fakeTransport().t);
    const click = store.getState().connectKeyboard();
    answer(found.t);
    await click;
    expect(calls.request).toBe(0);
    expect(calls.find).toBe(1);
    found.ready();
    expect(store.getState().keyboardLink).toBe('live');
  });

  it('scheitert die stille Suche im Klick mit einem Fehler, kommt trotzdem der Dialog', async () => {
    const asked = fakeTransport();
    const store = await corneStore();
    let fail = false;
    const dev: KeyboardDevice = { supported: true, find: async () => (fail ? Promise.reject(new Error('belegt')) : null), request: async () => asked.t };
    keepConnected(store, dev, fakeEnv().env);
    await new Promise((r) => setTimeout(r, 0));
    fail = true;
    await store.getState().connectKeyboard();
    asked.ready();
    expect(store.getState().keyboardLink).toBe('live');
  });

  it('wechselt man während der stillen Suche zu einem Agenten, der getrennt hat, wird nicht verbunden', async () => {
    const found = fakeTransport();
    const { store, flush, answer } = await slowSearch(null);
    store.getState().selectProfile('p2');
    answer(found.t);
    await flush();
    expect(found.t.closed).toBe(true);
    expect(store.getState().keyboardLink).toBe('idle');
  });

  it('wechselt man, während der Klick noch sucht, zu einem Agenten, der getrennt hat, wird nicht verbunden; der Knopf bleibt da', async () => {
    const found = fakeTransport();
    const { store, flush, answer } = await slowSearch(null);
    answer(null);
    await flush();
    const click = store.getState().connectKeyboard();
    await flush();
    store.getState().selectProfile('p2');
    answer(found.t);
    await click;
    expect(found.t.closed).toBe(true);
    expect(found.sent).toEqual([]);
    expect(store.getState().keyboardLink).toBe('idle');
  });

  it('wer getrennt hat, wird beim nächsten Besuch nicht still verbunden', async () => {
    const { link, calls } = await setup({ detached: true, finds: [fakeTransport().t] });
    expect(link()).toBe('idle');
    expect(calls.find).toBe(0);
  });

  it('wird die Tastatur abgezogen, fällt die Zeile auf „idle“ zurück; ein neues Gerät wird sofort gesucht', async () => {
    const first = fakeTransport();
    const second = fakeTransport();
    const { link, flush, appear, calls } = await setup({ finds: [first.t, null, second.t] });
    first.ready();
    first.lose();
    expect(link()).toBe('idle');
    await flush();
    expect(calls.find).toBe(2);
    appear(); // das connect-Ereignis des Browsers
    await flush();
    expect(calls.find).toBe(3);
    second.ready();
    expect(link()).toBe('live');
  });

  it('antwortet die Tastatur nicht, steht „foreign“ bis zum Klick; der Klick versucht es noch einmal', async () => {
    const foreign = fakeTransport();
    const again = fakeTransport();
    const { store, link, time, flush } = await setup({ finds: [foreign.t, again.t] });
    time.advance(ANSWER_MS);
    expect(link()).toBe('foreign');
    time.advance(SEARCH_MS * 3);
    await flush();
    expect(link()).toBe('foreign');
    await store.getState().connectKeyboard();
    expect(link()).toBe('connecting');
    again.ready();
    expect(link()).toBe('live');
  });

  it('Profilwechsel zu einer normalen Tastatur und Beenden: „off“', async () => {
    const k = fakeTransport();
    const { store, link, stop } = await setup({ finds: [k.t] });
    k.ready();
    store.getState().logout();
    expect(link()).toBe('off');
    stop();
    expect(store.getState().keyboardLink).toBe('off');
  });
});
