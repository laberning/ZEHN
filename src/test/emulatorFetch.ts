// Das nachgebaute `fetch` der Emulator-Tests: Je Port liefert es dessen config.json; ein Port, der fehlt, lehnt ab (dort läuft nichts).

import type { EmulatorEnv } from '../dev/emulatorInput.ts';

export const portFetch = (ports: Readonly<Record<number, unknown>>): EmulatorEnv['fetch'] => async (url) => {
  const port = Number(/:(\d+)\//.exec(url)![1]);
  if (!(port in ports)) throw new Error('refused');
  return { ok: true, json: async () => ports[port] };
};
