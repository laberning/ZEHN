// Zeit und Sichtbarkeit der Seite für die Verbindung zur Tastatur (`app/keyboardLink.ts`): echte Timer und das Ereignis `visibilitychange`.

import type { LinkEnv } from '../app/ports.ts';

export const browserLinkEnv: LinkEnv = {
  every(ms, fn) {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
  hidden: () => document.hidden,
  onVisibility(fn) {
    document.addEventListener('visibilitychange', fn);
    return () => document.removeEventListener('visibilitychange', fn);
  },
};
