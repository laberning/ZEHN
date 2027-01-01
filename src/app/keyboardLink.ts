// Die Verbindung zur Tastatur (ADR-0010): Ausweis lesen (`identify`), Zustand lesen (`get_state`), Meldungen bestellen (`subscribe`) und die
// Bestellung erneuern, solange ein Tastaturbild sie braucht. Der Weg selbst (WebHID, Emulator) ist ein `KeyboardTransport`; hier steht nur der Ablauf und
// der Takt, gesteuert über `LinkEnv`. Welche Bytes das sind, steht in der Beschreibung des Protokolls (`domain/keyboardProtocol.ts`). Von selbst öffnet
// nichts einen Dialog: `keepConnected` sucht nur mit `device.find()` (still); `device.request()` (der Dialog des Browsers) kommt allein in `connect`,
// und das ruft nur der Klick auf „Tastatur verbinden“ über den Store.
//
// Die Tastatur kennt nur eine Bestellung für alle Programme am selben Kanal, und jedes Programm sieht alle Pakete. Deshalb bestellt ZEHN nur, solange
// ein Bild oder der Hinweis zur eingerasteten Ebene dem Zustand folgt und die Seite sichtbar ist (neben VIA kann eine Meldung dessen Frage stören), und bestellt nie ab: Wird die Bestellung
// nicht mehr gebraucht, läuft sie aus. Pakete, um die ZEHN nicht gebeten hat, bringen nichts durcheinander.

import { identityOf, readPacket, request, stateOf } from '../domain/keyboardProtocol.ts';
import { reportsLayers } from '../domain/keyboards.ts';
import type { KeyboardDevice, KeyboardIdentity, KeyboardState, KeyboardTransport, LinkStatus } from '../domain/keyboardState.ts';
import type { LinkEnv } from './ports.ts';
import type { GameStore } from './store.ts';

/** So lange gilt eine Bestellung; erneuert wird zur Hälfte der Zeit, damit eine verpasste Erneuerung sie nicht ablaufen lässt. Sie endet so spätestens `ORDER_SECONDS` nach dem letzten Gebrauch. */
export const ORDER_SECONDS = 10;
export const RENEW_MS = 5000;
/**
 * So lange wartet die Verbindung auf die Antwort der Firmware: auf `identify` (sonst eine andere Firmware), auf `get_state` (sonst `mute`) und nach
 * jeder Bestellung auf einen Zustand (sonst ist der alte veraltet, `onQuiet`)
 */
export const ANSWER_MS = 2000;
/** Abstand der Suche nach einer Tastatur, solange das Profil eine Tastatur mit Ebenen hat und keine da ist */
export const SEARCH_MS = 10_000;

export interface LinkEvents {
  /** Der Ausweis der Tastatur; `null`, wenn die Verbindung endet */
  onIdentity(identity: KeyboardIdentity | null): void;
  /** Neuer Zustand (Antwort oder Meldung); `null`, wenn die Verbindung endet oder die Bestellung ausgelaufen ist und der Zustand veraltet */
  onState(state: KeyboardState | null): void;
  /**
   * Die Tastatur hat auf eine Bestellung nicht innerhalb von `ANSWER_MS` mit einem Zustand geantwortet (sie schläft, VIA hat die Antwort genommen, die
   * Firmware startet neu): Der Zustand ist veraltet und schon mit `onState(null)` gelöscht. Die Verbindung bleibt offen und erneuert weiter; der nächste
   * Zustand gilt wieder.
   */
  onQuiet(): void;
  /**
   * Die Verbindung ist zu Ende: `foreign` = die Gegenstelle antwortet nicht wie unsere Firmware (kein Ausweis), `mute` = Ausweis, aber kein Zustand,
   * `lost` = sie ist weg. Nicht bei `close()`.
   */
  onEnd(reason: 'foreign' | 'mute' | 'lost'): void;
}

export interface KeyboardLink {
  /** Schließen (ohne abzubestellen: eine laufende Bestellung läuft aus) */
  close(): void;
  /** Folgt gerade ein Bild oder der Hinweis zur eingerasteten Ebene dem Zustand? Nur dann bestellt die Verbindung Meldungen. */
  want(wanted: boolean): void;
}

/**
 * Öffnet die Sitzung auf einem Weg: `identify` senden; antwortet die Firmware nicht innerhalb von `ANSWER_MS` mit ihrem Ausweis, endet sie als `foreign`.
 * Danach `get_state`; kommt darauf kein Zustand, endet sie als `mute`. Bleibt später die Antwort auf eine Bestellung aus, gilt der Zustand als veraltet
 * (`onQuiet`), bis wieder einer kommt. Erst mit dem ersten Zustand gilt die Tastatur als verbunden (`onState`). Ist ein Bild da (`want`)
 * und die Seite sichtbar, wird bestellt und alle `RENEW_MS` erneuert. Fehlt das Bild oder wird die Seite unsichtbar, hört das Erneuern auf (nicht
 * abbestellen); der Zustand gilt dann als veraltet. Beim nächsten Bedarf zuerst `get_state`, dann bestellen.
 */
export function openLink(transport: KeyboardTransport, env: LinkEnv, events: LinkEvents, wantedAtStart = false): KeyboardLink {
  let ended = false;
  /** Auf den Ausweis warten, auf den ersten Zustand warten, oder beides da */
  let phase: 'identity' | 'state' | 'ready' = 'identity';
  let wanted = wantedAtStart;
  let ordering = false;
  let stopRenew = (): void => undefined;
  let stopWaiting = (): void => undefined;
  let stopVisibility = (): void => undefined;
  let stopQuiet = (): void => undefined;

  const wait = () => {
    stopWaiting();
    stopWaiting = env.after(ANSWER_MS, () => end(phase === 'identity' ? 'foreign' : 'mute'));
  };
  /** Bestellen und auf die Antwort warten: Kommt in `ANSWER_MS` kein Zustand, gilt der alte als veraltet (kein totes Bild, kein falsches Schloss) */
  const subscribe = () => {
    transport.send(request('subscribe', ORDER_SECONDS));
    stopQuiet();
    stopQuiet = env.after(ANSWER_MS, () => {
      events.onState(null);
      events.onQuiet();
    });
  };
  /** Das Erneuern beenden; der Zustand gilt dann als veraltet, denn es kommen keine Meldungen mehr */
  const lapse = () => {
    if (!ordering) return;
    ordering = false;
    stopRenew();
    stopQuiet();
    events.onState(null);
  };
  /** Bestellen und erneuern; `fresh`: der Zustand ist gerade gelesen, kein `get_state` nötig */
  const order = (fresh: boolean) => {
    if (ordering) return;
    ordering = true;
    if (!fresh) transport.send(request('get_state'));
    subscribe();
    // Der Takt prüft den Bedarf erst beim Erneuern: Wechselt der Bildschirm, hängt das alte Bild aus und das neue ein, ohne dass etwas neu bestellt wird
    stopRenew = env.every(RENEW_MS, () => {
      if (wanted && !env.hidden()) subscribe();
      else lapse();
    });
  };
  const stopAll = () => {
    ended = true;
    stopWaiting();
    stopRenew();
    stopVisibility();
    stopQuiet();
  };
  const end = (reason: 'foreign' | 'mute' | 'lost') => {
    if (ended) return;
    stopAll();
    if (reason !== 'lost') transport.close();
    events.onIdentity(null);
    events.onState(null);
    events.onEnd(reason);
  };

  stopVisibility = env.onVisibility(() => {
    if (ended || phase !== 'ready') return;
    if (env.hidden()) lapse();
    else if (wanted) order(false); // was sich im Hintergrund geändert hat, kommt mit der Antwort auf `get_state`
  });

  transport.onPacket((data) => {
    if (ended) return;
    const packet = readPacket(data);
    if (!packet) return; // nicht von unserer Firmware (VIA, andere Geräte)
    if (packet.payload === 'identity') {
      // Der Ausweis, um den wir gebeten haben (auch die Antwort an ein anderes Programm sagt, wer da ist)
      const identity = identityOf(packet);
      if (phase !== 'identity' || !identity) return;
      phase = 'state';
      events.onIdentity(identity);
      if (ended) return; // der Hörer hat geschlossen (etwa: der Agent hat getrennt)
      transport.send(request('get_state'));
      wait();
    } else if (packet.payload === 'state') {
      // Zustandspakete jeder Art (Antwort an uns oder ein anderes Programm, Meldung) halten den Zustand aktuell; vor dem Ausweis kennen wir die Tastatur nicht
      const state = stateOf(packet);
      if (phase === 'identity' || !state) return;
      stopQuiet();
      events.onState(state);
      if (ended) return;
      if (phase === 'state') {
        phase = 'ready';
        stopWaiting();
        if (wanted && !env.hidden()) order(true);
      }
    }
    // Pakete der Art `unknown` (ein Befehl, den die Firmware nicht kennt, auch von einem anderen Programm) und alles Unbekannte bleiben unbeachtet
  });
  transport.onClose(() => end('lost'));
  wait();
  transport.send(request('identify'));

  return {
    close() {
      if (ended) return;
      stopAll();
      transport.close();
      events.onIdentity(null);
      events.onState(null);
    },
    want(next) {
      wanted = next;
      if (!ended && next && phase === 'ready' && !env.hidden()) order(false);
    },
  };
}

/**
 * Hält die Verbindung, solange das gewählte Profil eine Tastatur mit Ebenen hat (`reportsLayers`): sucht still (`device.find()`, nie einen Dialog), öffnet die Sitzung, sucht nach
 * einem Abbruch weiter (alle `SEARCH_MS`, nicht im Hintergrund; sofort, wenn der Weg ein neues Gerät meldet) und schließt, wenn das Profil keine solche
 * Tastatur mehr hat. Hat der Agent getrennt (`settings.keyboardDetached`), bleibt es getrennt. Eine andere Firmware (kein Ausweis) wird einmal erkannt und nicht
 * erneut versucht; eine, die sich ausweist, aber keinen Zustand meldet, beim nächsten Bedarf (ein neues Bild nach einem ohne) noch einmal.
 * Wie es steht, legt es als `keyboardLink` in den Store; der Klick auf „Tastatur verbinden“ erreicht `connect` über `store.attachKeyboard`.
 * Gibt eine Funktion zurück, die alles beendet.
 */
export function keepConnected(store: GameStore, device: KeyboardDevice, env: LinkEnv): () => void {
  let link: KeyboardLink | null = null;
  /** Gerade wird ein Weg gesucht oder erfragt (kein zweiter Versuch daneben) */
  let searching = false;
  /** Die laufende (oder letzte) stille Suche; der Klick wartet auf sie */
  let lookup: Promise<void> = Promise.resolve();
  let foreign = false;
  /** Die Tastatur hat sich ausgewiesen, aber keinen Zustand gemeldet: beim nächsten Bedarf (ein neues Bild) noch einmal versuchen, nicht im Takt */
  let mute = false;
  /** Bedarf beim letzten `sync`: Ein neuer Bedarf ist der Wechsel von keinem Bild zu einem */
  let wasWanted = false;
  let disposed = false;
  let stopRetry = (): void => undefined;

  const setStatus = (status: LinkStatus) => store.getState().setKeyboardLink(status);
  const profile = () => store.getState().current;
  const available = () => {
    const keyboard = profile()?.keyboard;
    return device.supported && keyboard !== undefined && reportsLayers(keyboard);
  };
  const detached = () => profile()?.settings.keyboardDetached === true;
  const retry = () => {
    stopRetry();
    stopRetry = env.after(SEARCH_MS, sync);
  };

  const wanted = () => store.getState().keyboardWanted > 0;

  /** Ein gefundener Weg: Sitzung öffnen; „live“ erst mit dem ersten Zustand nach dem Ausweis */
  function adopt(transport: KeyboardTransport): void {
    const events: LinkEvents = {
      onIdentity: (identity) => store.getState().setKeyboardIdentity(identity),
      onState: (state) => {
        store.getState().setKeyboardState(state);
        if (state) setStatus('live');
      },
      onQuiet: () => setStatus('connecting'),
      onEnd: (reason) => {
        link = null;
        if (reason !== 'lost') {
          foreign = true;
          mute = reason === 'mute';
          setStatus('foreign');
        } else {
          setStatus('idle');
          retry();
        }
      },
    };
    link = openLink(transport, env, events, wanted());
    setStatus('connecting'); // erst nach `link =`, sonst hält `sync` die Verbindung für nicht da
  }

  async function search(): Promise<void> {
    searching = true;
    const transport = await quietly(() => device.find());
    searching = false;
    if (unwanted(transport)) return;
    if (!transport) return retry();
    adopt(transport);
  }

  /**
   * Hat sich während der Suche geändert, ob verbunden werden soll (beendet, andere Tastatur, zu einem Agenten gewechselt, der getrennt hat)? Dann den gefundenen
   * Weg schließen und Status und Knopf nachziehen: `sync` hält sie während einer Suche an und beginnt in diesen Fällen keine neue.
   */
  function unwanted(transport: KeyboardTransport | null): boolean {
    if (!disposed && available() && !detached()) return false;
    transport?.close();
    sync();
    return true;
  }

  /** Ein Versuch: nicht erlaubt, nicht erreichbar, Dialog abgebrochen oder ein Fehler heißt „nicht da“ */
  async function quietly(get: () => Promise<KeyboardTransport | null>): Promise<KeyboardTransport | null> {
    try {
      return await get();
    } catch {
      return null;
    }
  }

  /**
   * Der Klick: erst still versuchen (schon Erlaubtes verbindet ohne Dialog, z. B. nach „Trennen“), dann den Dialog des Browsers, wenn der Weg einen hat.
   * Läuft gerade eine stille Suche, wartet der Klick auf sie, statt verloren zu gehen. Über WebHID dauert das nur Millisekunden (der Emulator der
   * Entwicklung braucht länger und hat keinen Dialog): Der Dialog beginnt noch in der Nutzer-Aktivierung des Klicks (Chrome und Edge lassen sie einige
   * Sekunden gelten; `find` verbraucht sie nicht).
   */
  async function connect(): Promise<void> {
    if (disposed || !available() || link) return;
    if (searching) await lookup;
    if (disposed || !available() || link || searching) return;
    foreign = mute = false;
    stopRetry();
    searching = true;
    setStatus('connecting');
    const transport = (await quietly(() => device.find())) ?? (await quietly(() => device.request?.() ?? Promise.resolve(null)));
    searching = false;
    if (unwanted(transport)) return; // das eigene Trennen hat der Store beim Klick schon aufgehoben
    if (transport) adopt(transport);
    else sync();
  }

  function sync(): void {
    if (disposed) return;
    const wantedNow = wanted();
    const newNeed = wantedNow && !wasWanted;
    wasWanted = wantedNow;
    if (newNeed && mute && !link) foreign = mute = false;
    if (!available()) {
      stopRetry();
      link?.close();
      link = null;
      foreign = mute = false; // beim nächsten Mal mit so einer Tastatur darf es wieder versucht werden
      setStatus('off');
      return;
    }
    if (detached()) {
      stopRetry();
      link?.close();
      link = null;
      if (!searching) setStatus(foreign ? 'foreign' : 'idle');
      return;
    }
    if (link) {
      link.want(wantedNow); // jede Änderung des Stores kommt hier vorbei, auch die Zahl der Bilder
      return;
    }
    if (searching) return;
    setStatus(foreign ? 'foreign' : 'idle'); // meldet der Store hier schon wieder, hat die Antwort darauf die Suche begonnen
    if (foreign || link || searching) return;
    if (env.hidden()) return retry();
    lookup = search();
  }

  const stopWatching = store.subscribe(sync);
  const stopAppearing = device.onAvailable?.(() => {
    stopRetry();
    foreign = mute = false; // ein neues Gerät (auch dieselbe Tastatur mit neuer Firmware): wieder versuchen
    sync();
  });
  store.getState().attachKeyboard({ connect });
  sync();
  return () => {
    disposed = true;
    stopRetry();
    stopWatching();
    stopAppearing?.();
    store.getState().attachKeyboard(null);
    link?.close();
    link = null;
    setStatus('off');
  };
}
