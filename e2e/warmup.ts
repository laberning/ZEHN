import { chromium, type FullConfig } from '@playwright/test';

/**
 * Wärmt den Dev-Server auf: lädt die Startseite einmal und wartet, bis die App steht. Vite übersetzt die Module erst beim
 * ersten Abruf; danach liegen sie im Speicher des Servers, und kein Test zahlt den Kaltstart aus seiner Zeitgrenze.
 * Es nimmt immer Chromium, auch beim Firefox-Lauf: Gewärmt wird der Server, nicht der Browser.
 */
export default async function warmup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) return;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(baseURL, { timeout: 120_000 });
    await page.locator('#root > *').first().waitFor({ timeout: 120_000 });
  } catch (error) {
    throw new Error(`Aufwärmen gescheitert: Die App unter ${baseURL} ist nicht in 2 Minuten erschienen.`, { cause: error });
  } finally {
    await browser.close();
  }
}
