import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PW_PORT || 5174);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error(`PW_PORT ist kein gültiger Port: ${process.env.PW_PORT}`);
const WORKERS = process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : undefined;
if (WORKERS !== undefined && (!Number.isInteger(WORKERS) || WORKERS < 1)) throw new Error(`PW_WORKERS ist keine Zahl ab 1: ${process.env.PW_WORKERS}`);

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  // In der Pipeline (CI gesetzt) lässt ein vergessenes test.only den Lauf scheitern, statt Tests still auszulassen.
  forbidOnly: !!process.env.CI,
  // Die Tests hängen nicht voneinander ab (jeder hat seinen eigenen Browser-Kontext und damit seinen eigenen Spielstand):
  // Sie laufen nebeneinander, auch innerhalb einer Datei. PW_WORKERS=<Zahl> stellt die Zahl der Arbeiter ein
  // (1 = der Reihe nach, zum Eingrenzen eines Fehlers); ohne Angabe sind es sechs, in der Pipeline so viele, wie Playwright dort vorsieht.
  fullyParallel: true,
  workers: WORKERS ?? (process.env.CI ? undefined : 6),
  // Lädt die App einmal, bevor die Tests starten: Der Dev-Server übersetzt die Module beim ersten Abruf, und ohne diesen
  // Schritt zahlen die ersten Tests diese Zeit aus ihrer eigenen Zeitgrenze.
  globalSetup: './e2e/warmup.ts',
  // PW_HOST=<IP> testet über die Netzwerk-Adresse (keine "sichere Umgebung" wie localhost).
  // PW_PORT=<Port> weicht aus, wenn 5174 belegt ist (unter WSL teilt Windows den Portraum und vergibt
  // auch niedrige Ports als Quellports ausgehender Verbindungen).
  use: { baseURL: `http://${process.env.PW_HOST ?? 'localhost'}:${PORT}`, viewport: { width: 1280, height: 900 } },
  // VITE_EMULATOR=off: der Adapter für den Tastatur-Emulator (nur Dev-Server) bleibt aus, ein laufender Emulator stört die Tests nicht
  webServer: { command: `npx vite --port ${PORT} --strictPort --host`, port: PORT, reuseExistingServer: true, env: { VITE_EMULATOR: 'off' } },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    // Firefox braucht je Test mehr Rechenzeit: Mit sechs Arbeitern dauerte der längste Test (Spielhalle 1920×1080 mit der Corne) 27 bis 28 s statt
    // 13 s allein (mit vieren 20 s). Darum höchstens vier Firefox-Arbeiter. Die langen Tests haben ihre eigene Zeitgrenze (`allowLongTest` in e2e/helpers.ts).
    { name: 'firefox', use: { browserName: 'firefox' }, workers: 4 },
  ],
});
