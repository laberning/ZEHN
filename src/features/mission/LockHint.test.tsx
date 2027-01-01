// Hinweis auf eine eingerastete Ebene in der Übung (ZEHN auf einer Tastatur mit einrastbaren Ebenen, ohne und mit Verbindung)
import { act, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lockHint } from '../../content/texts/mission.ts';
import { LOCK_HINT_LIMIT, LOCK_RUN } from '../../domain/layerLock.ts';
import { profile } from '../../test/factories.ts';
import { LAYERS, layerState, KEYNIK_KEYBOARD } from '../../test/keyboard.ts';
import { renderApp } from '../../test/renderApp.tsx';

const mission = { name: 'mission' as const, lessonId: 'm1-l1' };
/** eine Lerneinheit, deren erster Text ein h hat */
const WITH_H = 'm2-l1';
const HINT = 'Sind die Zahlen eingerastet? Tippe einmal die Taste „Zahlen“, dann schreibst du wieder Buchstaben.';
/** Die Tastatur meldet diese Ebenen als eingerastet (`locked`) oder nur gehalten (`held`) */
/** Die Nummern der Ebenen aus den Daten: Pfeile, Zahlen, Symbole, Medien */
const [A, N, S, M] = [LAYERS.arrows.number, LAYERS.numbers.number, LAYERS.symbols.number, LAYERS.media.number];
const reported = (locked: number[], held: number[] = []) => layerState(held, locked);

async function start(keyboard: 'corne' | 'standard', flow = false, lessonId = mission.lessonId) {
  const base = profile({ keyboard });
  const app = await renderApp(undefined, { profiles: [{ ...base, settings: { ...base.settings, flow } }], select: 'p1', screen: { ...mission, lessonId } });
  const expected = () => (app.container.querySelector('.ch.cursor')?.textContent ?? '').replace('\u00a0', ' ');
  /** Richtig tippen, bis dieses Zeichen als nächstes erwartet wird */
  const upTo = async (target: string) => {
    for (let i = 0; i < 80 && expected() !== target; i++) await app.type(expected());
    expect(expected()).toBe(target);
  };
  const hint = () => [...app.container.querySelectorAll('.warn')].map((e) => e.textContent).filter((t) => t?.includes('eingerastet'));
  return { app, expected, upTo, hint };
}

describe('Hinweis bei eingerasteter Ebene', () => {
  it('der Text kommt aus den Daten der Belegung', () => {
    expect(lockHint([KEYNIK_KEYBOARD.locks!.find((l) => l.id === LAYERS.numbers.id)!])).toBe(HINT);
    expect(lockHint([KEYNIK_KEYBOARD.locks!.find((l) => l.id === LAYERS.arrows.id)!])).toBe('Sind die Pfeile eingerastet? Tippe einmal die Taste „Pfeile“, dann schreibst du wieder Buchstaben.');
  });

  it('ohne Verbindung: drei Ziffern der Zahlen-Ebene statt j, dann erscheint der Hinweis; der nächste richtige Anschlag nimmt ihn weg', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    await app.type('4');
    await app.type('4');
    expect(hint()).toEqual([]);
    await app.type('4');
    expect(hint()).toEqual([HINT]);
    await app.type('j');
    expect(hint()).toEqual([]);
  });

  it('zählt nur, was genau zur Ebene passt: Tippfehler, andere Ziffern und die linke Hand lösen nichts aus', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    await app.type('kkk'); // Tippfehler an der Nachbartaste
    await app.type('456'); // Ziffern, aber nicht die von j
    expect(hint()).toEqual([]);
    await app.type('j');
    await upTo('f');
    await app.type('444'); // links bleiben die Buchstaben: die Ebene erklärt das nicht
    expect(hint()).toEqual([]);
  });

  it('Flow-Modus: die linke Hand tippt richtig weiter, trotzdem kommt der Hinweis beim dritten j; er bleibt, bis ein j wieder richtig kommt', async () => {
    const { app, expected, hint } = await start('corne', true);
    let js = 0;
    for (let i = 0; i < 120 && js < LOCK_RUN; i++) {
      const ch = expected();
      if (ch === 'j') js++;
      await app.type(ch === 'j' ? '4' : ch); // eingerastete Zahlen: j schreibt 4, f und Leerzeichen bleiben
      if (js < LOCK_RUN) expect(hint()).toEqual([]);
    }
    expect(js).toBe(LOCK_RUN);
    expect(hint()).toEqual([HINT]);
    for (let i = 0; i < 120 && expected() !== 'j'; i++) {
      await app.type(expected());
      expect(hint()).toEqual([HINT]);
    }
    await app.type('j');
    expect(hint()).toEqual([]);
  });

  /** Der Platz des h sendet bei eingerasteten Zahlen die / des Ziffernblocks (so kommt sie aus der Firmware) */
  const numpadSlash = () => fireEvent.keyDown(window, { key: '/', code: 'NumpadDivide', location: 3 });

  it('ohne Verbindung, strikter Modus: das h sendet die / des Ziffernblocks; sie zählt nicht, beim dritten Mal kommt trotzdem der Hinweis', async () => {
    const { app, upTo, hint, expected } = await start('corne', false, WITH_H);
    await upTo('h');
    const wrong = app.container.querySelectorAll('.ch.wrong').length;
    numpadSlash();
    numpadSlash();
    expect(hint()).toEqual([]);
    numpadSlash();
    expect(hint()).toEqual([HINT]);
    // gezählt wird nichts: die Marke steht noch auf dem h, kein Fehler dazu
    expect(expected()).toBe('h');
    expect(app.container.querySelectorAll('.ch.wrong')).toHaveLength(wrong);
    expect(app.container.querySelector('.ch.cursor.wrong')).toBeNull();
    await app.type('h');
    expect(hint()).toEqual([]);
  });

  it('Flow-Modus: nach der verworfenen / tippt das Kind weiter, die Marke blieb stehen; der Hinweis kommt trotzdem und geht mit dem nächsten Buchstaben der rechten Hand', async () => {
    const { app, hint } = await start('corne', true, WITH_H);
    const text = app.container.querySelector('.text')!.getAttribute('data-text')!;
    const numbers = KEYNIK_KEYBOARD.locks!.find((l) => l.id === LAYERS.numbers.id)!;
    // bis vor das erste h richtig; dann rastet die Ebene ein, und das Kind tippt weiter, ohne auf die Marke zu achten
    let i = text.indexOf('h');
    expect(i).toBeGreaterThan(0);
    await app.type(text.slice(0, i));
    const lockedFrom = i;
    for (; i < text.length && hint().length === 0; i++) {
      const ch = text[i]!;
      if (numbers.shadow.get(ch) === '/') numpadSlash();
      else await app.type(numbers.shadow.get(ch) ?? ch);
    }
    expect(hint()).toEqual([HINT]);
    expect(i - lockedFrom).toBeGreaterThan(LOCK_RUN); // die Belege kamen nach der verworfenen /, mit dem Versatz
    // die linke Hand und Leerzeichen lassen ihn stehen, der nächste Buchstabe der rechten Hand nimmt ihn weg (die Ebene ist gelöst)
    for (; i < text.length && !numbers.shadow.has(text[i]!); i++) {
      await app.type(text[i]!);
      expect(hint()).toEqual([HINT]);
    }
    await app.type(text[i]!);
    expect(hint()).toEqual([]);
  });

  it('kommen beide Hinweise in Frage, gilt der zur eingerasteten Ebene, nicht der zum Ziffernblock', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    await app.type('444');
    expect(hint()).toEqual([HINT]);
    fireEvent.keyDown(window, { key: '4', code: 'Numpad4', location: 3 });
    expect(app.container.textContent).not.toContain('Der Ziffernblock zählt nicht');
    expect(hint()).toEqual([HINT]);
    await app.type('j');
    expect(hint()).toEqual([]);
  });

  it('der Hinweis erscheint je Runde höchstens zweimal', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    for (let n = 1; n <= LOCK_HINT_LIMIT + 1; n++) {
      await app.type('444');
      expect(hint(), `Mal ${n}`).toEqual(n <= LOCK_HINT_LIMIT ? [HINT] : []);
      await app.type('j');
      await upTo('j');
    }
  });

  const TIE = 'Sind die Zahlen oder die Symbole eingerastet? Tippe einmal die Taste „Zahlen“ oder „Symbole“, dann schreibst du wieder Buchstaben.';

  it('passen die Fehler zu Zahlen und Symbolen, nennt der Hinweis beide; er zählt wie jeder andere und erscheint mit ihm höchstens zweimal', async () => {
    const { app, upTo, hint } = await start('corne', false, 'm1-l4'); // Text mit ö
    await upTo('ö');
    await app.type('+++');
    expect(hint()).toEqual([TIE]);
    await app.type('ö'); // löst beide
    expect(hint()).toEqual([]);
    for (const n of [2, 3]) {
      await upTo('j');
      await app.type('444');
      expect(hint(), `Mal ${n}`).toEqual(n <= LOCK_HINT_LIMIT ? [HINT] : []);
      await app.type('j');
    }
  });

  it('die normale Tastatur sieht nie einen solchen Hinweis', async () => {
    const { app, upTo, hint } = await start('standard');
    await upTo('j');
    await app.type('777');
    expect(hint()).toEqual([]);
  });

  /** Die Verbindung steht, die Tastatur meldet diesen Zustand */
  const connect = (app: Awaited<ReturnType<typeof start>>['app'], state = layerState()) =>
    act(() => {
      app.store.getState().setKeyboardLink('live');
      app.store.getState().setKeyboardState(state);
    });

  it('mit Verbindung: Hinweis sofort, wenn die Zahlen eingerastet sind und ein Buchstabe der rechten Hand erwartet wird; er geht sofort, wenn die Ebene gelöst ist', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app);
    expect(hint()).toEqual([]);
    act(() => app.store.getState().setKeyboardState(reported([N])));
    expect(hint()).toEqual([HINT]); // ohne zu warten
    act(() => app.store.getState().setKeyboardState(reported([])));
    expect(hint()).toEqual([]);
  });

  it('mit Verbindung: eine nur gehaltene Ebene löst nie einen Hinweis aus, egal wie lange; rastet sie ein, kommt er sofort', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app, reported([], [N]));
    expect(hint()).toEqual([]);
    await app.wait(10_000);
    expect(hint()).toEqual([]);
    // Zahlen gehalten, Pfeile eingerastet: genannt wird die eingerastete
    act(() => app.store.getState().setKeyboardState(reported([A], [N])));
    expect(hint()).toEqual(['Sind die Pfeile eingerastet? Tippe einmal die Taste „Pfeile“, dann schreibst du wieder Buchstaben.']);
  });

  it('mit Verbindung: tippt man die Taste einer nur gehaltenen Ebene zweimal, rastet sie ein und bleibt nach dem Loslassen eingerastet; ZEHN folgt `lockedLayers`', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app, reported([]));
    act(() => app.store.getState().setKeyboardState(reported([], [N])));
    expect(hint()).toEqual([]); // nur gehalten
    act(() => app.store.getState().setKeyboardState(reported([N], [N])));
    expect(hint()).toEqual([HINT]); // eingerastet, Haltetaste noch unten
    act(() => app.store.getState().setKeyboardState(reported([N])));
    expect(hint()).toEqual([HINT]); // Haltetaste losgelassen, die Ebene bleibt
    act(() => app.store.getState().setKeyboardState(reported([])));
    expect(hint()).toEqual([]); // ein Tipp der Taste löst sie
  });

  it('mit Verbindung: Buchstaben der linken Hand und Ebenen ohne Bezug ergeben keinen Hinweis; es gilt nur der Zustand, nicht die Fehlanschläge', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('f');
    connect(app, reported([N]));
    expect(hint()).toEqual([]); // Zahlen eingerastet, aber gefragt ist ein Buchstabe der linken Hand
    await upTo('j');
    act(() => app.store.getState().setKeyboardState(reported([])));
    await app.type('444');
    expect(hint()).toEqual([]); // die Fehlanschläge zählen mit Verbindung nicht
  });

  it('mit Verbindung: die Symbole werden genannt', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app, reported([S]));
    expect(hint()).toEqual(['Sind die Symbole eingerastet? Tippe einmal die Taste „Symbole“, dann schreibst du wieder Buchstaben.']);
  });

  it('ohne Verbindung: drei Zeichen der Symbole statt j bringen den Hinweis zu den Symbolen', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    await app.type("'''");
    expect(hint()).toEqual(['Sind die Symbole eingerastet? Tippe einmal die Taste „Symbole“, dann schreibst du wieder Buchstaben.']);
  });

  it('mit Verbindung: Pfeile und Medien werden genannt', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app, reported([A]));
    expect(hint()).toEqual(['Sind die Pfeile eingerastet? Tippe einmal die Taste „Pfeile“, dann schreibst du wieder Buchstaben.']);
    act(() => app.store.getState().setKeyboardState(reported([M])));
    expect(hint()).toEqual(['Sind die Medien eingerastet? Tippe einmal die Taste „Symbole“ oder „Pfeile“, dann schreibst du wieder Buchstaben.']);
  });

  it('Kein falsches „Ebenen live“: ohne Zustand (Status „connecting“ oder keine Antwort auf get_state) bleibt die Erkennung aus den Fehlern an', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    act(() => app.store.getState().setKeyboardLink('connecting'));
    await app.type('444');
    expect(hint()).toEqual([HINT]);
  });

  it('ohne Verbindung bleibt die Erkennung aus den Fehlern, auch wenn der Zustand später wegfällt', async () => {
    const { app, upTo, hint } = await start('corne');
    await upTo('j');
    connect(app, reported([N]));
    act(() => app.store.getState().setKeyboardState(null));
    await app.type('444');
    expect(hint()).toEqual([HINT]);
  });

  it('das Bild trägt das Schloss auf der Taste der eingerasteten Ebene, nicht auf der einer gehaltenen', async () => {
    const { app, upTo } = await start('corne');
    await upTo('j');
    connect(app, reported([N], [S]));
    expect(app.container.querySelectorAll('.kb-key .kb-lock:not(.weak)')).toHaveLength(1);
    // die 46 rastet durch zweimal Tippen ein: nie ein offenes Schloss
    expect(app.container.querySelectorAll('.kb-lock.weak')).toHaveLength(0);
    // eingerastete Medien: die Tasten der Symbole und der Pfeile tragen das Schloss
    act(() => app.store.getState().setKeyboardState(reported([M])));
    expect(app.container.querySelectorAll('.kb-key .kb-lock')).toHaveLength(2);
    act(() => app.store.getState().setKeyboardState(reported([], [N])));
    expect(app.container.querySelectorAll('.kb-lock')).toHaveLength(0);
  });

  it('das Bild bestellt Meldungen, solange es da ist: Es meldet sich beim Einhängen an und beim Verlassen der Übung ab', async () => {
    const { app } = await start('corne');
    expect(app.store.getState().keyboardWanted).toBeGreaterThan(0);
    act(() => app.store.getState().go({ name: 'hq' }));
    expect(app.store.getState().keyboardWanted).toBe(0);
  });
});
