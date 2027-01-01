// Nur Entwicklung: rechnet die USB-Tastaturberichte des Tastatur-Emulators des Projekts Keynik in Tastaturereignisse um.
// Die Tastatur sendet USB-Usages; das Betriebssystem macht daraus Tastencode und Zeichen. Was dabei herauskommt (je Usage Code, Zeichen ohne Umschalter, mit Shift und mit
// AltGr, Tottasten samt Zusammensetzung), steht im Feld `pc` der Tasten-Datei (`emulatorPc.ts`); hier gibt es keine Tabelle dazu, nur die Regeln, wie die Umschalter
// im Bericht wirken. Reine Funktionen, ohne Browser; die Anbindung steht in `emulatorInput.ts`.

import type { Pc, PcDead, PcUsage } from './emulatorPc.ts';

/** Ein Tastaturbericht: Umschalter-Bits und bis zu sechs Tastencodes (USB-Usage) */
export interface Report {
  mods: number;
  codes: readonly number[];
}

/** Ein Ereignis, das der Adapter senden soll (Felder von `KeyboardEventInit`) */
export interface KeySpec {
  type: 'keydown' | 'keyup';
  code: string;
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  /** AltGr gedrückt (`getModifierState('AltGraph')`) */
  altGraph: boolean;
}

/** Zustand zwischen zwei Berichten: voriger Bericht und eine vorgemerkte Tottaste (`^`, `´`, `` ` ``) */
export interface ConvertState {
  report: Report;
  dead?: PcDead;
}

export const EMPTY_STATE: ConvertState = { report: { mods: 0, codes: [] } };

/** Die Umschalter-Bits des Berichts (Strg, Shift, Alt, Win links, dann rechts) sind nach USB die Usages 224 bis 231: Bit n ist die Usage 224 + n */
const MODIFIER_USAGE = 224;
const MODIFIER_BITS = 8;

// Wie die Umschalter im Bericht wirken (Annahmen von ZEHN, `pc` beschreibt sie nicht): Strg und Alt links zusammen gelten wie unter Windows als AltGr; mit Strg oder Win
// meldet der Browser die Taste ohne Umschalter (ein Kürzel schreibt nichts); der Ziffernblock gilt als mit eingeschaltetem NumLock.
const SHIFT_BITS = 0x22;
const CTRL_BITS = 0x11;
const ALT_LEFT = 0x04;
const ALT_GR = 0x40;
const META_BITS = 0x88;

const isAltGr = (mods: number): boolean => (mods & ALT_GR) !== 0 || ((mods & CTRL_BITS) !== 0 && (mods & ALT_LEFT) !== 0);
const isShortcut = (mods: number): boolean => (mods & META_BITS) !== 0 || ((mods & CTRL_BITS) !== 0 && !isAltGr(mods));

/** Das Zeichen, das diese Usage mit diesen Umschaltern in ein Textfeld schreibt; `null`, wenn nichts (oder eine Tottaste wartet) */
function textOf(usage: PcUsage, mods: number): string | null {
  if (isShortcut(mods)) return usage.plain;
  // `null` in `pc` heißt: das System schreibt hier nichts; kein Rückfall auf das einfache Zeichen
  if (isAltGr(mods)) return usage.altgr;
  if ((mods & SHIFT_BITS) !== 0) return usage.shift;
  return usage.plain;
}

/** Ist diese Usage mit diesen Umschaltern eine Tottaste des Layouts? (`pc > dead`: Taste und Shift; mit AltGr oder Kürzel nicht) */
function deadOf(pc: Pc, usage: PcUsage, mods: number): PcDead | undefined {
  if (isAltGr(mods) || isShortcut(mods)) return undefined;
  const shift = (mods & SHIFT_BITS) !== 0;
  return pc.dead.find((d) => d.code === usage.code && d.shift === shift);
}

/** `KeyboardEvent.key` einer Usage: der Name bei Tasten ohne Zeichen, sonst das Zeichen; schreibt das System nichts (`null` in `pc`), `Unidentified` wie im Browser */
const keyOf = (usage: PcUsage, mods: number): string => usage.key ?? textOf(usage, mods) ?? 'Unidentified';

const flags = (mods: number) => ({
  shiftKey: (mods & SHIFT_BITS) !== 0,
  ctrlKey: (mods & CTRL_BITS) !== 0,
  altKey: (mods & 0x44) !== 0,
  metaKey: (mods & META_BITS) !== 0,
  altGraph: isAltGr(mods),
});

/**
 * Vergleicht den neuen Bericht mit dem vorigen und liefert die Ereignisse in dieser Reihenfolge: losgelassene Tasten, losgelassene
 * Umschalter, gedrückte Umschalter, gedrückte Tasten. So kommt Shift vor der Taste und geht nach ihr, und eine Taste, die im selben
 * Bericht wie das Loslassen von Shift kommt, ist schon ohne Shift. Eine Tottaste (`pc > dead`) schickt `Dead` und merkt sich ihr Zeichen; danach ergibt die Leertaste (die Taste, die ein Leerzeichen schreibt) das
 * Zeichen selbst, ein Buchstabe sich mit dem verbindenden Zeichen zusammengesetzt (NFC: `^` und `e` ergeben `ê`), jede andere Taste mit Zeichen zuerst das der Tottaste
 * und dann ihr eigenes; eine Taste ohne Zeichen (Enter, Pfeile) verwirft die Tottaste. Zwei Tottasten nacheinander stellt der Adapter nicht nach (die Quelle auch nicht).
 */
export function convertReport(pc: Pc, state: ConvertState, next: Report): { state: ConvertState; events: KeySpec[] } {
  const prev = state.report;
  const events: KeySpec[] = [];
  let dead = state.dead;
  const emit = (type: KeySpec['type'], code: string, key: string, mods: number) => events.push({ type, code, key, ...flags(mods) });

  for (const number of prev.codes) {
    const usage = pc.usages.get(number);
    if (number === 0 || next.codes.includes(number) || !usage) continue;
    emit('keyup', usage.code, deadOf(pc, usage, prev.mods) ? 'Dead' : keyOf(usage, prev.mods), prev.mods);
  }
  const modifiers = Array.from({ length: MODIFIER_BITS }, (_, bit) => ({ bit: 1 << bit, usage: pc.usages.get(MODIFIER_USAGE + bit) })).filter((m): m is { bit: number; usage: PcUsage } => m.usage !== undefined);
  for (const m of modifiers) if (!(next.mods & m.bit) && prev.mods & m.bit) emit('keyup', m.usage.code, m.usage.key ?? m.usage.code, prev.mods & next.mods);
  for (const m of modifiers) if (next.mods & m.bit && !(prev.mods & m.bit)) emit('keydown', m.usage.code, m.usage.key ?? m.usage.code, next.mods);
  for (const number of next.codes) {
    const usage = pc.usages.get(number);
    if (number === 0 || prev.codes.includes(number) || !usage) continue;
    const newDead = deadOf(pc, usage, next.mods);
    const text = usage.key === null ? textOf(usage, next.mods) : null;
    if (newDead) {
      dead = newDead;
      emit('keydown', usage.code, 'Dead', next.mods);
    } else if (dead && text === ' ') {
      emit('keydown', usage.code, dead.char, next.mods);
      dead = undefined;
    } else if (dead && text !== null) {
      // ein Buchstabe, der sich mit der Tottaste zu einem Zeichen verbindet (ê), sonst beide Zeichen nacheinander
      const joined = (text + dead.combining).normalize('NFC');
      for (const key of [...joined].length === 1 ? [joined] : [dead.char, text]) emit('keydown', usage.code, key, next.mods);
      dead = undefined;
    } else {
      dead = undefined;
      emit('keydown', usage.code, keyOf(usage, next.mods), next.mods);
    }
  }
  return { state: { report: { mods: next.mods, codes: next.codes.filter((c) => c !== 0) }, ...(dead ? { dead } : {}) }, events };
}

/** Der Bericht aus den Daten von `/ui` (`[Umschalter, 0, Tastencodes …]`) */
export const reportOf = (data: readonly number[]): Report => ({ mods: data[0] ?? 0, codes: data.slice(2).filter((c) => c !== 0) });
