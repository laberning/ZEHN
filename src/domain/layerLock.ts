// Einrastbare Ebenen (ADR-0009): Auf der Tastatur mit Ebenen lässt sich eine Ebene einrasten (mit einer Einrast-Taste oder durch zweimal Tippen ihrer
// Haltetaste) und mit einem Tipp wieder lösen. Rastet sie aus Versehen ein, tippt das Kind etwas anderes als gedacht und sieht nur Fehler. Hier steht, wie man das aus den Daten der Belegung erkennt:
// ohne Verbindung an den Fehlanschlägen, mit Verbindung am gemeldeten Zustand der Tastatur. Nichts hier kennt eine bestimmte Tastatur
// oder das Format ihrer Daten: Welche Ebenen einrasten und was sie überdecken, rechnet `lockableLayers` (`keynikRules.ts`).

import { layerLocked, type KeyboardState } from './keyboardState.ts';

/** So viele Fehlanschläge hintereinander (richtige auf Plätzen, die die Ebene nicht überdeckt, dazwischen zählen nicht) müssen zur eingerasteten Ebene passen, bevor ZEHN sie nennt */
export const LOCK_RUN = 3;
/** So oft darf der Hinweis ohne Verbindung in einer Runde erscheinen */
export const LOCK_HINT_LIMIT = 2;

/** Ein Anschlag: was erwartet war und was ankam (richtig, wenn beides gleich ist); `TypingState.recent` merkt sich die letzten */
export interface Attempt {
  readonly expected: string;
  readonly typed: string;
  /** Stelle im Text, an der die Marke stand */
  readonly at: number;
  /** von der Eingabe verworfen (Ziffernblock): zählt nirgends, die Marke blieb stehen; hier nur ein möglicher Beleg */
  readonly discarded?: true;
  /**
   * So viele Anschläge hat die Eingabe in dieser Runde vorher verworfen (fehlt, solange es keiner war). Mitgezählt statt aus `recent` abgezählt, weil
   * `recent` nur die letzten Anschläge hält: Der Versatz im Flow-Modus gilt auch für verworfene Anschläge, die dort schon herausgefallen sind.
   */
  readonly skipped?: number;
}

/** Eine Ebene, die sich einrasten lässt */
export interface LayerLock {
  /** Bezeichner und Nummer der Ebene (die Nummer steht in den Meldungen der Tastatur) */
  id: string;
  number: number;
  /** deutscher Titel der Ebene („Zahlen“) */
  title: string;
  /** Namen der Tasten, von denen jede die Ebene löst: die Taste, die sie auf der Grundebene hält („Zahlen“); bei einer Ebene mit `when` die Haltetasten der dort genannten Ebenen */
  releaseKeys: readonly string[];
  /**
   * Zeichen der Grundebene (ohne und mit Umschalt, auch die benannter Tasten) → das Zeichen, das ihr Platz bei eingerasteter Ebene schreibt (mit Umschalt: das Umschalt-Zeichen
   * der Ebene; fehlt es, ändert Umschalt dort nichts), oder `null`, wenn der Anschlag nichts verrät: Der Platz schreibt dann kein Zeichen (Pfeile, Medien), oder
   * ein Umschalt-Zeichen würde zu dem, was seine Taste ohne Umschalt ohnehin schreibt (`_` → `-`, wie ein vergessenes Shift). Nur Zeichen, die die
   * Ebene nicht an anderer Stelle selbst schreibt (sonst bliebe das Zeichen tippbar). Die Schlüssel sind damit genau die Zeichen, die dann nicht mehr tippbar sind.
   */
  shadow: ReadonlyMap<string, string | null>;
  /**
   * Die Zeichen aus `shadow`, deren Platz auf der Ebene eine Taste des Ziffernblocks sendet: ZEHN verwirft sie (`discarded`). Nur für diese Ebene ist ein verworfener
   * Anschlag ein Beleg; ein anderes Zeichen derselben Schreibweise (die `/` der Symbole) kommt nie aus dem Ziffernblock
   */
  numpad: ReadonlySet<string>;
}

/**
 * Von den Ebenen, auf die etwas zutrifft, die oberste: Der Vorrang folgt der Nummer der Ebene (dem Bit der Firmware), nicht der Reihenfolge der Liste (`order`). Sind zwei Ebenen
 * eingerastet, gewinnt die mit der höchsten Nummer (eine durchlässige Taste fällt zur nächsttieferen); der Hinweis nennt so die Ebene, die das Kind wirklich sieht.
 */
const highest = (locks: readonly LayerLock[], applies: (l: LayerLock) => boolean): LayerLock | undefined =>
  locks.filter(applies).reduce<LayerLock | undefined>((top, l) => (top === undefined || l.number > top.number ? l : top), undefined);

/**
 * Ohne Verbindung: Welche einrastbare Ebene erklärt diese Anschläge? Seit dem letzten Bruch müssen `LOCK_RUN` Belege kommen: Anschläge, die
 * genau das Zeichen sind, das der Platz des gemeinten Zeichens auf der Ebene schreibt. Auch ein verworfener Anschlag (`discarded`, der
 * Ziffernblock) ist ein Beleg, wenn er passt und der Platz auf der Ebene den Ziffernblock sendet (`numpad`): Auf der Zahlen-Ebene sendet der Platz des h die `/` des Ziffernblocks.
 * Richtige Anschläge auf Plätzen, die die Ebene nicht überdeckt (die linke Hand bei den Zahlen, Leerzeichen), passen zu einer eingerasteten Ebene
 * und werden übersprungen; ein richtiger Anschlag auf einem überdeckten Platz zeigt, dass sie nicht (mehr) eingerastet ist, und jeder andere
 * Fehler (ein Tippfehler daneben) bricht die Folge ebenfalls ab. Ein verworfener Anschlag, der zu keiner Ebene passt, sagt nichts; passt er zu einer
 * (nur sie sendet dort den Ziffernblock), bricht er die Folge der anderen ab.
 * Gemeint ist das erwartete Zeichen. Im Flow-Modus (`flowText`, der Text der Runde) tippt das Kind nach einem verworfenen Anschlag aber weiter,
 * während die Marke stehen blieb: Es meint dann das Zeichen so viele Stellen weiter, wie in der Runde vorher Anschläge verworfen wurden
 * (`skipped`). Ein verworfener Anschlag passt auch, wenn er zum Zeichen an der Marke passt: Wer sieht, dass die Marke am h stehen bleibt, drückt
 * dort noch einmal.
 * Eine Ebene ohne Zeichen auf diesen Plätzen (Pfeile, Medien) erklärt nie etwas: Der Browser sieht dann keinen Anschlag. Ein gemeintes Zeichen,
 * das die Ebene selbst schreibt (eine erwartete Ziffer), ist kein Beleg.
 *
 * Ergebnis: **alle** Ebenen, zu denen die Anschläge passen, die mit der kleinsten Nummer zuerst. Schreiben zwei Ebenen auf den betroffenen Plätzen dasselbe
 * (Zahlen und Symbole), lässt sich nicht sagen, welche es ist, und der Hinweis nennt beide.
 */
export function lockExplaining(locks: readonly LayerLock[] | undefined, recent: readonly Attempt[], flowText?: string): readonly LayerLock[] {
  if (!locks) return [];
  // `get` liefert für ein Zeichen, das die Ebene nicht überdeckt, `undefined`, für einen Platz ohne Zeichen `null`: beides nie ein Anschlag
  const fits = (l: LayerLock, meant: string | undefined, typed: string): boolean => meant !== undefined && l.shadow.get(meant) === typed;
  const meantBy = (a: Attempt): string | undefined => (flowText === undefined ? a.expected : flowText[a.at + (a.skipped ?? 0)]);
  /** Passt dieser verworfene Anschlag zum Ziffernblock der Ebene? */
  const sends = (l: LayerLock, a: Attempt): boolean => [meantBy(a), a.expected].some((c) => c !== undefined && l.numpad.has(c) && fits(l, c, a.typed));
  return locks
    .filter((l) => {
      let run = 0;
      for (const a of recent) {
        const meant = meantBy(a);
        if (a.discarded) {
          if (sends(l, a)) run++;
          else if (locks.some((other) => sends(other, a))) run = 0;
        } else if (fits(l, meant, a.typed)) run++;
        else if (meant === undefined || a.typed !== meant || l.shadow.has(meant)) run = 0;
      }
      return run >= LOCK_RUN;
    })
    .sort((a, b) => a.number - b.number);
}

/** Hebt dieser Anschlag die Ebene auf? Er schreibt ein Zeichen, das bei eingerasteter Ebene gar nicht tippbar ist (bei den Zahlen ein Buchstabe der rechten Hand) */
export const releasesLock = (lock: LayerLock, a: Attempt | undefined): boolean => a !== undefined && !a.discarded && lock.shadow.has(a.typed);

/** Der Hinweis ohne Verbindung in einer Runde: wie oft er schon erschienen ist und welche Ebenen er gerade nennt (keine: er steht nicht da) */
export interface LockHintState {
  readonly count: number;
  readonly locks: readonly LayerLock[];
}

export const NO_LOCK_HINT: LockHintState = { count: 0, locks: [] };

/**
 * Der Hinweis ohne Verbindung nach dem letzten Anschlag. Er erscheint, wenn Ebenen die Anschläge erklären (`lockExplaining`), höchstens `LOCK_HINT_LIMIT`-mal je
 * Runde. Steht er da, fällt weg, was der letzte Anschlag löst (`releasesLock`), und lassen die Anschläge nur noch einen Teil der genannten Ebenen zu, nennt er
 * nur diesen; das ist kein neues Erscheinen. Eine Runde ohne Anschlag beginnt von vorn. Ändert sich nichts, kommt `shown` selbst zurück.
 */
export function nextLockHint(shown: LockHintState, locks: readonly LayerLock[] | undefined, recent: readonly Attempt[], flowText?: string): LockHintState {
  if (recent.length === 0) return shown.count === 0 && shown.locks.length === 0 ? shown : NO_LOCK_HINT;
  const explained = lockExplaining(locks, recent, flowText);
  if (shown.locks.length === 0) {
    return explained.length > 0 && shown.count < LOCK_HINT_LIMIT ? { count: shown.count + 1, locks: explained } : shown;
  }
  const open = shown.locks.filter((l) => !releasesLock(l, recent.at(-1)));
  const still = open.filter((l) => explained.includes(l));
  const left = still.length > 0 ? still : open;
  return left.length === shown.locks.length ? shown : { count: shown.count, locks: left };
}

/**
 * Mit Verbindung: Welche eingerastete einrastbare Ebene steht dem erwarteten Zeichen im Weg? Das Zeichen liegt auf der Grundebene, die Ebene überdeckt
 * seinen Platz und schreibt es nicht selbst. Eine erwartete Ziffer, die die Ebene schreibt, ist kein Grund. Es zählt nur, was die Tastatur als eingerastet
 * meldet (`lockedLayers`), sofort; eine nur gehaltene Ebene nie.
 */
export function lockInTheWay(locks: readonly LayerLock[] | undefined, state: KeyboardState, expected: string | undefined): LayerLock | undefined {
  if (!locks || expected === undefined) return undefined;
  return highest(locks, (l) => layerLocked(state, l.number) && l.shadow.has(expected));
}
