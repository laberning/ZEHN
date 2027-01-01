// Ein nachgebautes `matchMedia` für Komponententests: happy-dom wertet Medienbedingungen nicht nach der Fenstergröße des Browsers aus.
// Gilt eine Bedingung, ist `matches` wahr; `set` wechselt sie und meldet es den Hörern wie der Browser beim Ändern der Fenstergröße.

import { vi } from 'vitest';

export interface MediaStub {
  /** Die Bedingungen, die gelten, neu setzen; wer zuhört, wird benachrichtigt */
  set(matching: readonly string[]): void;
}

/** Stellt `window.matchMedia` nach; die Bedingungen in `matching` gelten. Der Rest gilt nicht. (`unstubGlobals` stellt es nach jedem Test zurück.) */
export function stubMedia(matching: readonly string[] = []): MediaStub {
  let current = new Set(matching);
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return current.has(query);
    },
    media: query,
    addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
  }));
  return {
    set(next) {
      current = new Set(next);
      for (const fn of [...listeners]) fn();
    },
  };
}
