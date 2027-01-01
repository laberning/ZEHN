// Gemeinsame Schritte der Browser-Tests (smoke.spec.ts, layout.spec.ts, keyboard.spec.ts, funk.spec.ts): Fenstergrößen, Messungen und Wege durch die App.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Dialog, type Locator, type Page } from '@playwright/test';

/** Profil „Lena“ anlegen (mit der Corne als Ausrüstung, wenn `corne` gesetzt ist); danach beginnt der Prolog */
export async function createProfile(page: Page, { corne = false } = {}) {
  await page.goto('/');
  await page.getByRole('button', { name: /Agentin oder Agent werden/ }).click();
  await page.getByPlaceholder('Wie heißt du?').fill('Lena');
  if (corne) await page.getByRole('button', { name: /Corne46-Tastatur/ }).click();
  await page.getByRole('button', { name: /Rekrutierung abschließen/ }).click();
}

/** Dialog bis zum Ende durchklicken; bei Antworten die erste wählen. `onStep` läuft vor jedem Klick (Messungen). */
export async function finishDialog(page: Page, onStep?: () => Promise<void>) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  while (await dialog.isVisible()) {
    await onStep?.();
    const choice = page.locator('.choice').first();
    if (await choice.isVisible()) await choice.click();
    else await page.locator('.dialog-foot button').click();
  }
}

interface BackupOptions {
  corne?: boolean;
  /** Abzeichen, die im Spielstand fehlen sollen: Ist ihre Bedingung erfüllt, bringt sie die nächste Runde */
  withoutBadges?: readonly string[];
}

/**
 * Gesicherte Akte aus e2e/fixtures laden (Datei-Sicherung der Startseite) und wählen (mit `corne` als Agent mit der Corne); danach steht man im Hauptquartier.
 * Die Sicherungen sind alt: Krümel begrüßt zurück (der Gruß verschwindet, sobald etwas gespeichert wird – darum erst nach
 * dem Neuladen, beim Wählen der Akte). Gibt es die Akte schon (zweites Laden im selben Test), wird sie überschrieben.
 */
export async function loadBackup(page: Page, file: string, { corne = false, withoutBadges = [] }: BackupOptions = {}) {
  const overwrite = (dialog: Dialog) => void dialog.accept(); // „Die Akte gibt es schon. Überschreiben?“
  page.on('dialog', overwrite);
  await page.goto('/');
  const path = fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url));
  const backup = JSON.parse(readFileSync(path, 'utf8')) as { profile: { id: string; keyboard?: string; badges: Record<string, number>; story: { log: unknown[] } } };
  const { id, story } = backup.profile;
  // `corne`: derselbe Spielstand als Agent mit der Corne (die Lerneinheiten sind für beide Tastaturen dieselben)
  if (corne) backup.profile.keyboard = 'corne';
  for (const id of withoutBadges) delete backup.profile.badges[id];
  await page.getByTestId('backup-input').setInputFiles(corne || withoutBadges.length ? { name: file, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) } : path);
  await expect(page.locator('.screen.hq')).toBeVisible();
  page.off('dialog', overwrite);
  // Speichern läuft im Hintergrund. Erst neu laden, wenn die Akte in der Datenbank steht: Ein Neuladen bricht ein
  // laufendes Speichern ab (unter Last dauert es mit der großen Akte länger als eine Sekunde).
  await expect
    .poll(
      () =>
        page.evaluate(
          ({ id, entries }) =>
            new Promise<boolean>((resolve) => {
              const open = indexedDB.open('zehn');
              open.onerror = () => resolve(false);
              open.onsuccess = () => {
                const db = open.result;
                if (!db.objectStoreNames.contains('profiles')) return (db.close(), resolve(false));
                const get = db.transaction('profiles').objectStore('profiles').get(id);
                get.onsuccess = () => (db.close(), resolve((get.result as { story?: { log: unknown[] } } | undefined)?.story?.log.length === entries));
                get.onerror = () => (db.close(), resolve(false));
              };
            }),
          { id, entries: story.log.length },
        ),
      { message: 'Akte gespeichert', timeout: 20_000 },
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: /Lena/ })).toBeVisible();
  await page.getByRole('button', { name: /Lena/ }).click();
  await expect(page.locator('.screen.hq')).toBeVisible();
  await expect(page.locator('.kruemel-tip.welcome')).toBeVisible();
}

export const TARGETS = [
  { name: 'iPad quer', width: 1024, height: 650 },
  { name: 'iPad hochkant', width: 768, height: 950 },
  { name: 'Android-Tablet quer', width: 1280, height: 700 },
  { name: 'Android-Tablet hochkant', width: 800, height: 1180 },
  { name: 'kleiner Laptop, altes Tablet', width: 1024, height: 560 },
  { name: 'Monitor 1280×900', width: 1280, height: 900 },
  { name: 'Monitor 1920×1080', width: 1920, height: 1080 },
];
export const PHONES = [
  { name: 'Handy hochkant', width: 390, height: 750 },
  { name: 'Handy quer', width: 844, height: 350 },
];

export const TOL = 1; // Rundung
/** Entwickler-Abkürzung (nur im Dev-Server, gegen den die Tests laufen): tippt den Rest der Runde fehlerfrei, mit 150 ms je Anschlag */
const SKIP_KEY = 'F9';

/** Warten, bis Ein- und Ausblendungen (endliche CSS-Animationen) fertig sind; das Blinken der Schreibmarke läuft weiter */
export async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

/**
 * Die Runde in so hohem Tempo zu Ende tippen (F9: 400 Anschläge pro Minute), dass der nächste Text mit der Höchstlänge
 * von 400 Zeichen kommt. Danach wartet man auf die nächste Runde (Weiter-Knopf des Zwischenergebnisses).
 */
export async function skipRound(page: Page) {
  await page.keyboard.press(SKIP_KEY);
}

/**
 * Seitenleiste links, Text und Tastatur rechts (Regel wie `useSideLayout`): quer und niedrig, oder breit (ab 1100 px) mit drei und mehr Siegeln
 * (`seals`; ohne Angabe keine Siegel)
 */
export const isSideLayout = (size: { width: number; height: number }, seals = 0) =>
  (size.height < 760 && size.width / size.height >= 5 / 4 && size.width >= 700) || (seals >= 3 && size.width >= 1100);

/** Liegt das Element ganz im Fenster? */
export async function expectInWindow(page: Page, el: Locator, what: string) {
  const box = await el.boundingBox();
  const win = page.viewportSize()!;
  expect(box, `${what}: nicht sichtbar`).not.toBeNull();
  expect(box!.x, `${what}: links hinaus`).toBeGreaterThanOrEqual(-TOL);
  expect(box!.y, `${what}: oben hinaus`).toBeGreaterThanOrEqual(-TOL);
  expect(box!.x + box!.width, `${what}: rechts hinaus`).toBeLessThanOrEqual(win.width + TOL);
  expect(box!.y + box!.height, `${what}: unten hinaus`).toBeLessThanOrEqual(win.height + TOL);
}

export async function expectNoScroll(page: Page, what: string, vertical = true) {
  const { sh, sw, ih, iw } = await page.evaluate(() => ({
    sh: document.documentElement.scrollHeight,
    sw: document.documentElement.scrollWidth,
    ih: window.innerHeight,
    iw: window.innerWidth,
  }));
  expect(sw, `${what}: waagerechte Überbreite`).toBeLessThanOrEqual(iw);
  if (vertical) expect(sh, `${what}: Seite scrollt`).toBeLessThanOrEqual(ih);
}

/** Schreibmarke samt ihrem 1-px-Rahmen und die nächste Zeile ganz im Textfeld (es rollt weich; darum abwarten, bis es steht) */
export async function expectCursorVisible(page: Page, what: string) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const box = document.querySelector<HTMLElement>('.text-scroll')!;
          const cursor = document.querySelector<HTMLElement>('.cursor');
          if (!cursor) return 'keine Schreibmarke';
          const lineHeight = parseFloat(getComputedStyle(box).lineHeight);
          const b = box.getBoundingClientRect();
          const c = cursor.getBoundingClientRect();
          const mid = (c.top + c.bottom) / 2;
          if (mid < b.top || mid > b.bottom) return 'Schreibmarke außerhalb';
          if (c.left - 1 < b.left - 0.5 || c.right + 1 > b.right + 0.5) return 'Rahmen der Schreibmarke seitlich abgeschnitten';
          const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
          return atEnd || mid + lineHeight / 2 + lineHeight <= b.bottom + 1 ? 'ok' : 'nächste Zeile abgeschnitten';
        }),
      { message: `${what}: Schreibmarke und nächste Zeile sichtbar`, timeout: 5000 },
    )
    .toBe('ok');
}

/** Wie viele ganze Zeilen zeigt das Textfeld? */
export async function visibleLines(page: Page) {
  return page.locator('.text-scroll').evaluate((el) => Math.floor((el.clientHeight + 1) / parseFloat(getComputedStyle(el).lineHeight)));
}

/** „Tastatur verbinden“ (oder „Ebenen live“) steht ganz im Tastaturbild, verdeckt keine Taste, und sein Text passt hinein */
export async function expectLinkInCorner(page: Page, what: string) {
  const link = page.locator('.keyboard-link');
  await expectInWindow(page, link, `${what}: „Tastatur verbinden“`);
  const seen = await link.evaluate((el, tol) => {
    const slot = el.closest('.kb-slot')!;
    const inner = (el.querySelector('button') ?? el) as HTMLElement;
    const range = document.createRange();
    range.selectNodeContents(inner);
    const [box, board, text, frame] = [el, slot.querySelector('.keyboard')!, range, inner].map((x) => x.getBoundingClientRect());
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - tol && a.top >= b.top - tol && a.right <= b.right + tol && a.bottom <= b.bottom + tol;
    const covered = [...slot.querySelectorAll('.kb-key')].filter((k) => {
      const r = k.getBoundingClientRect();
      return r.right > box!.left + tol && r.left < box!.right - tol && r.bottom > box!.top + tol && r.top < box!.bottom - tol;
    });
    // der Knopf liegt auf dem Tisch, nicht auf dem Gehäuse: Das reicht ein Drittel
    // einer Taste über jede Taste hinaus (`KEY_MARGIN` in keyCase.ts und die Leuchtkante)
    const first = slot.querySelector<HTMLElement>('.kb-key:not(.kb-name)')!;
    const rim = first.offsetHeight / 3;
    const onCase = [...slot.querySelectorAll('.kb-key')].filter((k) => {
      const r = k.getBoundingClientRect();
      return r.right + rim > frame!.left + tol && r.left - rim < frame!.right - tol && r.bottom + rim > frame!.top + tol && r.top - rim < frame!.bottom - tol;
    });
    return { inBoard: inside(box!, board!), textFits: inside(text!, frame!), covered: covered.length, onCase: onCase.length };
  }, TOL);
  expect(seen, `${what}: „Tastatur verbinden“ im Bild`).toEqual({ inBoard: true, textFits: true, covered: 0, onCase: 0 });
}

/**
 * Die Tippphase passt ins Fenster: Kopf (Übung `.mission-top`, Einsatz `.exam-top`), Text, Hinweiszeile, Schreibmarke und die ganze
 * Tastatur liegen im Fenster, die Seite scrollt nicht; in der Seitenleiste rollt auch sie nicht innen.
 */
export async function expectTypingFits(page: Page, what: string, head: string) {
  await settle(page);
  await expectInWindow(page, page.locator(head), `${what}: Kopf`);
  if (await page.locator('.seal-bar').count()) await expectInWindow(page, page.locator('.seal-bar'), `${what}: Siegel-Leiste`);
  await expectInWindow(page, page.locator('.text'), `${what}: Übungstext`);
  await expectInWindow(page, page.locator('.monitor .hint'), `${what}: Hinweiszeile`);
  await expectInWindow(page, page.locator('.desk-keyboard .keyboard'), `${what}: Tastatur`);
  await expectInWindow(page, page.locator('.kb-key').last(), `${what}: letzte Taste`);
  if (await page.locator('.keyboard-link').count()) await expectLinkInCorner(page, what);
  await expectCursorVisible(page, what);
  await expectNoScroll(page, what);
  if (await page.locator('.with-side').count()) {
    const side = await page.locator('.screen-side').evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(side.scroll, `${what}: die Seitenleiste rollt innen`).toBeLessThanOrEqual(side.client + TOL);
  }
}

export async function measureStory(page: Page, strict: boolean) {
  const box = page.locator('.dialog-box');
  if (strict) {
    await expectInWindow(page, box, 'Gesprächsbox');
    for (const actor of await page.locator('.actor canvas, .actor svg').all()) await expectInWindow(page, actor, 'Figur');
    const foot = page.locator('.dialog-foot button');
    if (await foot.isVisible()) await expectInWindow(page, foot, '„Weiter“');
    for (const choice of await page.locator('.choice').all()) await expectInWindow(page, choice, 'Antwort');
    await expectKeysShown(page);
  }
  await expectNoScroll(page, 'Bilderbuch', strict);
}

/**
 * Die kleine Tastatur einer Bilderbuch-Zeile (wenn die Zeile eine zeigt): ganz im Fenster und wirklich zu sehen, nicht vom Rand der
 * Gesprächsbox beschnitten (das Bild an drei Stellen ist die Tastatur selbst); steht sie über den Figuren, verdeckt sie keine.
 */
export async function expectKeysShown(page: Page) {
  const keys = page.locator('.dialog-keys .keyboard');
  if (!(await keys.isVisible())) return;
  await expectInWindow(page, keys, 'Mini-Tastatur');
  const seen = await keys.evaluate((kb) => {
    const b = kb.getBoundingClientRect();
    return [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]].every(([fx, fy]) => kb.contains(document.elementFromPoint(b.x + b.width * fx!, b.y + b.height * fy!)));
  });
  expect(seen, 'Mini-Tastatur: verdeckt oder beschnitten').toBe(true);
  if (!(await page.locator('.dialog-keys.above-cast').count())) return;
  const kb = (await keys.boundingBox())!;
  for (const actor of await page.locator('.actor canvas, .actor svg').all()) {
    const a = (await actor.boundingBox())!;
    expect(a.y >= kb.y + kb.height - TOL || a.y + a.height <= kb.y + TOL || a.x >= kb.x + kb.width - TOL || a.x + a.width <= kb.x + TOL, 'Mini-Tastatur über den Figuren verdeckt eine').toBe(true);
  }
}

/** Nachgebautes WebHID ohne Gerät (so zeigt auch Firefox den Knopf „Tastatur verbinden“); mit `noHid` im Sitzungsspeicher fehlt es ganz */
export async function fakeHid(page: Page) {
  await page.addInitScript(() => {
    const hid = { getDevices: async () => [], requestDevice: async () => [], addEventListener: () => undefined, removeEventListener: () => undefined };
    Object.defineProperty(navigator, 'hid', { value: sessionStorage.getItem('noHid') ? undefined : hid, configurable: true });
  });
}

/** HQ nach dem Laden einer alten Sicherung: Krümel begrüßt zurück (der Gruß gehört zur Breite des HQ); danach schließen */
export async function closeWelcome(page: Page) {
  await page.getByRole('button', { name: 'Später' }).click();
  await expect(page.locator('.kruemel-tip.welcome')).toHaveCount(0);
}

/** Zurück ins HQ (Knopf; Esc fängt beim Tippen der Text ab) */
export async function backToHq(page: Page) {
  await page.locator('.back-btn').click();
  await expect(page.locator('.screen.hq')).toBeVisible();
}

/** Der Einsatz des letzten Akts: Knopf im HQ, bis „Einsatz starten“ dasteht */
export async function startLastExam(page: Page) {
  await page.locator('.mission.exam button').last().click();
  // vor dem Einsatz läuft die Bilderbuch-Szene, die die Sicherung (nur per Szenario gespielt) noch nicht gesehen hat
  await expect(page.getByRole('dialog').or(page.getByRole('button', { name: /Einsatz starten/ }))).toBeVisible();
  if (await page.getByRole('dialog').isVisible()) await finishDialog(page);
  await expect(page.getByRole('button', { name: /Einsatz starten/ })).toBeVisible();
}

/** Ab so vielen Zeichen gilt ein Übungstext als lang (nach einer schnellen Runde kommt die Höchstlänge von 400) */
export const LONG_TEXT = 380;

/**
 * Eigene Zeitgrenze für die langen Tests: Sie klicken ganze Szenen durch oder spielen Spiele und messen an jedem Schritt das Layout, allein brauchen sie
 * bis gut 20 s. Mit der allgemeinen Grenze (30 s) rissen sie, sobald der Rechner nebenher etwas anderes tut.
 */
export function allowLongTest() {
  test.setTimeout(90_000);
}

/** Der Übungstext steht und ist lang; liefert ihn */
export async function expectLongText(page: Page, what = 'Text der Runde') {
  await expect(page.locator('.text')).toBeVisible();
  const text = (await page.locator('.text').getAttribute('data-text')) ?? '';
  expect(text.length, what).toBeGreaterThanOrEqual(LONG_TEXT);
  return text;
}

/** Die laufende Runde schnell zu Ende tippen und weiter: Die nächste hat den langen Text; liefert ihn */
export async function startLongRound(page: Page) {
  await skipRound(page);
  await page.getByRole('button', { name: /Weiter/ }).click();
  return expectLongText(page);
}

/** Gesicherte Akte laden und Krümels Gruß schließen */
export async function openBackup(page: Page, file: string, options: BackupOptions = {}) {
  await loadBackup(page, file, options);
  await closeWelcome(page);
}

/** Im Hauptquartier den Funk öffnen und dort den Chat „ZEHN intern“ */
export async function openInternalChat(page: Page) {
  await page.getByRole('button', { name: /Funk/ }).first().click();
  await page.locator('.funk-chats .funk-chat', { hasText: /ZEHN intern/ }).click();
}

/** Ein CSS-Maß (`var(--kb-min)`, `calc(…)`) in Pixeln, gemessen als Breite eines unsichtbaren Elements darin */
export async function cssPx(container: Locator, width: string) {
  return container.evaluate((el, width) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;width:${width}`;
    el.append(probe);
    const px = probe.getBoundingClientRect().width;
    probe.remove();
    return px;
  }, width);
}

/**
 * Die Einheit des Tastaturbilds (`--kb-unit`, der Platz einer Taste) in Pixeln. Die Kappe darin ist etwas kleiner (`--kb-inset`), ihre Höhe ist
 * darum nicht das Maß des Bildes.
 */
export const kbUnit = (keyboard: Locator) => cssPx(keyboard, 'var(--kb-unit)');

/**
 * Welche dieser Elemente zeigen Schrift oder Zeichen über ihren eigenen Rand hinaus (um mehr als `tol` Pixel)? Das Treffer-Element (`.kb-flash`)
 * ragt mit Absicht in den Zwischenraum und zählt nicht.
 */
export const labelsOutside = (keys: Locator, tol: number) =>
  keys.evaluateAll(
    (els, tol) =>
      els
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const range = document.createRange();
          return [...el.childNodes]
            .filter((n) => !(n instanceof Element && n.classList.contains('kb-flash')))
            .flatMap((n) => (range.selectNode(n), [...range.getClientRects()]))
            .some((t) => t.width > 0 && (t.left < box.left - tol || t.right > box.right + tol || t.top < box.top - tol || t.bottom > box.bottom + tol));
        })
        .map((el) => el.textContent),
    tol,
  );

/** Bei der Mindestgröße des Bildes bleibt jede Beschriftung in ihrer Kappe (das Bild wird dafür kurz auf diese Größe gezwungen) */
export async function expectLabelsInCapsAtMin(page: Page, what: string) {
  const slot = page.locator('.desk-keyboard .kb-slot');
  const unit = await cssPx(slot, 'var(--kb-min)');
  const width = unit * (await cssPx(slot, 'calc(var(--kb-w) * 1px)'));
  const height = unit * (await cssPx(slot, 'calc(var(--kb-h) * 1px)'));
  const old = await slot.evaluate((slot: HTMLElement, { width, height }) => {
    const old = slot.style.cssText;
    slot.style.maxWidth = `${width}px`;
    slot.style.height = `${height}px`; // Größen-Container: ohne Höhe wäre er 0 hoch
    return old;
  }, { width, height });
  expect(await labelsOutside(slot.locator('.kb-key'), 0.5), `${what}: Beschriftungen ragen an der Mindestgröße aus der Kappe`).toEqual([]);
  await slot.evaluate((slot: HTMLElement, old) => void (slot.style.cssText = old), old);
}

/**
 * Die Kappen lassen auf beiden Tastaturen denselben Zwischenraum (`expected`, in Anteilen der Einheit) und reichen nie auf die Nachbartaste:
 * gemessen zwischen den Tasten F und G.
 */
export async function expectKeyGap(page: Page, expected: number) {
  const key = (text: string) => page.locator('.desk-keyboard .kb-key', { hasText: new RegExp(`^${text}$`) }).first();
  const [f, g] = [(await key('f').boundingBox())!, (await key('g').boundingBox())!];
  const unit = await kbUnit(page.locator('.desk-keyboard .keyboard'));
  expect((g.x - f.x - f.width) / unit, 'Zwischenraum zwischen F und G').toBeCloseTo(expected, 2);
}
