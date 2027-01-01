import { describe, expect, it, vi } from 'vitest';
import { profile } from '../../test/factories.ts';
import { renderApp } from '../../test/renderApp.tsx';

/** Zeit setzen, nachdem die App steht, und erst dann den Prolog öffnen (die Uhr wird beim Öffnen gelesen) */
async function openPrologAt(date: Date) {
  const app = await renderApp(undefined, { profiles: [profile({ firstName: 'Lena' })], select: 'p1' });
  vi.setSystemTime(date);
  app.store.getState().go({ name: 'story', story: { kind: 'prolog' }, then: { name: 'hq' } });
  return app;
}

describe('Bilderbuch mit echter Tageszeit', () => {
  it('Sonntagabend: Prolog nennt Wochentag und Tageszeit, Ada reagiert auf „Nur ein Brötchen“ mit geschlossener Bäckerei', async () => {
    const app = await openPrologAt(new Date(2026, 10, 1, 19, 30)); // Sonntag
    expect(await app.dialogText()).toContain('Bad Qwertz, Sonntagabend. Heute ist etwas verschwunden.');
    await app.press('{Enter}');
    await app.dialogText();
    await app.press('3');
    await app.dialogText();
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Die Bäckerei hat gerade zu');
  });

  it('Dienstagmorgen: der gewohnte Text', async () => {
    const app = await openPrologAt(new Date(2026, 10, 3, 8, 0));
    expect(await app.dialogText()).toContain('Bad Qwertz, Dienstagmorgen. Über Nacht ist etwas verschwunden.');
    await app.press('{Enter}');
    await app.dialogText();
    await app.press('3');
    await app.dialogText();
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Das Brötchen kriegst du auch.');
  });
});

describe('Bilderbuch mit Tastatur des Agenten', () => {
  it('Corne: der Prolog nennt den rechten Daumen für Enter, die kleine Tastatur zeigt die Corne', async () => {
    vi.setSystemTime(new Date(2026, 10, 3, 8, 0));
    const app = await renderApp(undefined, { profiles: [profile({ firstName: 'Lena', keyboard: 'corne' })], select: 'p1' });
    app.store.getState().go({ name: 'story', story: { kind: 'prolog' }, then: { name: 'hq' } });
    expect(await app.dialogText()).toContain('(Weiter mit Enter ⏎, rechter Daumen.)');
    expect(document.querySelector('.dialog-keys .keyboard.free')).not.toBeNull();
  });

  it('normale Tastatur: der Prolog bleibt, wie er war', async () => {
    vi.setSystemTime(new Date(2026, 10, 3, 8, 0));
    const app = await renderApp(undefined, { profiles: [profile({ firstName: 'Lena' })], select: 'p1' });
    app.store.getState().go({ name: 'story', story: { kind: 'prolog' }, then: { name: 'hq' } });
    expect(await app.dialogText()).toContain('(Weiter mit Enter ⏎, der großen Taste rechts.)');
    expect(document.querySelector('.dialog-keys .keyboard.free')).toBeNull();
  });

  it('Übergabe: Ada erklärt die geteilte Tastatur, die Antworten führen weiter, danach das HQ', async () => {
    const app = await renderApp(undefined, { profiles: [profile({ firstName: 'Lena', keyboard: 'corne' })], select: 'p1' });
    app.store.getState().go({ name: 'story', story: { kind: 'handover' }, then: { name: 'hq' } });
    expect(await app.dialogText()).toContain('Deckname: Hörnchen.');
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Tastatur durchgesägt');
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Eine Hälfte für jede Hand.');
    expect(document.querySelector('.dialog-keys .keyboard.free')).not.toBeNull();
    // die Tastatur steht neben der Box, nicht in ihr: deren Rand beschnitte sie
    expect(document.querySelector('.dialog-box .dialog-keys')).toBeNull();
    await app.press('{Enter}');
    expect(await app.dialogText()).toContain('Dann knicken die Handgelenke nicht ab');
    expect(document.querySelector('.dialog-keys .keyboard.free')).not.toBeNull();
    await app.press('{Enter}');
    await app.dialogText();
    await app.press('1');
    expect(await app.dialogText()).toContain('Und wo sind die Zahlen?');
  });
});
