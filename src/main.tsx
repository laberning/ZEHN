// Composition Root: hier – und nur hier – werden die echten Adapter mit dem Store verbunden.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './ui/styles/index.css';
import { keepConnected } from './app/keyboardLink.ts';
import { createGameStore } from './app/store.ts';
import { browserEnv } from './platform/browserEnv.ts';
import { browserLinkEnv } from './platform/linkEnv.ts';
import { dexieRepository } from './platform/dexieRepository.ts';
import { browserWebHid } from './platform/webHid.ts';
import { webAudioSound } from './platform/webAudioSound.ts';
import { App } from './shell/App.tsx';
import { GameProvider } from './ui/app/GameProvider.tsx';

const store = createGameStore({ repo: dexieRepository(), sound: webAudioSound, env: browserEnv });

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <GameProvider store={store}>
      <App />
    </GameProvider>
  </StrictMode>,
);

// Nur `npm run dev`: Tastendrücke des Tastatur-Emulators des Projekts Keynik ins Spiel holen (im gebauten Spiel nicht enthalten)
if (import.meta.env.DEV) void import('./dev/emulatorInput.ts').then((m) => m.startInBrowser());
// Die Tastatur meldet ihre Ebenen (ADR-0010), solange ein Agent mit Keynik-Tastatur gewählt ist: über WebHID, erst nach „Tastatur verbinden“ (oder still, wenn schon
// erlaubt). Nur `npm run dev`: zuerst der Tastatur-Emulator; ohne ihn bleibt es bei WebHID.
const webHid = browserWebHid();
const keep = (device: Parameters<typeof keepConnected>[1]) => keepConnected(store, device, browserLinkEnv);
if (import.meta.env.DEV) void import('./dev/emulatorLink.ts').then((m) => keep(m.firstDevice(...[m.emulatorDeviceInBrowser(), webHid].filter((d) => d !== undefined))));
else keep(webHid);
