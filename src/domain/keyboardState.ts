// Was die Tastatur über ihre Ebenen meldet (ADR-0010): der Zustand und der Ausweis als Werte, dazu die Schnittstellen zu den Wegen zur Tastatur.
// Pakete bauen und lesen steht in `keyboardProtocol.ts`; dort und in der Beschreibung des Protokolls stehen alle Plätze und Zahlen.

/** Was die Tastatur zuletzt gemeldet hat (nur, was das Bild braucht; die Bits wie in der Beschreibung des Protokolls) */
export interface KeyboardState {
  /** Nummer der obersten aktiven Ebene. Zur Diagnose: Das Bild rechnet mit `layers`. */
  topLayer: number;
  /** Gehaltene Umschalter (wie im USB-Bericht: Bit 0 Strg, 1 Shift, 2 Alt, 3 Win, 4 bis 7 dasselbe rechts); mit offener Bestellung immer aktuell */
  mods: number;
  /** Gemerkte Umschalter (One Shot), gleiche Bits */
  oneshotMods: number;
  /** Aktive Ebenen als Bits (Bit n = Ebene n), gehalten oder eingerastet */
  layers: number;
  /** Die davon eingerasteten Ebenen als Bits. Was in `layers` steht und hier nicht, ist nur gehalten. */
  lockedLayers: number;
  /** Grundebene als Bits */
  defaultLayers: number;
}

/** Woran man eine Belegung erkennt: was die Firmware meldet und der Ausweis der Belegung nennt (`this_layout`) */
export interface LayoutIdentity {
  /** Name der Belegung (`layout_name`) */
  name: string;
  /** Fassungsnummer der Belegung (`layout_revision`) */
  revision: number;
  /** Kennzahl genau dieser Belegung ab Werk */
  hash: number;
}

/** Der Ausweis der Tastatur (Antwort auf `identify`); „in VIA geänderte Tasten“ ändern ihn nicht */
export interface KeyboardIdentity extends LayoutIdentity {
  /** Zahl der Ebenen der Firmware (zur Diagnose, kein Code entscheidet danach) */
  layerCount: number;
  /** Protokollfassung, die die Tastatur meldet (zur Diagnose, kein Code entscheidet danach) */
  protocolVersion: number;
}

/** Zwei Ausweise gleich? Dann ändert sich nichts (kein Neuzeichnen) */
export const sameIdentity = (a: KeyboardIdentity | null, b: KeyboardIdentity | null): boolean =>
  a === b || (a !== null && b !== null && a.name === b.name && a.revision === b.revision && a.hash === b.hash && a.layerCount === b.layerCount && a.protocolVersion === b.protocolVersion);

/** Shift links (Bit 1) und rechts (Bit 5) in den Umschalter-Bytes (`mods`, `oneshotMods`) */
export const SHIFT_BITS = 0b0010_0010;

/** Zwei Zustände gleich? Dann ändert eine Meldung nichts (kein Neuzeichnen) */
export const sameState = (a: KeyboardState | null, b: KeyboardState | null): boolean =>
  a === b || (a !== null && b !== null && a.topLayer === b.topLayer && a.mods === b.mods && a.oneshotMods === b.oneshotMods && a.layers === b.layers && a.lockedLayers === b.lockedLayers && a.defaultLayers === b.defaultLayers);

/** Ist diese Ebene (Nummer) gehalten oder eingerastet? Die Grundebene gilt immer. */
export const layerActive = (state: KeyboardState, layer: number): boolean => ((state.layers | state.defaultLayers) & (1 << layer)) !== 0;

/** Ist diese Ebene (Nummer) eingerastet? Eine nur gehaltene nicht. */
export const layerLocked = (state: KeyboardState, layer: number): boolean => (state.lockedLayers & (1 << layer)) !== 0;

/** Wird Shift gehalten oder wartet er als gemerkter Umschalter auf die nächste Taste? Beides zeigt das Bild gleich. */
export const shiftActive = (state: KeyboardState): boolean => ((state.mods | state.oneshotMods) & SHIFT_BITS) !== 0;

// ---------- Wege zur Tastatur ----------
// Hier und nicht in `app/`, weil auch `dev/` (der Emulator) sie umsetzt und nur `domain/` importieren darf.

/** Ein offener Weg zur Tastatur: sendet und empfängt Pakete (`PACKET_SIZE` Bytes) */
export interface KeyboardTransport {
  send(packet: Uint8Array): void;
  /** Hörer für jedes Paket von der Tastatur (ein Hörer) */
  onPacket(listener: (packet: Uint8Array) => void): void;
  /** Hörer für das Ende der Verbindung (abgezogen, Tab geschlossen, Gegenstelle weg), nicht für `close()` */
  onClose(listener: () => void): void;
  close(): void;
}

/** Eine Art, die Tastatur zu erreichen (WebHID, Emulator) */
export interface KeyboardDevice {
  /** Kann dieser Weg hier überhaupt gehen (der Browser kann WebHID)? */
  readonly supported: boolean;
  /** Still wiederfinden, ohne Dialog: schon erlaubtes Gerät, laufender Emulator. `null`, wenn keins da ist. */
  find(): Promise<KeyboardTransport | null>;
  /** Um Erlaubnis bitten (Dialog des Browsers): nur aus einem Klick aufrufen; Wege ohne Dialog haben es nicht */
  request?(): Promise<KeyboardTransport | null>;
  /** Hörer für „ein Gerät ist dazugekommen“ (WebHID: `connect`-Ereignis); die Rückgabe hört auf. Wege ohne so ein Ereignis haben es nicht. */
  onAvailable?(listener: () => void): () => void;
}

/** Wie es der Verbindung geht (Anzeige in der Ecke des Tastaturbilds): `off` = hier nicht anzubieten (keine Tastatur mit Ebenen gewählt oder der Browser kann es nicht) */
export type LinkStatus = 'off' | 'idle' | 'connecting' | 'live' | 'foreign';

/** Was die Schale der Verbindung (`app/keyboardLink.ts`) dem Store anbietet: der Klick auf „Tastatur verbinden“ */
export interface KeyboardControl {
  /** Verbinden, wenn nötig mit dem Dialog des Browsers: nur aus einem Klick aufrufen */
  connect(): Promise<void>;
}
