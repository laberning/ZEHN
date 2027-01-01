// Nur Entwicklung (`npm run dev`): holt die Tastendrücke des Tastatur-Emulators des Projekts Keynik ins Spiel.
// Der Emulator ist für den Rechner keine echte Tastatur; seine Berichte kommen über `ws://127.0.0.1:PORT/ui`.
// Dieses Modul wird nur hinter `import.meta.env.DEV` geladen und gehört nicht ins gebaute Spiel (Test: `emulatorInput.dist.test.ts`).

import { EMPTY_STATE, convertReport, reportOf, type ConvertState, type KeySpec } from './emulatorKeys.ts';
import { ADAPTER_MARK } from './emulatorMark.ts';
import { pcFor, type Pc } from './emulatorPc.ts';
import { layoutByHash } from '../domain/layoutRegistry.ts';

/** Wert des Feldes `emulator` in `config.json`, mit dem sich ein Keynik-Emulator ausweist */
const EMULATOR_NAME = 'keynik';
const FIRST_PORT = 8046;
/** Der Bereich der Suche: 8046 bis 8085 (40 Ports; je Belegung ein Emulator auf dem ersten freien Port, Lücken sind möglich) */
export const PORT_COUNT = 40;
/** So lange darf eine Anfrage an einen Port dauern; ein Port ohne Emulator antwortet sofort mit „verweigert“, ein hängender nur so lange */
export const REQUEST_TIMEOUT_MS = 1500;
const RETRY_MS = 10_000;
/** So lange gilt das Ergebnis einer Suche für den zweiten Frager (Tasteneingabe und Ebenen-Meldungen suchen denselben Emulator) */
export const SHARE_MS = 3000;

export interface EmulatorEnv {
  fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
  WebSocket: new (url: string) => WebSocketLike;
  document: Document;
  window: Window;
  setTimeout: (fn: () => void, ms: number) => unknown;
  log: (text: string) => void;
}

export interface WebSocketLike {
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  close(): void;
}

/**
 * Ist das die `config.json` eines Keynik-Emulators? Das Feld `emulator` mit dem Wert `"keynik"` entscheidet allein (jeder andere Wert und ein fehlendes Feld ist
 * ein anderes Programm). Die USB-Kennung entscheidet nicht mit: Sie wäre nur eine
 * Vermutung (`vendorId` gehört jeder Tastatur der Familie, nicht dem Emulator).
 */
function isKeynikEmulator(config: unknown): boolean {
  return typeof config === 'object' && config !== null && (config as { emulator?: unknown }).emulator === EMULATOR_NAME;
}

/** Die Kennzahl der Belegung, die ein Emulator meldet (`this_layout.layout_hash` der `config.json`), oder `undefined` */
const layoutHashOf = (config: unknown): number | undefined => {
  const hash = ((config as { this_layout?: { layout_hash?: unknown } } | null)?.this_layout ?? {}).layout_hash;
  return typeof hash === 'number' ? hash : undefined;
};

/** Der Emulator, mit dem das Spiel sich verbindet: sein Port und die Kennzahl der Belegung, die er meldet (`undefined`, wenn er keine meldet) */
export interface FoundEmulator {
  port: number;
  hash: number | undefined;
}

/**
 * Der Port des Emulators, mit dem das Spiel sich verbindet: Gesucht wird im ganzen Bereich ab 8046 (`PORT_COUNT` = 40 Ports, 8046 bis 8085, gleichzeitig mit Zeitlimit `REQUEST_TIMEOUT_MS` je Anfrage; die Keynik-Seite betreibt je Belegung einen
 * Emulator auf eigenem Port, Lücken sind möglich). Es gilt der erste Keynik-Emulator (`isKeynikEmulator`), dessen Kennzahl (`this_layout.layout_hash`) das Register der
 * Belegungen kennt (`knows`), sonst der erste erkannte Keynik-Emulator; `undefined`, wenn keiner antwortet.
 */
export async function locateEmulator(env: Pick<EmulatorEnv, 'fetch'>, knows: (hash: number) => boolean = (hash) => layoutByHash(hash) !== undefined): Promise<FoundEmulator | undefined> {
  // alle Ports gleichzeitig fragen (40 Anfragen nacheinander hielten die App bei hängenden Ports spürbar auf), ausgewertet wird in Portreihenfolge
  const configs = await Promise.all(
    Array.from({ length: PORT_COUNT }, async (_, n): Promise<unknown> => {
      try {
        const res = await env.fetch(`http://127.0.0.1:${FIRST_PORT + n}/config.json`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        return res.ok ? await res.json() : undefined;
      } catch {
        return undefined; // Port frei, zu langsam oder ein anderes Programm
      }
    }),
  );
  let firstFound: FoundEmulator | undefined;
  for (const [n, config] of configs.entries()) {
    if (!isKeynikEmulator(config)) continue;
    const hash = layoutHashOf(config);
    if (hash !== undefined && knows(hash)) return { port: FIRST_PORT + n, hash };
    firstFound ??= { port: FIRST_PORT + n, hash };
  }
  return firstFound;
}

/** Sucht den Emulator, für alle Frager gemeinsam */
export type Locate = () => Promise<FoundEmulator | undefined>;

/** Eine Suche für mehrere Frager: Wer während einer Suche oder `SHARE_MS` danach fragt, bekommt deren Ergebnis; dann wird neu gesucht */
export function sharedLocator(env: Pick<EmulatorEnv, 'fetch' | 'setTimeout'>): Locate {
  let current: Promise<FoundEmulator | undefined> | undefined;
  return () => {
    if (current) return current;
    const search = locateEmulator(env); // lehnt nie ab: Fehler je Port heißen „nicht da“
    current = search;
    void search.then(() => env.setTimeout(() => (current = undefined), SHARE_MS));
    return search;
  };
}

let shared: Locate | undefined;

/** Die gemeinsame Suche der Seite mit den echten Browser-Objekten */
export function locateInBrowser(): Promise<FoundEmulator | undefined> {
  shared ??= sharedLocator({ fetch: (url, init) => fetch(url, init), setTimeout: (fn, ms) => window.setTimeout(fn, ms) });
  return shared();
}

/** Setzt ein Zeichen in ein Textfeld oder löscht davor, über den nativen Setter, damit React das `input`-Ereignis merkt */
function editField(field: HTMLInputElement | HTMLTextAreaElement, key: string): void {
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? start;
  let value: string;
  let caret: number;
  if (key === 'Backspace') {
    const from = start === end ? Math.max(0, start - 1) : start;
    value = field.value.slice(0, from) + field.value.slice(end);
    caret = from;
  } else {
    // wie der Browser: über `maxLength` hinaus kommt nichts dazu
    if (field.maxLength >= 0 && field.value.length - (end - start) + key.length > field.maxLength) return;
    value = field.value.slice(0, start) + key + field.value.slice(end);
    caret = start + key.length;
  }
  if (value === field.value) return;
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
  field.setSelectionRange?.(caret, caret);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

const isField = (el: Element | null): el is HTMLInputElement | HTMLTextAreaElement =>
  !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|)$/.test((el as HTMLInputElement).type)));

const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/** Tab wie im Browser: Fokus aufs nächste (mit Shift aufs vorige) erreichbare Element; Textfelder werden dabei ganz markiert */
function moveFocus(doc: Document, back: boolean): void {
  const list = [...doc.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => el.tabIndex >= 0);
  if (list.length === 0) return;
  const from = list.indexOf(doc.activeElement as HTMLElement);
  for (let step = 1; step <= list.length; step++) {
    const i = from < 0 ? (back ? list.length - step : step - 1) : (from + (back ? -step : step) + list.length * 2) % list.length;
    const el = list[i]!;
    el.focus();
    if (doc.activeElement !== el) continue; // nicht sichtbar oder nicht fokussierbar: das nächste
    if (isField(el)) el.select();
    return;
  }
}

/** Was ein Knopf oder Link bei Enter oder Leertaste tut */
const isClickable = (el: Element | null): el is HTMLElement => !!el && (el.tagName === 'BUTTON' || (el.tagName === 'A' && el.hasAttribute('href')));

/**
 * Schickt ein Ereignis an das aktive Element (sonst ans Fenster). Bleibt es unverhindert, tut der Adapter, was der Browser bei einer
 * echten Taste täte (synthetische Ereignisse lösen das nicht aus): im Textfeld schreiben oder löschen, mit Tab den Fokus weitergeben,
 * mit Enter oder Leertaste einen Knopf oder Link drücken.
 */
function dispatchKey(spec: KeySpec, env: Pick<EmulatorEnv, 'document' | 'window'>): void {
  const active = env.document.activeElement;
  const field = isField(active) ? active : null;
  const target: EventTarget = active && active !== env.document.body ? active : env.window;
  const event = new KeyboardEvent(spec.type, {
    code: spec.code,
    key: spec.key,
    shiftKey: spec.shiftKey,
    ctrlKey: spec.ctrlKey,
    altKey: spec.altKey,
    metaKey: spec.metaKey,
    modifierAltGraph: spec.altGraph,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  // Strg, Alt (links) oder Win: ein Kürzel, kein Zeichen (so beschreibt es `pc` der Quelle); Strg + Alt ist aber Alt Gr (wie unter Windows) und schreibt
  if (spec.type !== 'keydown' || event.defaultPrevented || ((spec.ctrlKey || spec.altKey) && !spec.altGraph) || spec.metaKey) return;
  if (spec.key === 'Tab') moveFocus(env.document, spec.shiftKey);
  else if (field) {
    if (spec.key.length === 1 || spec.key === 'Backspace') editField(field, spec.key);
  } else if ((spec.key === 'Enter' || spec.key === ' ') && isClickable(active)) active.click();
}

/** Verbindet sich mit dem Emulator auf `port` und übersetzt jeden Tastaturbericht; `onClose` meldet das Ende der Verbindung */
export function listen(env: EmulatorEnv, port: number, onClose: () => void, pc: Pc): WebSocketLike {
  const socket = new env.WebSocket(`ws://127.0.0.1:${port}/ui`);
  let state: ConvertState = EMPTY_STATE;
  socket.onmessage = (e) => {
    let message: { report?: { keyboard?: boolean; data?: number[] } };
    try {
      message = JSON.parse(String(e.data)) as typeof message;
    } catch {
      return;
    }
    const report = message.report;
    if (!report?.keyboard || !report.data) return;
    const next = convertReport(pc, state, reportOf(report.data));
    state = next.state;
    for (const spec of next.events) dispatchKey(spec, env);
  };
  let closed = false;
  const end = () => {
    if (closed) return;
    closed = true;
    // Gedrückte Tasten loslassen, damit nach einem Abbruch nichts hängen bleibt
    for (const spec of convertReport(pc, state, { mods: 0, codes: [] }).events) dispatchKey(spec, env);
    onClose();
  };
  socket.onclose = end;
  socket.onerror = end;
  return socket;
}

/** Sucht den Emulator, hört zu und sucht nach Abbruch von vorn; ohne Emulator höchstens eine Zeile in der Konsole */
export function startEmulatorInput(env: EmulatorEnv, locate: Locate = () => locateEmulator(env)): void {
  let warned = false;
  const search = async (): Promise<void> => {
    if (env.document.hidden) {
      env.setTimeout(() => void search(), RETRY_MS);
      return;
    }
    const found = await locate();
    if (found === undefined) {
      if (!warned) env.log(`Tastatur-Emulator (${ADAPTER_MARK}): nicht gefunden, suche weiter`);
      warned = true;
      env.setTimeout(() => void search(), RETRY_MS);
      return;
    }
    warned = false;
    env.log(`Tastatur-Emulator (${ADAPTER_MARK}): verbunden mit Port ${found.port}`);
    listen(env, found.port, () => env.setTimeout(() => void search(), RETRY_MS), pcFor(found.hash));
  };
  void search();
}

/**
 * Sucht der Adapter auf dieser Seite? Nur, wenn ZEHN selbst über 127.0.0.1 oder localhost läuft (der Emulator läuft auf demselben
 * Rechner; über eine Netzwerk-Adresse fragte der Browser sonst womöglich nach dem Zugriff aufs lokale Netz) und `VITE_EMULATOR` nicht
 * `off` ist (die Browser-Tests schalten ihn so ab, damit ein laufender Emulator sie nicht stört).
 */
export const wanted = (hostname: string, setting: string | undefined): boolean => setting !== 'off' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname);

/** Mit den echten Browser-Objekten starten (aus `main.tsx`) */
export function startInBrowser(): void {
  if (!wanted(location.hostname, import.meta.env.VITE_EMULATOR as string | undefined)) return;
  startEmulatorInput({
    fetch: (url, init) => fetch(url, init),
    WebSocket: WebSocket as unknown as EmulatorEnv['WebSocket'],
    document,
    window,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    log: (text) => console.info(text),
  }, locateInBrowser);
}
