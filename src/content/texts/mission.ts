// Mission: Krümels Tipps, Rundenüberschrift, Hinweise zu Szenen und Nebenszenen.

import { keyList } from '../../domain/format.ts';
import { FINGER_LABELS, UMLAUTE_GROSS, isShiftKey, type Finger, type KeyboardLayout, type Layer } from '../../domain/keyboard.ts';
import { ALL_KEYBOARD_LAYOUTS } from '../../domain/keyboards.ts';
import type { LayerLock } from '../../domain/layerLock.ts';
import type { Round } from '../../domain/mission.ts';

/** Krümels Satz nach einer Runde im Blindflug (ohne Zahl und ohne Vergleich); mit Blindflug-Brille in Story-Worten */
export function blindNote(hasBrille: boolean): string {
  return hasBrille ? 'Blindflug mit Brille: deine Finger haben den Weg allein gefunden.' : 'Ohne Blick auf die Tasten getippt: deine Finger kennen den Weg.';
}

/** Zeile am Schreibtisch, wenn die Umstellung der Tastatur erst für die nächste Runde gilt (`on`: der neue Wert, Blindflug an) */
export function blindPending(on: boolean): string {
  return on ? 'Die Tastatur verschwindet ab der nächsten Runde.' : 'Die Tastatur kommt ab der nächsten Runde zurück.';
}

/** Zeile, wenn Esc in einer laufenden Runde, einem laufenden Spiel oder im ausgefüllten Rekrutierungsbogen zum ersten Mal gedrückt wird (ein zweites Esc verlässt sie) */
export const ESC_AGAIN = {
  round: 'Nochmal Esc: zurück ins Hauptquartier. Die Runde geht dann verloren.',
  game: 'Nochmal Esc: zurück ins Hauptquartier. Das Spiel geht dann verloren.',
  create: 'Nochmal Esc: abbrechen. Dein Agent geht dann verloren.',
} as const;

/** Der Tipp zur Leertaste in `KRUEMEL_TIPS.allgemein`: gilt, wo beide Daumen an die Leertaste kommen (sonst `spaceTip`) */
const SPACE_TIP = 'Tipp: Die Leertaste drückst du mit dem Daumen. Mit welchem? Egal – Hauptsache Daumen.';

/** Krümels Tipps im HQ und in der Mission, nach Thema; gewählt wird die Liste nach den Lerneinheiten des Moduls (`tipsFor`) */
export const KRUEMEL_TIPS = {
  allgemein: [
    'Tipp: Nach jeder Taste wandern die Finger zurück auf die Grundstellung.',
    'Tipp: Schau auf den Schirm, nicht auf die Tasten. Die Hubbel auf F und J zeigen dir den Weg zurück.',
    'Tipp: Lieber langsam und richtig als schnell und falsch. Tempo kommt von allein!',
    'Tipp: Schultern locker, Handgelenke nicht auf die Tischkante legen.',
    SPACE_TIP,
    'Tipp: Enter ⏎ bringt dich überall weiter, Esc zurück ins Hauptquartier.',
  ],
  shift: [
    'Tipp: Bei einem großen Buchstaben hält der kleine Finger der anderen Hand die Umschalttaste, während der Buchstabe getippt wird.',
    'Tipp: Umschalt halten, Buchstabe tippen, beides loslassen – dann zurück auf die Grundstellung.',
    'Tipp: Die Umschalttaste liegt immer auf der Seite, auf der gerade nicht getippt wird.',
  ],
  digits: [
    'Tipp: Für die Zahlen greift der Finger nach oben und kehrt danach gleich auf die Grundstellung zurück.',
    'Tipp: Jede Zahl hat ihren Finger: Er sitzt in der Grundreihe direkt darunter. Hoch, tippen, zurück!',
    'Tipp: Der Ziffernblock rechts zählt hier nicht. Die Zahlen liegen oben über den Buchstaben.',
  ],
  altgr: [
    'Tipp: Alt Gr liegt rechts neben der Leertaste. Ein Daumen hält es, der Finger der Taste greift zu.',
    'Tipp: Erst Alt Gr halten, dann das Zeichen tippen, dann beide loslassen und zurück auf die Grundstellung.',
  ],
} as const satisfies Record<string, readonly string[]>;

export type TipTopic = keyof typeof KRUEMEL_TIPS;

/** Wie die Haltetaste einer Ebene heißt und welcher Finger sie hält: „Zahlen“ (linker Daumen); beides kommt aus der Belegung */
const holdKey = (layer: Layer): string => `„${layer.name}“ (${FINGER_LABELS[layer.finger]})`;

/** Tipps für Zahlen auf einer Tastatur mit Ebenen: Welche Taste die Ebene hält, steht in der Belegung, nicht hier */
const numbersLayerTips = (layer: Layer): readonly string[] => [
  `Tipp: Die Zahlen liegen auf einer eigenen Ebene. Halte die Taste ${holdKey(layer)} und tippe dann die Zahl.`,
  `Tipp: Erst „${layer.name}“ halten, dann die Zahl tippen, dann beides loslassen und zurück auf die Grundstellung.`,
  `Tipp: Lass „${layer.name}“ nicht zu früh los, sonst kommen Buchstaben statt Zahlen.`,
];

/** Tipps für Sonderzeichen auf einer Tastatur mit Ebenen */
const symbolsLayerTips = (layer: Layer): readonly string[] => [
  `Tipp: Sonderzeichen liegen auf einer eigenen Ebene. Halte die Taste ${holdKey(layer)} und tippe dann das Zeichen.`,
  `Tipp: Erst „${layer.name}“ halten, dann das Zeichen tippen, dann beides loslassen und zurück auf die Grundstellung.`,
  `Tipp: Wo ein Zeichen liegt, zeigt dir die Bildschirmtastatur: Sie wechselt zur Ebene „${layer.name}“.`,
];

/** Die Seite eines Daumens für „mit dem linken/rechten Daumen“ */
const THUMB_SIDE: Partial<Record<Finger, string>> = { lThumb: 'linken', rThumb: 'rechten' };

/**
 * Der Tipp zur Leertaste: Liegt sie unter einem Finger allein (auf der Corne unter dem linken Daumen), nennt er diesen Finger aus der
 * Belegung; sonst bleibt der allgemeine Tipp (beide Daumen).
 */
function spaceTip(layout: KeyboardLayout): string {
  const finger = layout.keystrokeFor(' ')?.key.finger;
  if (finger === undefined || finger === 'thumb') return SPACE_TIP;
  const side = THUMB_SIDE[finger];
  return side
    ? `Tipp: Die Leertaste drückst du mit dem ${side} Daumen. Nur er kommt an sie heran.`
    : `Tipp: Die Leertaste drückt bei dir dieser Finger: ${FINGER_LABELS[finger]}.`;
}

/** Die allgemeinen Tipps für diese Tastatur: der Tipp zur Leertaste folgt ihr */
function generalTips(layout: KeyboardLayout): readonly string[] {
  const space = spaceTip(layout);
  return space === SPACE_TIP ? KRUEMEL_TIPS.allgemein : KRUEMEL_TIPS.allgemein.map((t) => (t === SPACE_TIP ? space : t));
}

/**
 * Welche Tipp-Liste passt zu diesen Lerneinheiten? Umschalt vor Zahlen vor Sonderzeichen mit Alt Gr oder auf einer Ebene, sonst allgemein.
 * Liegen Zahlen oder Sonderzeichen auf einer Ebene mit Haltetaste, nennen die Tipps diese Taste.
 */
export function tipsFor(layout: KeyboardLayout, units: readonly string[]): readonly string[] {
  if (units.some((u) => isShiftKey(u) || u === UMLAUTE_GROSS)) return KRUEMEL_TIPS.shift;
  const layers = units.flatMap((u) => {
    const layer = layout.keystrokeFor(u)?.layer;
    return layer ? [{ digit: /^\d$/.test(u), layer }] : [];
  });
  const numbers = layers.find((l) => l.digit)?.layer;
  if (numbers) return numbersLayerTips(numbers);
  if (units.some((u) => /^\d$/.test(u))) return KRUEMEL_TIPS.digits;
  if (layers[0]) return symbolsLayerTips(layers[0].layer);
  if (units.some((u) => layout.keystrokeFor(u)?.altGr)) return KRUEMEL_TIPS.altgr;
  return generalTips(layout);
}

/** Alle Tipps (für Prüfungen): die Listen und was `tipsFor` je Tastatur daraus macht, auch die Tipps zu den Ebenen */
export const ALL_KRUEMEL_TIPS: readonly string[] = [
  ...new Set([...Object.values(KRUEMEL_TIPS).flat(), ...ALL_KEYBOARD_LAYOUTS.flatMap((k) => [[], ['1'], ['{']].flatMap((units) => tipsFor(k, units)))]),
];

/** Hinweis unter dem Text, wenn eine Ziffer auf dem Ziffernblock getippt wurde (zählt nicht); auf einer Tastatur mit Ebenen nennt er die Ebene der Zahlen */
export function numpadHint(layout: KeyboardLayout): string {
  const layer = layout.keystrokeFor('0')?.layer;
  return layer
    ? `Der Ziffernblock zählt nicht. Die Zahlen liegen auf der Ebene „${layer.name}“: Taste halten, Zahl tippen.`
    : 'Der Ziffernblock zählt nicht. Die Zahlen liegen oben über den Buchstaben: Finger hoch und zurück.';
}

/**
 * Hinweis, wenn die Feststelltaste an ist. Die normale Tastatur hat sie links neben dem A; eine Tastatur ohne sie (die Corne) kann sie
 * trotzdem melden, wenn sie an einer anderen Tastatur eingeschaltet wurde: Der Rechner merkt sie sich für alle.
 */
export function capsLockHint(layout: KeyboardLayout): string {
  const start = 'Die Feststelltaste ist an – alles kommt in GROSSBUCHSTABEN.';
  const hasCapsLock = !layout.shape || layout.shape.extras.some((e) => e.code === 'CapsLock');
  return hasCapsLock
    ? `${start} Drück einmal die Feststelltaste links neben dem A.`
    : `${start} Deine Tastatur hat keine: Sie wurde wohl an einer anderen Tastatur eingeschaltet. Drück dort einmal die Feststelltaste.`;
}

/**
 * Hinweis unter dem Text, wenn eine Ebene eingerastet ist: Titel der Ebene und Namen der Tasten, die sie lösen, stammen aus der Belegung
 * („Sind die Zahlen eingerastet? …“; die Titel der Ebenen sind Mehrzahlwörter: Zahlen, Symbole, Pfeile, Medien). Kommen ohne Verbindung mehrere Ebenen in Frage,
 * nennt er alle („Sind die Zahlen oder die Symbole eingerastet? …“), in der Reihenfolge der Liste, und jede Taste einmal.
 */
export function lockHint(locks: readonly Pick<LayerLock, 'title' | 'releaseKeys'>[]): string {
  const either = (parts: Iterable<string>, between: string): string => [...parts].join(between);
  const keys = new Set(locks.flatMap((l) => l.releaseKeys.map((k) => `„${k}“`)));
  return `Sind die ${either(locks.map((l) => l.title), ' oder die ')} eingerastet? Tippe einmal die Taste ${either(keys, ' oder ')}, dann schreibst du wieder Buchstaben.`;
}

/** Überschrift einer Runde, z. B. „Kalibrierung 1/2“ */
export function roundLabel(round: Round, lessonTitle: string): string {
  switch (round.kind) {
    case 'warmup':
      return 'Aufwärmen';
    case 'tippstunde':
    case 'training':
      return round.frame ?? (round.focus.length ? `Spezialtraining: ${keyList(round.focus)}` : 'Spezialtraining');
    case 'exercise':
      return round.n && round.of ? `${lessonTitle} ${round.n}/${round.of}` : lessonTitle;
  }
}

/** In der Nachbesprechung unter dem Story-Objekt: wann die nächste Szene kommt (nextStageAt) */
export function nextSceneHint(at: number | 'done' | null): string | null {
  if (at === null) return null;
  return at === 'done' ? 'Die Geschichte geht weiter, wenn der Auftrag geschafft ist' : `Nächste Nachricht bei ${Math.round(at * 100)} %`;
}

/** Auf der Missionskarte eines abgeschlossenen Akts mit übrigen Nebenszenen: ein Angebot, kein Zähler (Story-Regel 11) */
export const moreSidesText = (act: string): string => `Krümel hat noch Funksprüche aus ${act}. Wiederhol einen Auftrag!`;

/** Schild in der Kopfzeile der Übung, wenn Fehler nicht anhalten (Flow-Chip an) */
export const FLOW_BADGE = 'Flow-Chip an';
