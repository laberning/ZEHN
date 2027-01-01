// Ports: Schnittstellen zur Außenwelt. Die Adapter liegen in platform/, in Tests gibt es Attrappen.

import type { Profile } from '../domain/profile.ts';

export interface ProfileRepository {
  /** Alle gespeicherten Datensätze, ungeprüft und unsortiert (prüfen und sortieren: loadProfiles in app/profileMigration.ts) */
  list(): Promise<unknown[]>;
  save(p: Profile): Promise<void>;
  remove(id: string): Promise<void>;
}

export type Sfx = 'key' | 'space' | 'lamp1' | 'lamp2' | 'lamp3' | 'error' | 'done' | 'badge' | 'segment' | 'fail' | 'message';

export interface SoundPort {
  play(s: Sfx): void;
  setEnabled(on: boolean): void;
}

/** Zeit, Zufall und IDs – das Einzige, was nicht deterministisch ist. In Tests fest vorgegeben. */
export interface Env {
  now(): number;
  seed(): number;
  id(): string;
}

export interface Deps {
  repo: ProfileRepository;
  sound: SoundPort;
  env: Env;
}

/**
 * Zeit und Sichtbarkeit der Seite für die Verbindung zur Tastatur (`keyboardLink.ts`); die Schicht `app/` kennt keine Timer und kein `document`.
 * Tests geben eine gesteuerte Zeit hinein.
 */
export interface LinkEnv {
  /** Ruft `fn` alle `ms` Millisekunden; die Rückgabe hört auf */
  every(ms: number, fn: () => void): () => void;
  /** Ruft `fn` einmal nach `ms` Millisekunden; die Rückgabe bricht ab */
  after(ms: number, fn: () => void): () => void;
  /** Ist die Seite im Hintergrund (Tab verdeckt)? */
  hidden(): boolean;
  /** Ruft `fn`, wenn die Seite in den Hintergrund oder zurück geht; die Rückgabe hört auf */
  onVisibility(fn: () => void): () => void;
}
