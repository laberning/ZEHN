// Browser-Tests (Tastaturbild): Bilderbuch, Übung, Chat und Spielhalle mit dem Bild der Tastatur, normal und mit der Corne, auf den Zielgrößen und am Handy.
// Das Bild ist ganz und lesbar zu sehen und verdeckt nichts; die Corne hat mehr und schief stehende Tasten mit Namen. Das übrige Layout prüft layout.spec.ts.

import { expect, test, type Page } from '@playwright/test';
import { PHONES, TARGETS, TOL, allowLongTest, backToHq, createProfile, cssPx, expectCursorVisible, expectInWindow, expectLinkInCorner, expectKeysShown, expectNoScroll, expectTypingFits, fakeHid, finishDialog, isSideLayout, measureStory, openBackup, openInternalChat, settle, startLastExam, startLongRound, visibleLines } from './helpers.ts';

/**
 * Sehr niedrige Fenster (Handy quer, auch geteiltes Fenster oder Tablet mit Bildschirmtastatur): Das Bilderbuch passt ins Fenster. An jedem
 * Schritt des Prologs (kurzer und langer Text, mit und ohne kleines Tastaturbild, zwei und drei Antworten) liegen Box und „Weiter“ ganz im Fenster,
 * die Antworten liegen im Fenster oder sind durch Rollen in der Box erreichbar, und die gewählte Antwort rollt ins Sichtfeld der Box (mit der Maus
 * und mit den Pfeiltasten), ohne dass Seite oder Fenster rollen. Das Tastaturbild liegt ganz im Fenster, mit Tasten ab `KEYS_MIN_UNIT` (18 px);
 * wären sie kleiner (667×320), bleibt es unsichtbar.
 */
const LOW = [
  { width: 844, height: 350, keys: true },
  { width: 667, height: 320, keys: false },
];
for (const low of LOW) {
  for (const corne of [false, true]) {
    test(`Layout niedrig ${low.width}×${low.height}: Bilderbuch passt ins Fenster (${corne ? 'Corne' : 'normale Tastatur'})`, async ({ page }) => {
      await page.setViewportSize({ width: low.width, height: low.height });
      await createProfile(page, { corne });
      await expect(page.locator('.dialog-box')).toBeVisible();
      let keysSeen = 0;
      let choicesSeen = 0;
      const inView = (i: number) =>
        page.evaluate((i) => {
          const box = document.querySelector('.dialog-box')!.getBoundingClientRect();
          const c = document.querySelectorAll('.choice')[i]!.getBoundingClientRect();
          return c.top >= box.top - 1 && c.bottom <= box.bottom + 1 && c.bottom <= window.innerHeight + 1 && window.scrollY === 0;
        }, i);
      await finishDialog(page, async () => {
        // Warten, bis der Text ganz geschrieben ist (Schreibmaschine): erst dann erscheinen Antworten und Tastaturbild
        let length = -1;
        await expect
          .poll(async () => {
            const now = (await page.locator('.dialog-box p').first().textContent())?.length ?? 0;
            const same = now === length;
            length = now;
            return same;
          }, { intervals: [80] })
          .toBe(true);
        await settle(page);
        await expectInWindow(page, page.locator('.dialog-box'), 'Gesprächsbox');
        const foot = page.locator('.dialog-foot button');
        if (await foot.isVisible()) await expectInWindow(page, foot, '„Weiter“');
        if (await page.locator('.dialog-keys .keyboard').count()) {
          keysSeen++;
          const unit = await page.locator('.dialog-keys .kb-key').first().evaluate((k) => k.getBoundingClientRect().height);
          if (low.keys) {
            expect(unit, 'Taste der Mini-Tastatur').toBeGreaterThanOrEqual(18);
            await expect(page.locator('.dialog-keys .keyboard')).toBeVisible();
            await expectKeysShown(page);
          } else {
            expect(unit, 'Taste der Mini-Tastatur').toBeLessThan(18);
            await expect(page.locator('.dialog-keys .keyboard'), 'Mini-Tastatur mit zu kleinen Tasten').toBeHidden();
          }
        }
        const choices = page.locator('.choice');
        const n = await choices.count();
        if (n) {
          choicesSeen++;
          // jede Antwort wählen (Maus über der Antwort): sie liegt danach im sichtbaren Teil der Box
          for (let i = 0; i < n; i++) {
            await choices.nth(i).dispatchEvent('mouseover');
            await expect.poll(() => inView(i), { message: `Antwort ${i + 1} von ${n} (Maus): liegt im Sichtfeld der Box`, timeout: 3000 }).toBe(true);
          }
          // mit den Pfeiltasten zurück nach oben
          for (let i = n - 2; i >= 0; i--) {
            await page.keyboard.press('ArrowUp');
            await expect.poll(() => inView(i), { message: `Antwort ${i + 1} von ${n} (Pfeiltaste): liegt im Sichtfeld der Box`, timeout: 3000 }).toBe(true);
          }
        }
        await expectNoScroll(page, 'Bilderbuch');
      });
      expect(choicesSeen, 'Schritte mit Antworten').toBeGreaterThan(0);
      if (corne) expect(keysSeen, 'Schritte mit Tastaturbild').toBeGreaterThan(0);
    });
  }
}

// Agent mit der Corne: das breitere Tastaturbild mit den Daumentasten passt mit dem langen Text ins Fenster
for (const size of TARGETS) {
  test(`Layout ${size.name} ${size.width}×${size.height}: Übung mit der Corne`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    allowLongTest();
    await fakeHid(page);
    await createProfile(page, { corne: true });
    await expect(page.locator('.dialog-box')).toBeVisible();
    // Prolog und Übergabe, dann das Briefing (Leertaste und Enter auf den Daumentasten): Box, Figuren, Antworten und Mini-Tastatur im Fenster
    const measure = async () => {
      await settle(page);
      await measureStory(page, true);
    };
    await finishDialog(page, measure);
    await page.getByRole('button', { name: /Kalibrierung/ }).click();
    await finishDialog(page, measure);
    await expect(page.locator('.text')).toBeVisible();
    const text = await startLongRound(page);
    await settle(page);
    await expect(page.locator('.desk-keyboard .keyboard.free .kb-key')).toHaveCount(46);
    await expect(page.getByRole('button', { name: 'Tastatur verbinden' })).toBeVisible();
    await expectTypingFits(page, 'Übungsbildschirm mit der Corne', '.mission-top');
    await expectNamesFitSmall(page, 'Übungsbildschirm mit der Corne');
    // die Schrift einer Taste mit Zeichen (die erste Taste der Daten ist Tab, eine Taste mit Namen in kleinerer Schrift)
    const fontPx = await page.locator('.kb-key:not(.deco):not(.kb-name)').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontPx).toBeGreaterThanOrEqual(11);
    await page.keyboard.type(text.slice(0, 20));
    await expectTypingFits(page, 'Übungsbildschirm mit der Corne, mitten im Text', '.mission-top');
    // Mit dem Hinweis auf eingerastete Zahlen (zweizeilig auf schmalen Fenstern): j schreibt dann 4
    const cursor = page.locator('.ch.cursor');
    for (let i = 0; i < 40 && (await cursor.textContent()) !== 'j'; i++) await page.keyboard.type(((await cursor.textContent()) ?? '').replace('\u00a0', ' '));
    await page.keyboard.type('444');
    await expect(page.getByRole('alert')).toContainText('Sind die Zahlen eingerastet?');
    await expectTypingFits(page, 'Übungsbildschirm mit der Corne, Hinweis auf eingerastete Zahlen', '.mission-top');
  });

  // Der längste Hinweis: Zahlen und Symbole schreiben auf z, p, ü, ö und ä dasselbe, er nennt beide. Der Text der Kalibrierung hat keine dieser
  // Tasten, darum eine spätere Übung (vier Siegel und Krümels Tipp über dem Text)
  test(`Layout ${size.name} ${size.width}×${size.height}: Übung mit der Corne, Hinweis bei Zahlen oder Symbolen`, async ({ page }) => {
    allowLongTest();
    await page.setViewportSize({ width: size.width, height: size.height });
    await fakeHid(page);
    await openBackup(page, 'vor-schaltplan.json', { corne: true });
    await page.getByRole('button', { name: /Der Schaltplan/ }).click();
    await expect(page.locator('.text')).toBeVisible();
    const cursor = page.locator('.ch.cursor');
    const locked: Record<string, string> = { z: '*', p: '%', ü: '€', ö: '+', ä: '=' };
    // als keydown geschickt: Für Umlaute und € kennt Playwright keine Taste und fügte nur Text ein, den die Übung nicht hört
    const key = (ch: string) => page.evaluate((k) => void window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), ch);
    let expected = (await cursor.textContent()) ?? '';
    // bis zur ersten dieser Tasten; der Text ist gemischt, sie kann weit hinten stehen
    const length = ((await page.locator('.text').getAttribute('data-text')) ?? '').length;
    for (let i = 0; i < length && !locked[expected]; i++) {
      await key(expected.replace('\u00a0', ' '));
      expected = (await cursor.textContent()) ?? '';
    }
    for (let i = 0; i < 3; i++) await key(locked[expected] ?? '');
    await expect(page.getByRole('alert')).toContainText('Sind die Zahlen oder die Symbole eingerastet?');
    const what = 'Übungsbildschirm mit der Corne, Hinweis bei Zahlen oder Symbolen';
    // der Hinweis ganz im Fenster, Text und Tastaturbild darunter frei (die Seitenleiste mit vier Siegeln prüft dieser Test nicht)
    await expectKeyboardClear(page, what);
    await expectInWindow(page, page.getByRole('alert'), `${what}: Hinweis`);
  });
}

/**
 * Die Namen der Corne an kleinen Bildern: Das Bild wird auf eine Größe gezwungen (Breite des Platzhalters = Größe mal Breite des Bildes in Einheiten);
 * ein Name so lang wie das längste Wort der Daten (`--kb-names` Zeichen, eine Taste dafür umgeschrieben, wie mit Zustand der Tastatur) und die ohnehin
 * vorhandenen Namen („Symbole“, „halten“, „Esc“) bleiben in ihrer Taste. Bei `--kb-name-unit` (aus dem längsten Namen) sind sie mindestens 7 px groß, das längste Wort in einer Zeile;
 * darunter werden sie mit dem Bild kleiner, bis zu seiner Mindestgröße `--kb-min`, bevor die Seite rollt.
 */
async function expectNamesFitSmall(page: Page, what: string) {
  const slot = page.locator('.desk-keyboard .kb-slot');
  const at = async (size: '--kb-name-unit' | '--kb-min') => {
    const unit = await cssPx(slot, `var(${size})`);
    const width = unit * (await cssPx(slot, 'calc(var(--kb-w) * 1px)'));
    const height = unit * (await cssPx(slot, 'calc(var(--kb-h) * 1px)'));
    return slot.evaluate((slot, { unit, width, height }) => {
      const old = (slot as HTMLElement).style.cssText;
      (slot as HTMLElement).style.maxWidth = `${width}px`;
      (slot as HTMLElement).style.height = `${height}px`; // Größen-Container: ohne Höhe wäre er 0 hoch
      const keys = [...slot.querySelectorAll<HTMLElement>('.kb-key.deco')];
      const outside = (k: HTMLElement) => {
        const b = k.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(k);
        return [...range.getClientRects()].some((t) => t.width > 0 && (t.left < b.left - 0.5 || t.right > b.right + 0.5 || t.top < b.top - 0.5 || t.bottom > b.bottom + 0.5));
      };
      const key = slot.querySelector<HTMLElement>('.kb-key')!;
      const actual = parseFloat(getComputedStyle(key).height);
      const chars = Number(getComputedStyle(slot).getPropertyValue('--kb-names'));
      const found: string[] = [];
      const fonts: number[] = [];
      for (const k of keys) {
        if (outside(k)) found.push(`„${k.textContent}“`);
        fonts.push(parseFloat(getComputedStyle(k).fontSize));
      }
      // mit Zustand: ein Name von der Länge des längsten Wortes steht in der Namensschrift (`kb-name`)
      const probe = keys[0]!;
      const before = { html: probe.innerHTML, cls: probe.className };
      probe.textContent = 'x'.repeat(chars);
      probe.classList.add('kb-name');
      if (outside(probe)) found.push(`Name mit ${chars} Zeichen`);
      // das längste Wort hat keine Trennstelle: Es steht in einer Zeile, statt mitten im Wort umzubrechen („Program|m“). An der Mindestgröße darf es
      // umbrechen: Unter etwa 5,5 px setzt der Browser die Zeichen breiter, als die Schriftgröße sagt; dort bleibt es nur in der Taste.
      const word = document.createRange();
      word.selectNodeContents(probe);
      const broken = new Set([...word.getClientRects()].filter((t) => t.width > 0).map((t) => Math.round(t.top))).size > 1;
      fonts.push(parseFloat(getComputedStyle(probe).fontSize));
      probe.innerHTML = before.html;
      probe.className = before.cls;
      (slot as HTMLElement).style.cssText = old;
      return { unit, actual, chars, found, broken, min: Math.min(...fonts) };
    }, { unit, width, height });
  };
  const named = await at('--kb-name-unit');
  expect(named.chars, `${what}: Zeichen des längsten Namens aus den Daten`).toBeGreaterThanOrEqual(6);
  expect(named.unit, `${what}: Größe für Namen mit 7 px (aus dem längsten Namen)`).toBeCloseTo(named.chars * 0.56 * 7 + 5, 1);
  expect(named.actual, `${what}: das Bild hat die Größe für Namen mit 7 px`).toBeLessThanOrEqual(named.unit + 0.5);
  expect(named.min, `${what}: Namen bei ${named.unit.toFixed(1)} px je Taste`).toBeGreaterThanOrEqual(6.95); // 7 px; Rundung der Einheit
  expect(named.found, `${what}: Namen ragen bei ${named.unit.toFixed(1)} px je Taste aus der Taste`).toEqual([]);
  expect(named.broken, `${what}: das längste Wort bricht bei ${named.unit.toFixed(1)} px je Taste um`).toBe(false);
  const smallest = await at('--kb-min');
  expect(smallest.actual, `${what}: das Bild ist an der Mindestgröße`).toBeLessThanOrEqual(smallest.unit + 0.5);
  expect(smallest.min, `${what}: Namen an der Mindestgröße kleiner, aber da`).toBeGreaterThanOrEqual(4.5);
  expect(smallest.found, `${what}: Namen ragen an der Mindestgröße aus der Taste`).toEqual([]);
}

/**
 * Das Tastaturbild verdeckt nichts: Es liegt unter dem Monitor (Text und Hinweiszeile), nicht darüber; die Zeile mit der Schreibmarke und die
 * nächste sind ganz zu sehen und liegen im Fenster; mindestens zwei Zeilen Text bleiben; die Zeichen auf den Tasten sind mindestens 11 px groß. Rollt
 * die Seite, hat das Bild seine Mindestgröße (der Text behält seine Zeilen, das Bild gibt nach, dann rollt die Seite); waagerecht rollt nie etwas.
 */
async function expectKeyboardClear(page: Page, what: string) {
  await settle(page);
  const win = page.viewportSize()!;
  const monitor = (await page.locator('.monitor').boundingBox())!;
  const text = (await page.locator('.text').boundingBox())!;
  const keyboard = (await page.locator('.desk-keyboard .keyboard').boundingBox())!;
  expect(keyboard.y, `${what}: Tastaturbild liegt über dem Monitor`).toBeGreaterThanOrEqual(monitor.y + monitor.height - TOL);
  expect(keyboard.y, `${what}: Tastaturbild liegt über dem Text`).toBeGreaterThanOrEqual(text.y + text.height - TOL);
  await expectCursorVisible(page, what);
  const cursor = (await page.locator('.cursor').boundingBox())!;
  expect(cursor.y + cursor.height, `${what}: Zeile mit der Schreibmarke unten aus dem Fenster`).toBeLessThanOrEqual(win.height + TOL);
  expect(await visibleLines(page), `${what}: sichtbare Zeilen`).toBeGreaterThanOrEqual(2);
  // eine Taste mit Zeichen: Namen (Tab, Strg …) stehen kleiner; auf der Corne ist die erste Taste der Daten Tab
  const key = await page.locator('.desk-keyboard .kb-key:not(.deco):not(.kb-name)').first().evaluate((el) => ({ unit: parseFloat(getComputedStyle(el).height), font: parseFloat(getComputedStyle(el).fontSize) }));
  expect(key.font, `${what}: Schrift auf den Tasten`).toBeGreaterThanOrEqual(11);
  // die kleinen Zeichen (Umschalt- und Alt-Gr-Ebene, Tab, Strg …) bleiben lesbar
  const small = await page.locator('.desk-keyboard').evaluate((el) => Math.min(...[...el.querySelectorAll('.kb-shift, .kb-altgr, .keyboard:not(.free) .kb-key.deco')].map((e) => parseFloat(getComputedStyle(e).fontSize))));
  expect(small, `${what}: kleine Zeichen auf den Tasten`).toBeGreaterThanOrEqual(8);
  // die Namen auf den Tasten der Corne („Symbole“, „halten“, „Esc“) sind mindestens 7 px groß
  const names = await page.locator('.desk-keyboard').evaluate((el) => [...el.querySelectorAll('.keyboard.free .kb-key.deco, .keyboard.free .kb-hold, .keyboard.free .kb-name')].map((e) => parseFloat(getComputedStyle(e).fontSize)));
  if (names.length) expect(Math.min(...names), `${what}: Namen auf den Tasten der Corne`).toBeGreaterThanOrEqual(7);
  // alle Beschriftungen bleiben in ihrer Taste (auf der Corne auch „Symbole halten“ und die anderen Namen)
  const outside = await page.locator('.desk-keyboard').evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('.kb-key')].filter((k) => {
      const box = k.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(k);
      return [...range.getClientRects()].some((t) => t.width > 0 && (t.left < box.left - 1 || t.right > box.right + 1 || t.top < box.top - 1 || t.bottom > box.bottom + 1));
    }).map((k) => k.textContent),
  );
  expect(outside, `${what}: Beschriftungen ragen aus der Taste`).toEqual([]);
  await expectNoScroll(page, what, false);
  const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
  if (scrolls) {
    const min = await cssPx(page.locator('.kb-slot'), 'var(--kb-min)'); // die Mindestgröße in px
    expect(key.unit, `${what}: die Seite rollt, das Bild ist aber nicht an der Mindestgröße`).toBeLessThanOrEqual(min + 0.5);
  }
  return { unit: key.unit, lines: await visibleLines(page) };
}

/**
 * Ein einzeiliger Hinweis, der beim Tippen kommt und geht, nimmt sich den Platz, den der Monitor für ihn frei hält (die dritte Zeile Text oder
 * so viel, wie ein einzeiliger Hinweis braucht): Das Tastaturbild behält seine Größe. Erst ein Hinweis über zwei Zeilen (schmale Fenster) darf es kleiner machen.
 */
function expectSteadyKeyboard(before: { unit: number }, after: { unit: number }, oneLine: boolean, what: string) {
  if (oneLine) expect(Math.abs(after.unit - before.unit), `${what}: das Tastaturbild springt beim Hinweis`).toBeLessThanOrEqual(0.1);
}

/** Ein Hinweis unter dem Text (Ziffer vom Ziffernblock: auf der Corne der Hinweis zur Ebene, sonst der zum Ziffernblock); `true`, wenn er einzeilig ist */
async function showNumpadHint(page: Page) {
  await page.keyboard.press('Shift+Numpad1');
  await expect(page.getByRole('alert').first()).toBeVisible();
  // einzeilig: so hoch wie das unsichtbare Maß eines einzeiligen Hinweises im Monitor
  return page.locator('.monitor').evaluate((mon) => {
    const alert = mon.querySelector('[role=alert]')!.getBoundingClientRect().height;
    return alert <= mon.querySelector('.warn-probe')!.getBoundingClientRect().height + 0.5;
  });
}

// Das Tastaturbild verdeckt in der Tippphase nichts: Übung („Der Schaltplan“ mit vier Siegeln und Krümel-Tipp, lang und kurz, mit und ohne Hinweis),
// Tippstunde und Einsatz, auf allen Zielgrößen, mit normaler Tastatur und mit der Corne
for (const corne of [false, true]) {
  for (const size of TARGETS) {
    test(`Layout ${size.name} ${size.width}×${size.height}: Tastaturbild verdeckt nichts (${corne ? 'Corne' : 'normale Tastatur'})`, async ({ page }) => {
      allowLongTest();
      await page.setViewportSize({ width: size.width, height: size.height });
      await fakeHid(page);
      await openBackup(page, 'vor-schaltplan.json', { corne });
      await page.getByRole('button', { name: /Der Schaltplan/ }).click();
      await expect(page.locator('.seal-bar .seal')).toHaveCount(4);
      await expect(page.locator('.seal-bar .kruemel-hint')).toBeVisible();
      const side = isSideLayout(size, 4);
      await expect(page.locator('.with-side'), 'Seitenleiste: quer und niedrig, oder ab 1100 px Breite mit vier Siegeln').toHaveCount(side ? 1 : 0);
      // die Werte der Siegel („misst noch …“, später „96 % · noch 3 Treffer“) sind ganz zu lesen: nichts abgeschnitten, alles im Siegel
      const cut = await page.locator('.seal-bar .seal').evaluateAll((seals) =>
        seals.flatMap((seal) => {
          const box = seal.getBoundingClientRect();
          return [...seal.querySelectorAll<HTMLElement>('.latch-text, .latch-label, .seal-key b')].flatMap((el) => {
            const r = el.getBoundingClientRect();
            return el.scrollWidth > el.clientWidth + 1 || r.left < box.left - 1 || r.right > box.right + 1 ? [`„${el.textContent}“`] : [];
          });
        }),
      );
      expect(cut, 'abgeschnittene Werte der Siegel').toEqual([]);
      // Krümels Tipp ganz (nichts abgeschnitten, nichts über den Rand der Leiste), das Fundstück zu sehen
      const tipCut = await page.locator('.seal-bar .kruemel-hint').evaluate((el) => {
        const b = el.getBoundingClientRect();
        return [...el.children].filter((c) => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > b.right + 1 || c.getBoundingClientRect().bottom > b.bottom + 1).length;
      });
      expect(tipCut, 'Krümels Tipp abgeschnitten').toBe(0);
      await expectInWindow(page, page.locator('.seal-bar .story-object, .seal-bar .case-gadget').first(), 'Fundstück');
      if (side) {
        // Seitenleiste: die Siegel stehen untereinander links, Text und Bild rechts; die Leiste rollt nicht innen
        const bar = (await page.locator('.seal-bar').boundingBox())!;
        const text = (await page.locator('.text').boundingBox())!;
        expect(bar.x + bar.width, 'Siegel-Leiste links vom Text').toBeLessThanOrEqual(text.x + TOL);
        const tops = await page.locator('.seal-bar .seal').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
        expect(new Set(tops).size, 'vier Siegel untereinander').toBe(4);
        if (size.height >= 640) await expect(page.locator('.seal-bar .kruemel-hint > :is(canvas, svg)').first(), 'Krümel im Tipp').toBeVisible(); // darunter blendet `seals.css` ihn aus
      } else if (size.height >= 760) {
        // hochkant ab 760 px Höhe: Story-Objekt und Krümels Tipp (mit Krümel) in einer Zeile, die vier Siegel darunter in einer Zeile, mit Erklärzeile
        const tops = await page.locator('.seal-bar .seal').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
        expect(new Set(tops).size, 'vier Siegel in einer Zeile').toBe(1);
        const object = (await page.locator('.seal-bar .story-object').boundingBox())!;
        const tip = (await page.locator('.seal-bar .kruemel-hint').boundingBox())!;
        expect(tip.y, 'Krümels Tipp neben dem Story-Objekt').toBeLessThan(object.y + object.height);
        expect(tip.y + tip.height, 'Krümels Tipp über den Siegeln').toBeLessThanOrEqual(Math.min(...tops) + TOL);
        await expect(page.locator('.seal-bar .kruemel-hint > :is(canvas, svg)').first(), 'Krümel im Tipp').toBeVisible();
        await expect(page.locator('.seal-bar .seals-legend'), 'Erklärzeile der Siegel').toBeVisible();
      }
      const short = await expectKeyboardClear(page, 'Schaltplan, Aufwärmen');
      const shortOneLine = await showNumpadHint(page);
      const shortHint = await expectKeyboardClear(page, 'Schaltplan, Aufwärmen mit Hinweis');
      expectSteadyKeyboard(short, shortHint, shortOneLine, 'Schaltplan, Aufwärmen');
      // Monitor: Auch mit vier Siegeln und Krümels Tipp hat das Bild seine volle Größe (Seitenleiste) und der Text drei Zeilen
      if (size.width >= 1280 && size.height >= 900) {
        for (const [what, m] of [['kurz', short], ['kurz mit Hinweis', shortHint]] as const) {
          expect(m.unit, `Schaltplan ${what}: Tastenhöhe`).toBeCloseTo(46, 0);
          expect(m.lines, `Schaltplan ${what}: sichtbare Zeilen`).toBeGreaterThanOrEqual(3);
        }
      }
      await startLongRound(page);
      const long = await expectKeyboardClear(page, 'Schaltplan, langer Text');
      const longOneLine = await showNumpadHint(page);
      const longHint = await expectKeyboardClear(page, 'Schaltplan, langer Text mit Hinweis');
      expectSteadyKeyboard(long, longHint, longOneLine, 'Schaltplan, langer Text');
      if (size.width >= 1280 && size.height >= 900) {
        for (const [what, m] of [['lang', long], ['lang mit Hinweis', longHint]] as const) {
          expect(m.unit, `Schaltplan ${what}: Tastenhöhe`).toBeCloseTo(46, 0);
          expect(m.lines, `Schaltplan ${what}: sichtbare Zeilen`).toBeGreaterThanOrEqual(3);
        }
      }

      await openBackup(page, 'nach-finale.json', { corne });
      await page.getByRole('button', { name: /Bennos Tippstunde/ }).click();
      await expect(page.locator('.text')).toBeVisible();
      const lesson = await expectKeyboardClear(page, 'Tippstunde');
      if (size.width === 1024 && size.height === 560) {
        // kleiner Laptop: Der Text behält seine drei Zeilen, das Bild füllt den Rest. Die normale Tastatur passt dort ganz (46 px, gemessen 3 Zeilen),
        // die höhere Corne wird kleiner (gemessen 42,2 px); ist das Bild kleiner als am Monitor, steht der Text genau an seinen drei Zeilen
        expect(lesson.lines, 'Tippstunde 1024×560: sichtbare Zeilen').toBeGreaterThanOrEqual(3);
        if (corne) expect(lesson.unit, 'Tippstunde 1024×560 mit der Corne: Tastenhöhe').toBeLessThan(46);
        if (lesson.unit < 45.9) expect(lesson.lines, 'Tippstunde 1024×560: das Bild ist kleiner, der Text hat mehr als drei Zeilen').toBe(3);
      }
      const lessonOneLine = await showNumpadHint(page);
      if (size.width === 1024 && size.height === 560) expect(lessonOneLine, 'Tippstunde 1024×560: der Hinweis ist einzeilig').toBe(true);
      expectSteadyKeyboard(lesson, await expectKeyboardClear(page, 'Tippstunde mit Hinweis'), lessonOneLine, 'Tippstunde');
      await backToHq(page);

      await startLastExam(page);
      await page.getByRole('button', { name: /Einsatz starten/ }).click();
      await expect(page.locator('.text')).toBeVisible({ timeout: 10_000 });
      const exam = await expectKeyboardClear(page, 'Einsatz');
      const examOneLine = await showNumpadHint(page);
      expectSteadyKeyboard(exam, await expectKeyboardClear(page, 'Einsatz mit Hinweis'), examOneLine, 'Einsatz');
    });
  }
}

/** Spielhalle mit der Corne: Kopf, Spielfeld, Bild samt „Tastatur verbinden“ im Fenster, nichts liegt über dem Bild */
async function expectArcadeFits(page: Page, what: string, link: boolean, overlay: boolean) {
  await settle(page);
  const win = page.viewportSize()!;
  await expectInWindow(page, page.locator('.arcade-top'), `${what}: Kopf`);
  await expectInWindow(page, page.locator('.arcade-keys .keyboard'), `${what}: Tastaturbild`);
  const keys = (await page.locator('.arcade-keys').boundingBox())!;
  expect(keys.y + keys.height, `${what}: Bild`).toBeLessThanOrEqual(win.height + TOL);
  if (link) {
    await expectLinkInCorner(page, what);
  } else {
    await expect(page.locator('.keyboard-link'), `${what}: ohne WebHID kein Knopf`).toHaveCount(0);
  }
  // das Bild steht in der Mitte
  const image = (await page.locator('.arcade-keys .keyboard').boundingBox())!;
  expect(Math.abs(image.x + image.width / 2 - (keys.x + keys.width / 2)), `${what}: Bild nicht in der Mitte`).toBeLessThanOrEqual(TOL);
  if (overlay) {
    await expectInWindow(page, page.locator('.arcade-overlay'), `${what}: Karte`);
    const card = (await page.locator('.arcade-overlay').boundingBox())!;
    expect(card.y + card.height, `${what}: Karte über dem Bild`).toBeLessThanOrEqual(keys.y + TOL);
  }
  await expectNoScroll(page, what);
  // Spielfeld und Tastaturbild teilen sich die Höhe: Unter 760 px Fensterhöhe behält das Spielfeld mindestens 260 px, das Bild die Mindestgröße
  // (die Taste ist `--kb-min` hoch, wenn das Bild nachgeben musste; sonst höchstens so hoch wie die Höchstgröße der kleinen Tastatur)
  const stage = (await page.locator('.arcade-stage').boundingBox())!;
  if (win.height < 760) expect(stage.height, `${what}: Spielfeld`).toBeGreaterThanOrEqual(260 - TOL);
  const unit = await page.locator('.arcade-keys .kb-key').first().evaluate((el) => parseFloat(getComputedStyle(el).height));
  expect(unit, `${what}: Tastenhöhe`).toBeGreaterThanOrEqual(26 - 0.5);
  expect(unit, `${what}: Tastenhöhe`).toBeLessThanOrEqual(36 + 0.5);
}

// Spielhalle mit der Corne und mit der normalen Tastatur: beide Spiele, Startbild und laufendes Spiel, mit und ohne WebHID; mit WebHID auch die Ergebniskarte
for (const corne of [true, false])
for (const size of TARGETS) {
  test(`Layout ${size.name} ${size.width}×${size.height}: Spielhalle (${corne ? 'Corne' : 'normale Tastatur'})`, async ({ page }) => {
    allowLongTest();
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.clock.install(); // läuft wie die echte Uhr; fürs laufende Spiel und fürs Ergebnis wird vorgespult
    await fakeHid(page);
    await openBackup(page, 'nach-finale.json', { corne });
    for (const noHid of corne ? [false, true] : [false]) {
      if (noHid) {
        await page.evaluate(() => sessionStorage.setItem('noHid', '1'));
        await page.reload();
        await page.getByRole('button', { name: /Lena/ }).click();
        await expect(page.locator('.screen.hq')).toBeVisible();
      }
      for (const game of [/Buchstabenregen/, /Tresorknacker/]) {
        await page.getByRole('button', { name: game }).click();
        await expect(page.locator(corne ? '.arcade-keys .keyboard.free .kb-key' : '.arcade-keys .keyboard:not(.free) .kb-key')).toHaveCount(corne ? 46 : 62);
        const what = `${game.source} ${noHid ? 'ohne' : 'mit'} WebHID`;
        await expectArcadeFits(page, `${what}, Startbild`, corne && !noHid, true);
        await page.getByRole('button', { name: /Los geht's/ }).click();
        await expect(page.locator('.arcade-overlay')).toHaveCount(0);
        await page.clock.runFor(1200); // die ersten Tropfen sind gefallen, der Code steht
        await expectArcadeFits(page, `${what}, laufend`, corne && !noHid, false);
        if (!noHid) {
          await expectResultFits(page, `${what}, Ergebnis`);
          await page.locator('.arcade-overlay.result .back-btn').click(); // „Zurück“ der Karte
          await expect(page.locator('.screen.hq')).toBeVisible();
        } else await backToHq(page);
      }
    }
  });
}

// Chat mit Mini-Tastatur (ZEHN intern vor dem Schaltplan): Auf den Zielgrößen sind die Tasten mindestens so groß wie die Mindestgröße (26 px), auch
// auf Tablets hochkant, wo die Blase dafür die ganze Breite des Verlaufs nimmt; das Bild liegt ganz in seiner Blase, die Beschriftung bleibt in der
// Taste, der Verlauf rollt nicht waagerecht, und er steht beim Öffnen bei der neuesten Nachricht. Am Handy folgt das Bild der Breite (kleiner als
// die Mindestgröße).
for (const corne of [false, true]) {
  for (const size of [...TARGETS, ...PHONES]) {
    const strict = TARGETS.includes(size);
    test(`Layout ${size.name} ${size.width}×${size.height}: Chat mit Tastaturbild (${corne ? 'Corne' : 'normale Tastatur'})`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openBackup(page, 'vor-schaltplan.json', { corne });
      await openInternalChat(page);
      const log = page.locator('.chat-log');
      await expect(page.locator('.chat-keys').first()).toBeAttached();
      await settle(page);
      const atEnd = await log.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
      expect(atEnd, 'Verlauf steht bei der neuesten Nachricht').toBeLessThanOrEqual(TOL);
      const box = (await log.boundingBox())!;
      for (const keys of await page.locator('.chat-keys .keyboard').all()) {
        await keys.scrollIntoViewIfNeeded();
        const kb = (await keys.boundingBox())!;
        expect(kb.x, 'Bild links aus dem Verlauf').toBeGreaterThanOrEqual(box.x - TOL);
        expect(kb.x + kb.width, 'Bild rechts aus dem Verlauf').toBeLessThanOrEqual(box.x + box.width + TOL);
        const bubble = (await keys.locator('xpath=ancestor::*[contains(@class,"chat-bubble")][1]').boundingBox())!;
        expect(kb.x, 'Bild links aus der Blase').toBeGreaterThanOrEqual(bubble.x - TOL);
        expect(kb.x + kb.width, 'Bild rechts aus der Blase').toBeLessThanOrEqual(bubble.x + bubble.width + TOL);
        expect(kb.y + kb.height, 'Bild unten aus der Blase').toBeLessThanOrEqual(bubble.y + bubble.height + TOL);
        if (!strict) continue;
        const { unit, spilled } = await keys.evaluate((el) => ({
          unit: parseFloat(getComputedStyle(el.querySelector('.kb-key')!).height),
          spilled: [...el.querySelectorAll<HTMLElement>('.kb-key')].filter((k) => k.scrollHeight > k.clientHeight + 1).map((k) => k.textContent),
        }));
        expect(unit, 'Tastenhöhe im Chat').toBeGreaterThanOrEqual(26 - 0.5);
        expect(spilled, 'Beschriftung ragt aus der Taste').toEqual([]);
      }
      expect(await log.evaluate((el) => el.scrollWidth - el.clientWidth), 'Verlauf rollt waagerecht').toBeLessThanOrEqual(0);
      await expectNoScroll(page, 'Funk', strict);
    });
  }
}

// Handy quer (kein Ziel): Die Spielhalle darf rollen (die Höhe reicht nicht für Spielfeld und Bild), aber nichts ragt seitlich hinaus
// (hochkant ragen Titel und Bestwert hinaus, unabhängig von der Aufteilung der Höhe; das prüft dieser Test nicht)
for (const size of PHONES.filter((s) => s.width > s.height)) {
  test(`Layout ${size.name} ${size.width}×${size.height}: Spielhalle ohne Überbreite`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openBackup(page, 'nach-finale.json');
    for (const game of [/Buchstabenregen/, /Tresorknacker/]) {
      await page.getByRole('button', { name: game }).click();
      await expect(page.locator('.arcade-keys .kb-key').first()).toBeVisible();
      await settle(page);
      await expectNoScroll(page, `${game.source}, Startbild`, false);
      await page.evaluate(() => scrollTo(0, 0)); // der Klick im HQ hat die Seite gerollt
      await expectInWindow(page, page.locator('.arcade-best'), `${game.source}: Bestwert`);
      await backToHq(page);
    }
  });
}

/**
 * Ergebniskarte: Uhr vorspulen, bis die Runde vorbei ist (der Regen verliert seine Leben, dem Tresor läuft die Zeit ab), dann
 * liegen Karte, „Nochmal“ und „Zurück“ im Fenster. Das erste Spiel bringt ein neues Abzeichen: die höchste Karte.
 */
async function expectResultFits(page: Page, what: string) {
  const card = page.locator('.arcade-overlay.result');
  for (let i = 0; i < 40 && !(await card.isVisible()); i++) await page.clock.runFor(5000);
  await expect(card.getByText(/EP$/), `${what}: Belohnung gespeichert`).toBeVisible();
  await settle(page);
  await expectInWindow(page, card, `${what}: Karte`);
  const card$ = (await card.boundingBox())!;
  for (const button of [card.getByRole('button', { name: /Nochmal/ }), card.locator('.back-btn')]) {
    await expectInWindow(page, button, `${what}: Knopf`);
    const box = (await button.boundingBox())!;
    expect(box.y + box.height, `${what}: Knopf unter dem Rand der Karte`).toBeLessThanOrEqual(card$.y + card$.height + TOL);
  }
  await expectNoScroll(page, what);
}
