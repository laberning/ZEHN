// Was das Spiel aus den Daten einer Belegung tippen lässt und was in ihr einrasten kann (ADR-0009): die Regeln von ZEHN, nicht die der Quelle. Welche Griffe gelten
// (`gripProblem`), mit welcher Umschalttaste, und welche Ebenen sich einrasten lassen und was sie dann überdecken (`lockableLayers`; zur Laufzeit fragt `layerLock.ts`).

import { shiftHandOf, type Hand } from './keyboard.ts';
import type { LayerLock } from './layerLock.ts';
import { baseLayerOf, entryOn, keyAt, writesAt, type KeynikData, type KeynikGrip, type KeynikKey, type KeynikLayer } from './keynikData.ts';

/**
 * Die Hand der Umschalttaste, die der Griff verlangt: die erste Taste von `press` (die Daten wählen sie, ZEHN wählt keine), gelesen auf der Grundebene als die Taste, die
 * `ShiftLeft` (linke Hand) oder `ShiftRight` (rechte Hand) sendet; `undefined`, wenn der Griff kein Shift hat oder diese Taste keine eigene Umschalttaste ist (eine Taste, die
 * nur gehalten Shift sendet und getippt ein Zeichen, kennt das Spiel nicht)
 */
export function gripShiftHand(data: KeynikData, grip: KeynikGrip): Hand | undefined {
  if (!grip.shift) return undefined;
  const token = baseLayerOf(data).tokens[grip.press[0]!];
  const code = token === undefined ? undefined : entryOn(data, data.base, token)?.steps[0]?.code;
  return shiftHandOf(code ?? '') ?? undefined;
}

/**
 * Warum ein Griff im Spiel nicht gilt (`undefined`: er gilt): eine Tottaste, etwas Besonderes am Rechner (Alt-Code mit NumLock), ein System der Belegung, das das Zeichen nicht
 * bekommt, Tasten zugleich (`together`), eine Ebene, die nur über andere Ebenen angeht (`when`: das Spiel kennt keine Ketten und für diese Ebene keine Haltetaste), eine Kette
 * aus mehr als einer Haltetaste (ein Griff, `Keystroke`, nennt nur eine) oder ein Shift, dessen Taste keine eigene Umschalttaste der Grundebene ist.
 */
export function gripProblem(data: KeynikData, grip: KeynikGrip): string | undefined {
  if (grip.dead) return 'Tottaste';
  if (grip.needs.length > 0) return `braucht ${grip.needs.join(', ')}`;
  if (!data.systems.every((s) => grip.os.includes(s))) return 'kommt nicht auf jedem System an';
  if (grip.together !== undefined) return 'Tasten zugleich (together)';
  if ((data.layers.find((l) => l.id === grip.layer)?.when.length ?? 0) > 0) return `die Ebene ${grip.layer} geht nur über andere Ebenen an (when); das Spiel kennt keine Ketten`;
  if (grip.layerKeys.length > 1) return 'Kette aus mehr als einer Haltetaste';
  if (grip.shift && gripShiftHand(data, grip) === undefined) return 'die Umschalttaste des Griffs ist keine eigene Taste, die ShiftLeft oder ShiftRight sendet (etwa eine Taste mit Doppelfunktion)';
  return undefined;
}

/** Ein Griff, den das Spiel kennt (`gripProblem` sagt, warum nicht) */
export const isUsable = (data: KeynikData, grip: KeynikGrip): boolean => gripProblem(data, grip) === undefined;

/**
 * Die Haltetasten, die eine durch zweimal Tippen eingerastete Ebene lösen (`double_tap_lock`): ihre eigene, bei einer Ebene mit `when` die jeder dort genannten
 * Ebene; leer, wenn die Daten nicht durch Tippen einrasten oder eine dieser Tasten fehlt
 */
function tapReleases(keynik: KeynikData, layer: KeynikLayer): readonly Extract<KeynikKey, { kind: 'hold' }>[] {
  if (!keynik.doubleTapLock) return [];
  const holders: Extract<KeynikKey, { kind: 'hold' }>[] = [];
  for (const id of layer.when.length > 0 ? layer.when : [layer.id]) {
    const found = Object.entries(keynik.layerKeys).find(([token, k]) => k.action === 'hold' && k.layer === id && keynik.layers.some((l) => l.tokens.includes(token)));
    if (!found) return [];
    holders.push({ kind: 'hold', token: found[0], layer: id });
  }
  return holders;
}

/**
 * Die Ebenen, die sich einrasten lassen, in der Reihenfolge des Layouts (`order`; der Vorrang folgt `highest`): Entweder gibt es irgendwo eine Einrast-Taste für sie und
 * auf ihr selbst eine, die sie löst, oder die Daten rasten durch zweimal Tippen ein und es gibt die Haltetasten dazu (`tapReleases`); `labelOf` nennt eine Taste im
 * Bild (die Namen der Löse-Tasten im Hinweis)
 */
export function lockableLayers(keynik: KeynikData, labelOf: (key: Extract<KeynikKey, { kind: 'hold' | 'lock' }>) => string): readonly LayerLock[] {
  const base = baseLayerOf(keynik);
  const out: LayerLock[] = [];
  const count = base.tokens.length;
  for (const layer of keynik.layers) {
    if (layer === base) continue;
    const locksIt = (k: KeynikKey): k is Extract<KeynikKey, { kind: 'lock' }> => k.kind === 'lock' && k.layer === layer.id;
    const hasLockKey = keynik.layers.some((l) => l.tokens.some((_, i) => locksIt(keyAt(keynik, l, i))));
    // der Platz der Einrast-Taste auf der Ebene selbst; die Grundebene nennt dort die Haltetaste
    let lockRelease: string | undefined;
    const written = new Set<string>();
    for (let i = 0; i < count; i++) {
      const key = keyAt(keynik, layer, i);
      if (locksIt(key)) {
        const under = keyAt(keynik, base, i);
        lockRelease = labelOf(under.kind === 'hold' && under.layer === layer.id ? under : key);
      }
      const { plain, shift } = writesAt(keynik, layer, i);
      if (plain !== null) written.add(plain);
      if (shift !== null) written.add(shift);
    }
    const releaseKeys = hasLockKey && lockRelease !== undefined ? [lockRelease] : tapReleases(keynik, layer).map(labelOf);
    if (releaseKeys.length === 0) continue;
    const shadow = new Map<string, string | null>();
    // ein Zeichen der Grundebene, das die Ebene nicht selbst anderswo schreibt, ist überdeckt: ohne und mit Shift einzeln, auch das einer benannten Taste (`!` auf der Rücktaste)
    const numpad = new Set<string>();
    const cover = (char: string | null, then: string | null, fromNumpad: boolean): void => {
      if (char === null || written.has(char)) return;
      shadow.set(char, then);
      if (fromNumpad) numpad.add(char);
    };
    for (let i = 0; i < count; i++) {
      if (keyAt(keynik, layer, i).kind === 'transparent') continue;
      const under = writesAt(keynik, base, i);
      const over = writesAt(keynik, layer, i);
      // der Platz sendet auf der Ebene eine Taste des Ziffernblocks (die Eingabe verwirft sie)
      const sendsNumpad = entryOn(keynik, layer.id, layer.tokens[i]!)?.steps.some((s) => s.code?.startsWith('Numpad')) === true;
      cover(under.plain, over.plain, sendsNumpad);
      // Schreibt der Platz dann das, was die Taste ohne Shift ohnehin schreibt (`_` → `-`), sieht der Anschlag aus wie ein vergessenes Shift und belegt nichts (`null`)
      const then = over.shift ?? over.plain;
      cover(under.shift, then === under.plain ? null : then, sendsNumpad);
    }
    out.push({ id: layer.id, number: layer.number, title: layer.title, releaseKeys, shadow, numpad });
  }
  return out;
}
