// Browser-Tests (Layout): Passt alles ohne Scrollen ins Fenster? Nur ein echter Browser kann Maße messen.
// Zielgrößen sind Fenster nach Abzug der Browserleiste: Tablets, kleine Laptops, große Monitore.
// Handys sind kein Ziel, hier muss nur "sinnvoll" gelten: nichts Wichtiges ragt seitlich hinaus, Scrollen ist erlaubt.
// Was am Tastaturbild hängt (normale Tastatur und Corne), prüft keyboard.spec.ts.

import { expect, test, type Page } from '@playwright/test';
import { PHONES, TARGETS, TOL, allowLongTest, backToHq, closeWelcome, createProfile, expectCursorVisible, expectInWindow, expectLongText, expectNoScroll, expectTypingFits, finishDialog, isSideLayout, loadBackup, measureStory, openBackup, openInternalChat, settle, skipRound, startLastExam, startLongRound, visibleLines } from './helpers.ts';

for (const size of [...TARGETS, ...PHONES]) {
  const strict = TARGETS.includes(size);
  test(`Layout ${size.name} ${size.width}×${size.height}: Bilderbuch und Übung`, async ({ page }) => {
    allowLongTest();
    await page.setViewportSize({ width: size.width, height: size.height });

    // Startseite ohne Akten: Überschrift, Krümels Zeile, Absatz und Chips bleiben in der Breite (scrollen nach unten darf sie)
    await page.goto('/');
    await expect(page.locator('.start-kruemel')).toBeVisible();
    await expectNoScroll(page, 'Startseite', false);
    for (const sel of ['.start-headline', '.start-kruemel', '.pitch', '.start-chips']) {
      const box = await page.locator(sel).boundingBox();
      expect(box!.x, `Startseite ${sel}: links hinaus`).toBeGreaterThanOrEqual(-TOL);
      expect(box!.x + box!.width, `Startseite ${sel}: rechts hinaus`).toBeLessThanOrEqual(size.width + TOL);
    }

    // Rekrutierungsbogen: Esc mit Eingabe fragt nach; die Zeile schwebt im Fenster und verdeckt kein Feld und keinen Knopf
    await page.getByRole('button', { name: /Agentin oder Agent werden/ }).click();
    await page.getByPlaceholder('Wie heißt du?').fill('Lena');
    await page.locator('h1').click(); // Fokus aus dem Feld: Esc gilt überall
    const formBoxes = () =>
      page.locator('input:visible, button:visible').evaluateAll((els) =>
        els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })),
      );
    const formBefore = await formBoxes();
    // Esc zählt erst nach der Sperrzeit von useKey: so lange erneut drücken, bis die Zeile da ist
    const create = page.locator('.esc-again');
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(create).toBeVisible({ timeout: 300 });
    }).toPass();
    await expect(page.getByRole('heading', { name: 'Rekrutierungsbogen' }), 'erstes Esc bricht den ausgefüllten Bogen nicht ab').toBeVisible();
    await expectInWindow(page, create, 'Esc-Rückfrage im Rekrutierungsbogen');
    expect(await formBoxes(), 'Esc-Rückfrage verschiebt im Bogen nichts').toEqual(formBefore);
    const row = (await create.boundingBox())!;
    for (const box of formBefore) {
      const apart = box.y >= row.y + row.height - TOL || box.y + box.height <= row.y + TOL || box.x >= row.x + row.width - TOL || box.x + box.width <= row.x + TOL;
      expect(apart, 'Esc-Rückfrage verdeckt im Bogen ein Feld oder einen Knopf').toBe(true);
    }
    await page.keyboard.press('Shift+A');
    await expect(create).toHaveCount(0);

    await createProfile(page);

    // Prolog: bei jedem Schritt (Text, Antworten, andere Figuren) messen, nachdem die Box hereingeglitten ist
    await expect(page.locator('.dialog-box')).toBeVisible();
    await finishDialog(page, async () => {
      await settle(page);
      await measureStory(page, strict);
    });

    await expect(page.getByText(/Akt 1 · Grundreihe/)).toBeVisible();
    // Handy (Akt 1): HQ und Agentenakte ohne Überbreite (Akt 7 misst der Test mit der gesicherten Akte)
    if (!strict) {
      await expectNoScroll(page, 'HQ (Akt 1)', false);
      await page.getByRole('button', { name: 'Agentenakte' }).click();
      await expect(page.locator('.screen.akte')).toBeVisible();
      await expectNoScroll(page, 'Agentenakte (Akt 1)', false);
      await page.locator('.back-btn').click();
      await expect(page.locator('.screen.hq')).toBeVisible();
    }

    // Übungsbildschirm: Aufwärmen in hohem Tempo, dann die erste Übungsrunde mit dem längsten Text (400 Zeichen)
    await page.getByRole('button', { name: /Kalibrierung/ }).click();
    await finishDialog(page);
    await expect(page.locator('.text')).toBeVisible();
    const text = await startLongRound(page);
    await settle(page);

    const keyboard = page.locator('.desk-keyboard .keyboard');
    if (strict) {
      // Kopfzeile, Siegel-Leiste, Text, Hinweiszeile und die ganze Tastatur, am Anfang des langen Texts
      await expectTypingFits(page, 'Übungsbildschirm', '.mission-top');
      // lesbar: Tastenbeschriftung mindestens 11 px
      const fontPx = await page.locator('.kb-key').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(fontPx).toBeGreaterThanOrEqual(11);

      // Umschalt gehalten: die Beschriftung wechselt, die Tastatur springt nicht (gleiche Maße, nichts ragt hinaus)
      const keyRects = () =>
        page.locator('.desk-keyboard .kb-key').evaluateAll((els) => els.map((el) => {
          const r = el.getBoundingClientRect(); // Breite, Höhe und Platz in der Reihe; die gedrückte Taste sinkt 2 px (Absicht), das zählt nicht
          return [r.x, r.width, r.height];
        }));
      const restRects = await keyRects();
      await page.keyboard.down('Shift');
      await expect(page.locator('.desk-keyboard .kb-key', { hasText: /^A$/ })).toBeVisible();
      // je Maß höchstens 0,1 px Unterschied: die pulsierende Zieltaste schwankt im Bruchteil (bei Tasten mit Bruchteil-Höhe kippte ein Runden auf Zehntel)
      const shiftRects = await keyRects();
      expect(shiftRects.length, 'Tastatur mit gehaltener Umschalttaste: Zahl der Tasten').toBe(restRects.length);
      const moved = shiftRects.flatMap((r, i) => (r.some((v, j) => Math.abs(v - restRects[i][j]) > 0.1) ? [`${i}: ${restRects[i].map((v) => v.toFixed(2))} → ${r.map((v) => v.toFixed(2))}`] : []));
      expect(moved, 'Tastatur mit gehaltener Umschalttaste').toEqual([]);
      await expectInWindow(page, keyboard, 'Tastatur mit gehaltener Umschalttaste');
      await page.keyboard.up('Shift');
      await expect(page.locator('.desk-keyboard .kb-key', { hasText: /^a$/ })).toBeVisible();

      // Anordnung: quer und niedrig steht die Leiste links neben dem Text, sonst darüber
      const bar = (await page.locator('.seal-bar').boundingBox())!;
      const box = (await page.locator('.text').boundingBox())!;
      if (isSideLayout(size)) {
        expect(bar.x + bar.width, 'Siegel-Leiste links vom Text').toBeLessThanOrEqual(box.x + TOL);
        if (size.height === 560) {
          // 1024×560: Das Bild folgt der schmaleren Spalte neben der Leiste (Tasten unter 46 px), der lange Text zeigt mindestens vier Zeilen
          const keyHeight = await page.locator('.kb-key').first().evaluate((el) => parseFloat(getComputedStyle(el).height));
          expect(keyHeight, 'Tastenhöhe').toBeGreaterThanOrEqual(26);
          expect(keyHeight, 'Tastenhöhe').toBeLessThanOrEqual(44);
          expect(await visibleLines(page), 'sichtbare Zeilen').toBeGreaterThanOrEqual(4);
        }
      } else {
        expect(bar.y + bar.height, 'Siegel-Leiste über dem Text').toBeLessThanOrEqual(box.y + TOL);
      }

      // Große Fenster: Auch beim langen Text hat das Tastaturbild seine volle Größe (46 px, wie vor der Rechnung aus dem Platz), der Text drei Zeilen
      if (size.width >= 1280 && size.height >= 900) {
        const keyHeight = await page.locator('.desk-keyboard .kb-key').first().evaluate((el) => parseFloat(getComputedStyle(el).height));
        expect(keyHeight, 'Tastenhöhe auf großem Fenster').toBeCloseTo(46, 1);
        expect(await visibleLines(page), 'sichtbare Zeilen auf großem Fenster').toBeGreaterThanOrEqual(3);
      }

      // Mitrollen: nach der Hälfte des Texts rollt das Feld mit (zeilenweise), Marke und nächste Zeile bleiben sichtbar
      await page.keyboard.type(text.slice(0, Math.floor(text.length / 2)));
      await expectCursorVisible(page, 'nach der Hälfte');
      await expectInWindow(page, keyboard, 'Tastatur nach der Hälfte');
      await expectNoScroll(page, 'nach der Hälfte');
      // liegt die Marke tiefer, als zwei Zeilen unter dem Anfang noch Platz haben, muss das Feld gerollt sein
      const needsScroll = await page.locator('.text-scroll').evaluate((el) => {
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
        const cursor = el.querySelector<HTMLElement>('.cursor')!;
        return cursor.offsetTop + 2 * lineHeight > el.clientHeight + 1 && el.scrollHeight > el.clientHeight + 1;
      });
      if (needsScroll) expect(await page.locator('.text-scroll').evaluate((el) => el.scrollTop), 'Text ist mitgerollt').toBeGreaterThan(0);

      // Mit Warnzeile (Ziffer vom Ziffernblock) bleibt die Tastatur im Fenster
      await page.keyboard.press('Shift+Numpad1'); // Playwright meldet Numpad1 ohne Umschalt als „End“; mit Umschalt kommt die Ziffer 1 vom Ziffernblock
      await expect(page.getByRole('alert')).toBeVisible();
      await expectTypingFits(page, 'mit Warnzeile', '.mission-top');

      // Mit der Zeile „ab der nächsten Runde“ (Umschalter nach dem ersten Tastendruck) bleibt die Tastatur im Fenster
      await page.getByRole('button', { name: 'Tastatur: an' }).click();
      await expect(page.locator('.desk-notice')).toBeVisible();
      await expectInWindow(page, page.locator('.desk-notice'), 'Zeile „ab der nächsten Runde“');
      await expectTypingFits(page, 'mit Hinweiszeile zum Umschalter', '.mission-top');

      // Esc mitten in der Runde: die Rückfrage schwebt im Fenster und schiebt weder Text noch Tastatur
      const boxes = () => Promise.all(['.mission-top', '.text', '.desk-keyboard .keyboard'].map((sel) => page.locator(sel).first().boundingBox()));
      const before = await boxes();
      await page.keyboard.press('Escape');
      const again = page.locator('.esc-again');
      await expect(again).toBeVisible();
      await expectInWindow(page, again, 'Esc-Rückfrage');
      expect(await boxes(), 'Esc-Rückfrage verschiebt nichts').toEqual(before);
      await page.keyboard.type('x'); // irgendeine Taste nimmt die Zeile weg
      await expect(again).toHaveCount(0);

      // Drehung: das Fenster wird hochkant und wieder quer; die Schreibmarke bleibt sichtbar
      if (size.width === 1024 && size.height === 560) {
        await page.setViewportSize({ width: 768, height: 950 });
        await expectTypingFits(page, 'nach der Drehung hochkant', '.mission-top');
        await page.setViewportSize({ width: size.width, height: size.height });
        await expectTypingFits(page, 'nach der Drehung zurück', '.mission-top');
      }
    } else {
      await expect(keyboard).toBeVisible();
    }
    await expectNoScroll(page, 'Übungsbildschirm', strict);
  });
}

// Chat mit Story-Objekten (ZEHN intern nach dem Finale, der ganze Verlauf): Der Text eines Objekts (Bennos Tagebuch, Seiten aus dem Lieferbuch,
// Fäden der Fallakte) bricht in der Karte um, die Karte liegt ganz in ihrer Blase, und der Verlauf rollt nicht waagerecht. Die Karte ist nicht breiter
// als sonst (340 px), außer eine Zeile braucht mehr. Der Verlauf hängt nur von der Breite des Fensters ab: eine Größe je Breite.
for (const size of [...TARGETS, ...PHONES].filter((s, i, all) => all.findIndex((t) => t.width === s.width) === i)) {
  test(`Layout ${size.name} ${size.width}×${size.height}: Chat mit Story-Objekten`, async ({ page }) => {
    allowLongTest();
    await page.setViewportSize({ width: size.width, height: size.height });
    await openBackup(page, 'nach-finale.json');
    await openInternalChat(page);
    const log = page.locator('.chat-log');
    await expect(page.locator('.chat-msg').first()).toBeVisible();
    // alles laden: „Frühere Nachrichten“, bis der Knopf verschwindet
    for (let i = 0; i < 30 && (await page.locator('.chat-earlier').count()); i++) await page.locator('.chat-earlier').click();
    await settle(page);
    const { overflow, spilled, stretched, objects } = await log.evaluate((el) => {
      const objects = [...el.querySelectorAll<HTMLElement>('.story-object')];
      const name = (o: HTMLElement) => (o.textContent ?? '').slice(0, 30);
      const spilled = objects.filter((o) => {
        const bubble = o.closest('.chat-bubble')!.getBoundingClientRect();
        const r = o.getBoundingClientRect();
        const wide = [...o.querySelectorAll<HTMLElement>('.so-lines p')].some((p) => p.scrollWidth > p.clientWidth + 1);
        return r.left < bubble.left - 1 || r.right > bubble.right + 1 || wide;
      });
      // breiter als 340 px nur, wenn die längste Zeile (rechter Rand ihres Textes plus Innenabstand der Karte) es braucht; bricht eine Zeile um,
      // füllt die Karte die Blase
      const stretched = objects.filter((o) => {
        const r = o.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(o).paddingRight) + parseFloat(getComputedStyle(o).borderRightWidth);
        const lines = [...o.querySelectorAll<HTMLElement>('.so-lines p')].map((p) => {
          const range = document.createRange();
          range.selectNodeContents(p);
          return [...range.getClientRects()];
        });
        if (lines.some((rects) => new Set(rects.map((line) => Math.round(line.top))).size > 1)) return false;
        return r.width > Math.max(340, ...lines.flat().map((line) => line.right - r.left + pad)) + 1;
      });
      return { overflow: el.scrollWidth - el.clientWidth, spilled: spilled.map(name), stretched: stretched.map(name), objects: objects.length };
    });
    expect(objects, 'Story-Objekte im Chat').toBeGreaterThan(20);
    expect(spilled, 'Objekt ragt aus Karte oder Blase').toEqual([]);
    expect(stretched, 'Karte breiter als nötig').toEqual([]);
    expect(overflow, 'Verlauf rollt waagerecht').toBeLessThanOrEqual(0);
  });
}

// Blindflug: ohne Bildschirmtastatur bleibt der Rest im Fenster
for (const size of [...TARGETS, ...PHONES]) {
  const strict = TARGETS.includes(size);
  test(`Layout ${size.name} ${size.width}×${size.height}: Übung im Blindflug`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await createProfile(page);
    await expect(page.locator('.dialog-box')).toBeVisible();
    await finishDialog(page);
    // im Hauptquartier einschalten, die Übung beginnt dann ohne Tastatur
    await page.getByRole('button', { name: 'Tastatur: an' }).click();
    await page.getByRole('button', { name: /Kalibrierung/ }).click();
    await finishDialog(page);
    await expect(page.locator('.text')).toBeVisible();
    await skipRound(page);
    await page.getByRole('button', { name: /Weiter/ }).click();
    await expect(page.locator('.text')).toBeVisible();
    await settle(page);
    await expect(page.locator('.desk-keyboard')).toHaveCount(0);
    if (strict) {
      await expectInWindow(page, page.locator('.mission-top'), 'Kopfzeile (Blindflug)');
      await expectInWindow(page, page.locator('.seal-bar'), 'Siegel-Leiste (Blindflug)');
      await expectInWindow(page, page.locator('.text'), 'Übungstext (Blindflug)');
    }
    await expectNoScroll(page, 'Übungsbildschirm (Blindflug)', strict);
  });
}

// Startseite im Verwaltungsmodus und offene Rückfrage (gesicherte Akte, damit es eine Akte zu verwalten gibt)
for (const size of [...TARGETS, ...PHONES]) {
  const strict = TARGETS.includes(size);
  test(`Layout ${size.name} ${size.width}×${size.height}: Agenten verwalten und Rückfrage`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openBackup(page, 'vor-schaltplan.json');
    await page.getByRole('button', { name: 'Profil wechseln' }).click();
    await page.getByRole('button', { name: 'Agenten verwalten' }).click();
    await expect(page.getByRole('button', { name: 'Fertig' })).toBeVisible();
    await expect(page.locator('.profile-card.managing')).toHaveCount(1);
    await expectNoScroll(page, 'Startseite im Verwaltungsmodus', false);
    await expectInWindow(page, page.locator('.profile-card.managing'), 'Karte im Verwaltungsmodus');
    await page.locator('.profile-card.managing').getByRole('button', { name: /^Löschen/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page.getByLabel(/Codenamen/)).toBeFocused();
    await expectNoScroll(page, 'Rückfrage', false);
    // das Fenster passt ohne Überlauf; die Knöpfe sind auf den Zielgrößen ganz zu sehen (auf dem Handy quer rollt der Grund hinter der Rückfrage)
    if (strict) {
      await expectInWindow(page, dialog, 'Rückfrage');
      await expectInWindow(page, page.getByRole('button', { name: 'Abbrechen' }), 'Abbrechen');
      await expectInWindow(page, page.getByRole('button', { name: 'Endgültig löschen' }), 'Endgültig löschen');
    }
    // Esc zählt erst nach der Sperrzeit von useKey: so lange erneut drücken, bis die Rückfrage zu ist
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0, { timeout: 500 });
    }).toPass();
  });
}

test('Große Fenster behalten die Werte des Monitors (1280×900, Grenze 1100×760)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await createProfile(page);
  await expect(page.locator('.dialog-box')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.vn')!).getPropertyValue('--px'))).toBe('5px');
  await finishDialog(page);
  await page.getByRole('button', { name: /Kalibrierung/ }).click();
  await finishDialog(page);
  const text = page.locator('.text');
  await expect(text).toBeVisible();
  expect(await text.evaluate((el) => getComputedStyle(el).fontSize)).toBe('30px');
  expect(await page.locator('.kb-key').first().evaluate((el) => getComputedStyle(el).height)).toBe('46px');
  // Grenze der Regeln für wenig Höhe und schmale Fenster: ab 760 px Höhe und 1100 px Breite wie am Monitor
  await page.setViewportSize({ width: 1100, height: 760 });
  expect(await text.evaluate((el) => getComputedStyle(el).fontSize)).toBe('30px');
  // hier reicht der Platz nicht für alles: Das Bild gibt nach; Bild zwischen Mindest- und Höchstgröße (gemessen 40 px), mindestens zwei Zeilen Text (Schrift 30 px)
  const keyHeight = await page.locator('.kb-key').first().evaluate((el) => parseFloat(getComputedStyle(el).height));
  expect(keyHeight, 'Tastenhöhe bei 1100×760').toBeGreaterThanOrEqual(26);
  expect(keyHeight, 'Tastenhöhe bei 1100×760').toBeLessThan(46);
  expect(await visibleLines(page), 'sichtbare Zeilen bei 1100×760').toBeGreaterThanOrEqual(2);
  expect(await page.locator('.mission-screen').evaluate((el) => getComputedStyle(el).paddingBottom)).toBe('48px');
});

// ---- Gesicherte Akten (e2e/fixtures): Akt 4 bis 7, lange Texte in Tippstunde und Einsatz, vier Siegel, schmale Fenster ----

/** Runden eines Auftrags tippen (F9), bis die Nachbesprechung steht */
async function playToDebrief(page: Page) {
  const debrief = page.locator('.debrief');
  for (let i = 0; i < 6 && !(await debrief.isVisible()); i++) {
    await expect(page.locator('.text')).toBeVisible();
    await skipRound(page);
    await expect(debrief.or(page.getByRole('button', { name: /Weiter/ }))).toBeVisible();
    if (!(await debrief.isVisible())) await page.getByRole('button', { name: /Weiter/ }).click();
  }
  await expect(debrief).toBeVisible();
}

for (const size of TARGETS.filter((size) => isSideLayout(size))) {
  test(`Layout ${size.name} ${size.width}×${size.height}: lange Texte in Tippstunde und Einsatz (Akt 7), vier Siegel`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });

    // Auftrag mit vier Siegeln („Der Schaltplan“): die Seitenleiste passt ohne inneres Scrollen
    await openBackup(page, 'vor-schaltplan.json');
    await page.getByRole('button', { name: /Der Schaltplan/ }).click();
    await expect(page.locator('.seal-bar .seal')).toHaveCount(4);
    await expectTypingFits(page, 'vier Siegel (Aufwärmen)', '.mission-top');
    await startLongRound(page);
    await expect(page.locator('.seal-bar .seal')).toHaveCount(4);
    await expectTypingFits(page, 'vier Siegel, langer Text', '.mission-top');

    // nach dem Finale: Bennos Tippstunde (keine Siegel-Leiste, keine Seitenleiste) mit 400 Zeichen
    await openBackup(page, 'nach-finale.json');
    await page.getByRole('button', { name: /Bennos Tippstunde/ }).click();
    await expectLongText(page, 'Text der Tippstunde');
    await expect(page.locator('.with-side')).toHaveCount(0);
    await expectTypingFits(page, 'Tippstunde', '.mission-top');
    await backToHq(page);

    // Einsatz von Akt 7: bereit, Countdown und Tippen stehen in derselben Anordnung (nichts springt)
    await startLastExam(page);
    await expectInWindow(page, page.locator('.exam-top'), 'Einsatz bereit: Kopf');
    await expect(page.locator('.with-side')).toHaveCount(1);
    await page.getByRole('button', { name: /Einsatz starten/ }).click();
    await expect(page.locator('.text')).toBeVisible({ timeout: 10_000 });
    await expectTypingFits(page, 'Einsatz', '.exam-top');
    await expectInWindow(page, page.locator('.firewall'), 'Einsatz: Firewall');
  });
}

test('Schmale Fenster (390×750), Akt 7: HQ, Agentenakte, Auftrag mit Nachbesprechung, Einsatz und Tippstunde ohne Überbreite', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  await loadBackup(page, 'nach-finale.json');
  await expectNoScroll(page, 'HQ mit Willkommensgruß', false);
  await closeWelcome(page);
  await expectNoScroll(page, 'HQ', false);

  await page.getByRole('button', { name: 'Agentenakte' }).click();
  await expect(page.locator('.screen.akte')).toBeVisible();
  await expectNoScroll(page, 'Agentenakte', false);
  await page.locator('.back-btn').click();
  await expect(page.locator('.screen.hq')).toBeVisible();

  // Auftrag aus Akt 7: Übungsrunde mit Siegel-Leiste und Krümels Hinweis, dann die Nachbesprechung mit den Siegelkarten
  await page.getByRole('button', { name: /Der Schaltplan/ }).click();
  await expect(page.locator('.seal-bar')).toBeVisible();
  await expectNoScroll(page, 'Übungsrunde', false);
  const hint = await page.locator('.kruemel-hint p').boundingBox();
  expect(hint!.width, 'Krümels Hinweis').toBeGreaterThanOrEqual(160);
  await playToDebrief(page);
  await expectNoScroll(page, 'Nachbesprechung', false);
  await openBackup(page, 'nach-finale.json');

  // Einsatz von Akt 7: Kopf mit Baron, Titel, Ziel und Zeitbalken
  await startLastExam(page);
  await expectNoScroll(page, 'Einsatz bereit', false);
  await page.getByRole('button', { name: /Einsatz starten/ }).click();
  await expect(page.locator('.text')).toBeVisible({ timeout: 10_000 });
  await expectNoScroll(page, 'Einsatz', false);
  for (const sel of ['.exam-top', '.firewall']) {
    const box = (await page.locator(sel).boundingBox())!;
    expect(box.x + box.width, `Einsatz ${sel}: rechts hinaus`).toBeLessThanOrEqual(390 + TOL);
  }
  // nach dem Einsatz geht es nur über das HQ weiter; ein Neuladen bringt die Sicherung zurück
  await openBackup(page, 'nach-finale.json');
  await page.getByRole('button', { name: /Bennos Tippstunde/ }).click();
  await expect(page.locator('.text')).toBeVisible();
  await expectNoScroll(page, 'Tippstunde', false);
});
