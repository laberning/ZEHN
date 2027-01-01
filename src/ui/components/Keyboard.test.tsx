import { act, fireEvent, render } from '@testing-library/react';
import { Profiler } from 'react';
import { describe, expect, it } from 'vitest';
import { keyStat } from '../../test/factories.ts';
import { ALL_KEYBOARD_LAYOUTS } from '../../domain/keyboards.ts';
import { buildKeynik } from '../../domain/keynikBoard.ts';
import { UMLAUTE_GROSS } from '../../domain/keyboard.ts';
import { sealOf, type MasteryCriteria } from '../../domain/mastery.ts';
import type { KeyboardState } from '../../domain/keyboardState.ts';
import { LAYERS, layerState, KEYNIK, KEYNIK_KEYBOARD } from '../../test/keyboard.ts';
import { keyOf, keys, keyWith, press, release, textOf } from '../../test/keyboardView.ts';
import { WITH_ROW } from '../../test/keynikVariants.ts';
import { Keyboard } from './Keyboard.tsx';
import { KeyCap } from './KeyCap.tsx';

/** Die Nummern der Ebenen aus den Daten: Pfeile, Zahlen, Symbole, Medien */
const [A, N, S, M] = [LAYERS.arrows.number, LAYERS.numbers.number, LAYERS.symbols.number, LAYERS.media.number];
const C: MasteryCriteria = { minSamples: 10, minAccuracy: 0.9, maxAvgMs: 1000 };
const sitting = keyStat({ samples: 20, accuracy: 1, avgMs: 500 });

/** Die Umschalttasten sind Deko-Zellen; die linke ist die erste, die rechte die letzte der unteren Reihe */
const shiftCells = (container: HTMLElement) => {
  const row = container.querySelectorAll('.kb-row')[3]!;
  const cells = row.querySelectorAll('.kb-key');
  return { left: cells[0]!, right: cells[cells.length - 1]! };
};

describe('Keyboard: Umschalttasten', () => {
  it('leuchten, sobald ein Großbuchstabe ihrer Hand gelernt ist; ohne Großbuchstaben bleiben sie dunkel', () => {
    const none = shiftCells(render(<Keyboard learned={new Set([...'asdf'])} />).container);
    expect(none.left).not.toHaveClass('learned');
    expect(none.right).not.toHaveClass('learned');
    // Großbuchstaben der linken Hand werden mit der rechten Umschalttaste getippt
    const leftHand = shiftCells(render(<Keyboard learned={new Set([...'asdfQ'])} />).container);
    expect(leftHand.right).toHaveClass('learned');
    expect(leftHand.left).not.toHaveClass('learned');
    const rightHand = shiftCells(render(<Keyboard learned={new Set([...'asdfJ'])} />).container);
    expect(rightHand.left).toHaveClass('learned');
    expect(rightHand.right).not.toHaveClass('learned');
  });

  it('das Siegel der Umschalttaste zeichnet den Ring auf der Umschalttaste, gesichert mit Haken', () => {
    const seal = sealOf('shift-right', keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
    const { container } = render(<Keyboard learned={new Set(['Q'])} rings={{ 'shift-right': seal }} />);
    const { left, right } = shiftCells(container);
    expect(right).toHaveClass('ringed', 'ring-1');
    expect(right).not.toHaveClass('ring-2');
    expect(left).not.toHaveClass('ringed');
    expect(container.querySelectorAll('.kb-key.ringed')).toHaveLength(1);
    const secured = render(<Keyboard learned={new Set(['Q'])} rings={{ 'shift-right': sealOf('shift-right', sitting, C, ['training', 'precision', 'tempo']) }} />);
    expect(shiftCells(secured.container).right.querySelector('.kb-check')).not.toBeNull();
  });

  it('Ä Ö Ü haben ein gemeinsames Siegel: der Ring liegt auf allen drei Tasten (ä, ö, ü), nicht auf einer Umschalttaste', () => {
    const { container } = render(<Keyboard learned={new Set([...'äöüÄÖÜ'])} rings={{ [UMLAUTE_GROSS]: sealOf(UMLAUTE_GROSS, sitting, C, ['training', 'precision', 'tempo']) }} />);
    const ringed = [...container.querySelectorAll('.kb-key.ringed')];
    expect(ringed.map((r) => r.textContent?.replace('✓', ''))).toEqual(['ü', 'ö', 'ä']);
    expect(ringed.every((r) => r.querySelector('.kb-check'))).toBe(true);
    expect(shiftCells(container).left).not.toHaveClass('ringed');
    expect(shiftCells(container).right).not.toHaveClass('ringed');
  });

  it('die Umschalttaste leuchtet als Ziel, wenn das nächste Zeichen sie braucht', () => {
    const { container } = render(<Keyboard target="J" />);
    expect(shiftCells(container).left).toHaveClass('target');
  });
});

describe('Keyboard: Zeichen mit Umschalttaste auf geteilten Tasten', () => {
  const open = (key: string) => sealOf(key, keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
  const secured = (key: string) => sealOf(key, sitting, C, ['training', 'precision', 'tempo']);
  const learned = new Set(['ß', '?', '1', '!']);

  it('ß gesichert und ? offen: der Ring von ? liegt auf der Taste', () => {
    const { container } = render(<Keyboard learned={learned} rings={{ ß: secured('ß'), '?': open('?') }} />);
    const key = keyOf(container, 'ß');
    expect(key).toHaveClass('ringed', 'ring-1');
    expect(key.querySelector('.kb-check')).toBeNull();
  });

  it('beide offen: der Ring von ß (Grundzeichen); beide gesichert: das Grundzeichen mit Haken', () => {
    // ß: Übung und Genau offen, nicht gesichert; ?: nur Übung offen
    const both = render(<Keyboard learned={learned} rings={{ ß: sealOf('ß', keyStat({ samples: 20, accuracy: 1, avgMs: 3000 }), C), '?': open('?') }} />);
    expect(keyOf(both.container, 'ß')).toHaveClass('ringed', 'ring-1', 'ring-2');
    const done = render(<Keyboard learned={learned} rings={{ ß: secured('ß'), '?': secured('?') }} />);
    expect(keyOf(done.container, 'ß').querySelector('.kb-check')).not.toBeNull();
  });

  it('die Taste leuchtet, wenn nur ihr Umschaltzeichen gelernt ist (! auf der 1); ohne beides bleibt sie dunkel', () => {
    expect(keyOf(render(<Keyboard learned={new Set(['!'])} />).container, '1')).toHaveClass('learned');
    expect(keyOf(render(<Keyboard learned={new Set(['a'])} />).container, '1')).toHaveClass('off');
  });

  it('Wärme: die Taste 1 färbt sich aus ! (Grundzeichen fehlt), ß bleibt bei seiner eigenen Farbe', () => {
    const { container } = render(<Keyboard heat={{ '!': 1, ß: 0, '?': 1 }} />);
    expect(keyOf(container, '1')).toHaveClass('heat');
    expect(keyOf(container, 'ß')).toHaveClass('heat');
    const measuring = render(<Keyboard heat={{ '!': null }} />);
    expect(keyOf(measuring.container, '1')).toHaveClass('measuring');
    expect(keyOf(measuring.container, '2')).toHaveClass('off');
  });
});

describe('Keyboard: Zahlenreihe', () => {
  const open = (key: string) => sealOf(key, keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
  const secured = (key: string) => sealOf(key, sitting, C, ['training', 'precision', 'tempo']);

  it('die 4 leuchtet, trägt den Ring ihres Siegels und ihre Wärme', () => {
    const { container } = render(<Keyboard learned={new Set(['4'])} rings={{ '4': open('4') }} heat={{ '4': 1 }} />);
    const key = keyOf(container, '4');
    expect(key).toHaveClass('ringed', 'ring-1', 'heat');
    expect(keyOf(render(<Keyboard learned={new Set(['4'])} />).container, '4')).toHaveClass('learned');
    expect(keyOf(container, '5')).not.toHaveClass('ringed');
  });

  it('auf der 1 gilt das offene Siegel zuerst: ! gesichert, 1 offen zeigt den Ring von 1', () => {
    const { container } = render(<Keyboard learned={new Set(['1', '!'])} rings={{ '!': secured('!'), '1': open('1') }} />);
    const key = keyOf(container, '1');
    expect(key).toHaveClass('ringed', 'ring-1');
    expect(key.querySelector('.kb-check')).toBeNull();
  });
});

describe('Keyboard: Alt-Gr-Zeichen', () => {
  const open = (key: string) => sealOf(key, keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
  const secured = (key: string) => sealOf(key, sitting, C, ['training', 'precision', 'tempo']);
  const learned = new Set([...'qwe@']);

  it('das @ gilt als gelernt: Q leuchtet auch ohne q, mit klein eingeblendetem @; ungelernt ist es nicht zu sehen', () => {
    const only = render(<Keyboard learned={new Set(['@'])} />).container;
    expect(keyWith(only, 'q@')).toHaveClass('learned');
    expect(only.querySelector('.kb-altgr')?.textContent).toBe('@');
    const none = render(<Keyboard learned={new Set(['q'])} />).container;
    expect(none.querySelector('.kb-altgr')).toBeNull();
    expect(render(<Keyboard />).container.querySelector('.kb-altgr')).toBeNull();
  });

  it('Ring: das offene Siegel zuerst, auch das des @ auf dem gesicherten Q; gesichert mit Haken', () => {
    const ring = render(<Keyboard learned={learned} rings={{ q: secured('q'), '@': open('@') }} />).container;
    const key = keyWith(ring, 'q@');
    expect(key).toHaveClass('ringed', 'ring-1');
    expect(key.querySelector('.kb-check')).toBeNull();
    const done = render(<Keyboard learned={learned} rings={{ q: secured('q'), '@': secured('@') }} />).container;
    expect(keyWith(done, 'q@').querySelector('.kb-check')).not.toBeNull();
    expect(keyWith(done, 'w')).not.toHaveClass('ringed');
  });

  it('Wärme: das Q färbt sich aus @, wenn das q fehlt; das q hat Vorrang', () => {
    const fromAt = render(<Keyboard learned={learned} heat={{ '@': 1 }} />).container;
    expect(keyWith(fromAt, 'q@')).toHaveClass('heat');
    expect(keyWith(fromAt, 'w')).toHaveClass('off');
    const heat = render(<Keyboard learned={learned} heat={{ '@': 1, q: 0 }} />).container;
    expect(keyWith(heat, 'q@')).toHaveClass('heat');
    const measuring = render(<Keyboard learned={learned} heat={{ '@': null }} />).container;
    expect(keyWith(measuring, 'q@')).toHaveClass('measuring');
  });
});

describe('Keyboard: Ebenen (Umschalt, Alt Gr)', () => {
  /** Text aller Zeichen-Tasten der Reihe, in Reihenfolge */
  const texts = (container: HTMLElement) => [...container.querySelectorAll('.kb-key:not(.deco)')].map((k) => k.textContent);

  it('in Ruhe stehen Buchstaben klein da', () => {
    const { container } = render(<Keyboard />);
    expect(keyWith(container, 'a')).toBeDefined();
    expect(texts(container).join('')).not.toMatch(/[A-ZÄÖÜ]/);
  });

  it('Umschalt gehalten: jede Taste zeigt groß ihr Umschaltzeichen, losgelassen wieder das Grundzeichen', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'ShiftLeft' });
    expect(keyWith(container, 'A')).toBeDefined();
    expect(keyWith(container, 'Ä')).toBeDefined();
    expect(keyWith(container, '!')).toBeDefined();
    expect(keyWith(container, '?')).toBeDefined();
    expect(container.querySelector('.kb-shift')).toBeNull();
    expect(container.textContent).not.toContain('@');
    release({ code: 'ShiftLeft' });
    expect(keyWith(container, 'a')).toBeDefined();
    expect(keyWith(container, '!1')).toBeDefined();
  });

  it('auch die Anzeige bleibt auf der Grundebene klein: Alt-Gr-Zeichen nur, wenn gelernt', () => {
    const { container } = render(<Keyboard learned={new Set(['q', '@'])} />);
    expect(container.querySelector('.kb-altgr')?.textContent).toBe('@');
    press({ code: 'AltRight' });
    expect(container.querySelector('.kb-altgr')).toBeNull();
    expect(keyWith(container, '€')).toBeDefined(); // auf der Ebene zeigt jede Taste ihr Zeichen, gelernt oder nicht
  });

  it('die rechte Umschalttaste wirkt genauso', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'ShiftRight' });
    expect(keyWith(container, 'Q')).toBeDefined();
    release({ code: 'ShiftRight' });
    expect(keyWith(container, 'q')).toBeDefined();
  });

  it('Alt Gr gehalten: Tasten mit Alt-Gr-Zeichen zeigen es groß, alle anderen sind leer; Windows meldet dazu Strg links', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'ControlLeft' });
    press({ code: 'AltRight' });
    expect(keyWith(container, '@')).toBeDefined();
    expect(keyWith(container, '€')).toBeDefined();
    expect(keyWith(container, '{')).toBeDefined();
    expect(texts(container).filter((t) => t)).toEqual(['²', '³', '{', '[', ']', '}', '\\', '@', '€', '~', '|', 'µ']);
    release({ code: 'AltRight' });
    release({ code: 'ControlLeft' });
    expect(keyWith(container, 'q')).toBeDefined();
  });

  it('Alt Gr und Umschalt zugleich: Alt Gr geht vor', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'ShiftLeft' });
    press({ code: 'AltRight' });
    expect(keyWith(container, '@')).toBeDefined();
    release({ code: 'AltRight' });
    expect(keyWith(container, 'Q')).toBeDefined();
  });

  it('verlässt man das Fenster mit gehaltener Taste (Fokusverlust), bleibt nichts hängen', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'ShiftLeft' });
    expect(keyWith(container, 'A')).toBeDefined();
    act(() => void fireEvent.blur(window));
    expect(keyWith(container, 'a')).toBeDefined();
    expect(container.querySelector('.kb-key.down')).toBeNull();
  });

  it('Siegelring, Ziel und Fingerfarbe bleiben bei gehaltener Umschalttaste stehen', () => {
    const seal = sealOf('q', keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
    const { container } = render(<Keyboard target="q" rings={{ q: seal }} />);
    const before = [...container.querySelectorAll('.kb-key')].map((k) => [k.className.replace(' down', ''), (k as HTMLElement).style.cssText]);
    press({ code: 'ShiftRight' });
    const after = [...container.querySelectorAll('.kb-key')].map((k) => [k.className.replace(' down', ''), (k as HTMLElement).style.cssText]);
    expect(after).toEqual(before);
    expect(keyWith(container, 'Q')).toHaveClass('ringed', 'ring-1', 'target');
  });

  it('eine hervorgehobene Haltetaste im Dialog zeigt die Ebene von selbst (Briefing: @ und €)', () => {
    const { container } = render(<Keyboard highlightCodes={['AltRight', 'KeyQ', 'KeyE']} small />);
    expect(keyWith(container, '@')).toHaveClass('target');
    expect(keyWith(container, '€')).toHaveClass('target');
    const shifted = render(<Keyboard highlightCodes={['ShiftRight', 'Digit1']} small />);
    expect(keyWith(shifted.container, '!')).toHaveClass('target');
    expect(keyWith(shifted.container, 'A')).toBeDefined();
  });

  it('Wärme: bei Umschalt die Farbe des Umschaltzeichens, bei Alt Gr die des Alt-Gr-Zeichens; Großbuchstaben ohne Farbe', () => {
    const { container } = render(<Keyboard heat={{ '1': 1, '!': 0, q: 1, '@': 0.2, '€': null }} />);
    expect(keyWith(container, '!1')).toHaveClass('heat'); // in Ruhe: Farbe des Grundzeichens 1
    press({ code: 'ShiftLeft' });
    expect(keyWith(container, '!')).toHaveClass('heat');
    expect(keyWith(container, 'Q')).toHaveClass('off'); // Großbuchstaben bleiben ohne Farbe
    release({ code: 'ShiftLeft' });
    press({ code: 'AltRight' });
    expect(keyWith(container, '@')).toHaveClass('heat');
    expect(keyWith(container, '€')).toHaveClass('measuring');
    expect(keyWith(container, '')).toBeDefined();
    release({ code: 'AltRight' });
    expect(keyWith(container, 'q')).toHaveClass('heat');
  });

  it('eine lange gehaltene Taste (Wiederholung) löst kein Neuzeichnen aus', () => {
    let commits = 0;
    render(
      <Profiler id="kb" onRender={() => commits++}>
        <Keyboard />
      </Profiler>,
    );
    press({ code: 'ShiftLeft' });
    press({ code: 'ShiftLeft' }); // React darf einmal mehr prüfen, ob sich etwas ändert; danach nichts mehr
    const after = commits;
    for (let i = 0; i < 20; i++) press({ code: 'ShiftLeft' });
    expect(commits).toBe(after);
    release({ code: 'KeyX' }); // Loslassen einer nicht gehaltenen Taste zeichnet ebenfalls nichts neu
    expect(commits).toBe(after);
  });
});

describe('Keyboard: beide Formen', () => {

  it('die normale Tastatur steht in Reihen, ohne freie Plätze', () => {
    const { container } = render(<Keyboard />);
    expect(container.querySelector('.kb-free')).toBeNull();
    expect(container.querySelector('.keyboard.free')).toBeNull();
    expect(container.querySelectorAll('.kb-row')).toHaveLength(5);
    expect(keys(container).some((k) => (k as HTMLElement).style.getPropertyValue('--x'))).toBe(false);
  });

  it('die Corne steht an freien Plätzen: 46 Tasten, Hubbel auf F und J, Fingerfarben, Daumentasten gedreht', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    expect(container.querySelector('.kb-row')).toBeNull();
    expect(container.querySelector('.keyboard.free .kb-free')).not.toBeNull();
    expect(keys(container)).toHaveLength(46);
    expect([...container.querySelectorAll('.kb-key.bump')].map((k) => k.textContent)).toEqual(['f', 'j']);
    for (const k of keys(container)) {
      expect((k as HTMLElement).style.getPropertyValue('--x'), k.textContent ?? '').toMatch(/%$/);
      expect((k as HTMLElement).style.getPropertyValue('--y')).toMatch(/%$/);
    }
    expect((keyWith(container, 'f') as HTMLElement).style.getPropertyValue('--finger')).toBe('var(--f-index)');
    expect((keyWith(container, 'a') as HTMLElement).style.getPropertyValue('--finger')).toBe('var(--f-pinky)');
    expect((keyWith(container, '⏎') as HTMLElement).style.rotate).toBe('-30deg');
    expect(keyWith(container, '!⟵')).toBeDefined(); // die Rücktaste trägt nur mit Umschalt ein Zeichen
  });

  it('in Ruhe zeigen die Tasten der Corne nur ihre Grundzeichen; Pfeile und Medien stehen als Beschriftung da', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    expect(keyWith(container, 'j')).toBeDefined();
    expect(keyWith(container, '?ß')).toBeDefined(); // ß mit ? klein darüber
    expect(keyWith(container, 'Pfeile')).toHaveClass('deco');
    // die Medien haben bei der 46 keine eigene Taste (sie gehen über `when` an)
    expect(keys(container).filter((k) => k.textContent === 'Medien')).toEqual([]);
    expect(container.querySelector('.kb-hold')).toBeNull();
    expect(container.querySelector('.kb-altgr')).toBeNull();
  });
});

describe('Keyboard: eine Belegung mit einer Reihe mehr', () => {
  const layout = buildKeynik(WITH_ROW).layout;

  it('das Bild folgt den Daten: jede Taste an ihrem Platz, die neue Reihe über den Buchstaben', () => {
    const { container } = render(<Keyboard layout={layout} />);
    const cells = [...container.querySelectorAll('.kb-key')] as HTMLElement[];
    expect(cells).toHaveLength(WITH_ROW.keyboard.keys.length);
    const top = (text: string) => parseFloat(cells.find((k) => k.textContent?.replace('✓', '') === text)!.style.getPropertyValue('--y'));
    expect(top('1')).toBeLessThan(top('q'));
    expect(top('q')).toBeLessThan(top('a'));
  });
});

describe('Keyboard: Corne, Ebene und Haltetaste', () => {
  const open = (key: string) => sealOf(key, keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);

  it('eine Ziffer als Ziel zeigt die Ebene Zahlen: Ziffern auf ihren Tasten, Zieltaste und Haltetaste markiert, die Haltetaste trägt „halten“', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" />);
    expect(keyWith(container, '4')).toHaveClass('target');
    expect(keyWith(container, '4').getAttribute('style')).toContain('--finger: var(--f-index)');
    for (const d of '1235679') expect(keyWith(container, d), d).toBeDefined();
    expect(keyWith(container, '0')).toBeDefined(); // auf der mittleren Daumentaste rechts
    const hold = keyWith(container, 'Zahlenhalten');
    expect(hold).toHaveClass('deco', 'target');
    expect(container.querySelectorAll('.target')).toHaveLength(2);
    expect(container.querySelectorAll('.kb-hold')).toHaveLength(1);
    expect(keyWith(container, 'j')).toBeUndefined(); // das J ist jetzt die 4
    expect(keyWith(container, '')).toHaveClass('off'); // Tasten ohne Zeichen auf der Ebene sind dunkel (Buchstaben links)
    expect(keyWith(container, '5')).not.toHaveClass('off');
  });

  it('ein Sonderzeichen zeigt die Ebene Symbole mit dem linken Daumen als Haltetaste', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} target="{" />);
    expect(keyWith(container, '{')).toHaveClass('target');
    expect(keyWith(container, 'Symbolehalten')).toHaveClass('target');
    expect(keyWith(container, '}')).toBeDefined();
    expect(keyWith(container, '"')).toBeDefined();
    expect(keyWith(container, 'Zahlen')).not.toHaveClass('target');
  });

  it('ein Zeichen mit Umschalt (?) bleibt auf der Grundebene: ß als Ziel, die linke Umschalttaste hält', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} target="?" />);
    expect(keyWith(container, '?ß')).toHaveClass('target');
    expect(keyWith(container, '⇧halten')).toHaveClass('target');
    expect(container.querySelectorAll('.target')).toHaveLength(2);
    expect(keyWith(container, 'j')).toBeDefined();
  });

  it('ein Buchstabe als Ziel zeigt keine Ebene', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} target="j" />);
    expect(keyWith(container, 'j')).toHaveClass('target');
    expect(container.querySelectorAll('.target')).toHaveLength(1);
    expect(container.querySelector('.kb-hold')).toBeNull();
  });

  it('Umschalt gehalten: die Corne zeigt das Umschaltzeichen; liegt das Ziel auf einer Ebene, geht die Ebene vor', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} target="a" />);
    press({ code: 'ShiftLeft', key: 'Shift' });
    expect(keyWith(container, 'J')).toBeDefined();
    expect(keyWith(container, '!')).toBeDefined(); // die Rücktaste
    release({ code: 'ShiftLeft', key: 'Shift' });
    const layered = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" />).container;
    press({ code: 'ShiftLeft', key: 'Shift' });
    expect(keyWith(layered, '4')).toBeDefined();
    expect(keyWith(layered, 'J')).toBeUndefined();
    release({ code: 'ShiftLeft', key: 'Shift' });
  });

  it('von der Firmware gesendetes Alt Gr lässt die Beschriftung nicht springen', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    const before = container.innerHTML;
    press({ code: 'AltRight', key: 'AltGraph' });
    expect(container.innerHTML).toBe(before);
    release({ code: 'AltRight', key: 'AltGraph' });
    const layered = render(<Keyboard layout={KEYNIK_KEYBOARD} target="{" />).container;
    const html = layered.innerHTML;
    press({ code: 'AltRight', key: 'AltGraph' });
    expect(layered.innerHTML).toBe(html);
    release({ code: 'AltRight', key: 'AltGraph' });
  });

  it('Gelernt, Ring und Wärme gelten je gezeigtem Zeichen', () => {
    // J gelernt, die 4 nicht: in Ruhe leuchtet J, auf der Ebene Zahlen ist dieselbe Taste dunkel
    const rest = render(<Keyboard layout={KEYNIK_KEYBOARD} learned={new Set(['j'])} />).container;
    expect(keyWith(rest, 'j')).toHaveClass('learned');
    const layer = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" learned={new Set(['j', '5'])} />).container;
    expect(keyWith(layer, '4')).toHaveClass('off');
    expect(keyWith(layer, '5')).toHaveClass('learned');
    // Ring: das Siegel der 4 liegt auf der Ebene auf der Taste, in Ruhe nicht
    const ringed = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" learned={new Set(['j', '4'])} rings={{ '4': open('4') }} />).container;
    expect(keyWith(ringed, '4')).toHaveClass('ringed', 'ring-1');
    expect(render(<Keyboard layout={KEYNIK_KEYBOARD} learned={new Set(['j', '4'])} rings={{ '4': open('4') }} />).container.querySelector('.ringed')).toBeNull();
    // Wärme
    const heat = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" heat={{ '4': 1, j: 0 }} />).container;
    expect(keyWith(heat, '4')).toHaveClass('heat');
    expect(keyWith(heat, '5')).toHaveClass('off');
  });

  it('Anschlag: die Taste leuchtet an ihrem echten Platz (Treffer und Fehler)', () => {
    const hit = render(<Keyboard layout={KEYNIK_KEYBOARD} press={{ ch: '4', ok: true, n: 1 }} />).container;
    expect(keyWith(hit, 'j')).toHaveClass('hit');
    const miss = render(<Keyboard layout={KEYNIK_KEYBOARD} press={{ ch: '!', ok: false, n: 2 }} />).container;
    expect(keyWith(miss, '!⟵')).toHaveClass('miss');
  });
});

describe('Keyboard: Corne, benannte Tasten ohne Zeichen auf der gezeigten Ebene', () => {
  const tabAt = (container: HTMLElement, layer: 'numbers' | 'symbols') => {
    const place = keys(container).find((k) => k.textContent === (layer === 'numbers' ? 'Tab' : '^'));
    return place;
  };

  it('ohne Verbindung zeigt Tab auf der Zahlen-Ebene seinen Namen als Deko-Taste (nicht eine leere Taste in Fingerfarbe), auf der Symbol-Ebene das ^', () => {
    const numbers = render(<Keyboard layout={KEYNIK_KEYBOARD} target="4" />).container;
    expect(tabAt(numbers, 'numbers')).toHaveClass('deco');
    expect(tabAt(numbers, 'numbers')!.getAttribute('style') ?? '').not.toContain('--finger');
    const symbols = render(<Keyboard layout={KEYNIK_KEYBOARD} target="^" />).container;
    expect(tabAt(symbols, 'symbols')).toHaveClass('target');
    expect(tabAt(symbols, 'symbols')).not.toHaveClass('deco');
    expect(tabAt(symbols, 'numbers')).toBeUndefined();
  });

  it('mit Verbindung zeigt derselbe Platz den Namen (Tab) bzw. das Zeichen (^); dort trägt die Taste die Fingerfarbe, ohne Verbindung nicht', () => {
    const on = (...layers: number[]): KeyboardState => layerState(layers);
    const numbers = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(N)} />).container;
    expect(keys(numbers).filter((k) => k.textContent === 'Tab')).toHaveLength(1);
    expect(tabAt(render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(S)} />).container, 'symbols')).toBeDefined();
  });

  it('ein Name mit Plus bekommt nach dem Plus einen Umbruchvorschlag, ohne dass im Text ein Zeichen dazukommt', () => {
    const cell = KEYNIK_KEYBOARD.shape!.extras[0]!;
    const { container } = render(<KeyCap cell={cell} level="base" shown={{ kind: 'name', text: 'Alt+Enter', active: false, finger: 'lThumb' }} hold={false} target={false} down={false} hit={null} />);
    const altEnter = keys(container).find((k) => k.textContent === 'Alt+Enter')!;
    expect(altEnter).toBeDefined();
    expect(altEnter.querySelectorAll('wbr')).toHaveLength(1);
    expect(altEnter.innerHTML).toBe('Alt+<wbr>Enter');
  });
});

describe('Keyboard: Corne, gedrehte Daumentasten', () => {
  /** Die Drehung jeder Taste (Eigenschaft `rotate`); `transform` bleibt frei für Puls und Einsinken, die sie sonst überschrieben */
  const turns = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('.kb-key')].filter((k) => k.style.rotate).map((k) => ({ rotate: k.style.rotate, transform: k.style.transform, cls: k.className }));
  const THUMBS = ['Space', 'Enter', 'LayerSymbols', 'ThumbArrows'];

  it('bleiben gedreht als Ziel, hervorgehoben, gedrückt, bei Treffer und Fehler; die Drehung steht nie in transform', () => {
    const states = [
      render(<Keyboard layout={KEYNIK_KEYBOARD} />).container,
      render(<Keyboard layout={KEYNIK_KEYBOARD} target=" " />).container,
      render(<Keyboard layout={KEYNIK_KEYBOARD} target="@" />).container,
      render(<Keyboard layout={KEYNIK_KEYBOARD} highlightCodes={THUMBS} small />).container,
      render(<Keyboard layout={KEYNIK_KEYBOARD} press={{ ch: ' ', ok: true, n: 1 }} />).container,
      render(<Keyboard layout={KEYNIK_KEYBOARD} press={{ ch: ' ', ok: false, n: 2 }} />).container,
    ];
    act(() => void fireEvent.keyDown(window, { code: 'Space', key: ' ' }));
    const rest = turns(states[0]!);
    // vier gedrehte Daumentasten je Hälfte zwei: ±15° und ±30°
    expect(rest.map((t) => t.rotate).sort()).toEqual(['-15deg', '-30deg', '15deg', '30deg']);
    for (const c of states) {
      const t = turns(c);
      expect(t.map((x) => x.rotate)).toEqual(rest.map((x) => x.rotate));
      for (const x of t) expect(x.transform, x.cls).toBe('');
    }
    expect(turns(states[1]!).some((x) => /\btarget\b/.test(x.cls))).toBe(true);
    expect(turns(states[3]!).filter((x) => /\btarget\b/.test(x.cls))).toHaveLength(4);
    expect(turns(states[4]!).some((x) => /\bhit\b/.test(x.cls))).toBe(true);
    expect(turns(states[5]!).some((x) => /\bmiss\b/.test(x.cls))).toBe(true);
    expect(turns(states[0]!).some((x) => /\bdown\b/.test(x.cls))).toBe(true);
  });
});

describe('Keyboard: Corne, gedrückte Tasten mit den Ereignissen der Firmware', () => {
  const down = (container: HTMLElement) => keys(container).filter((k) => k.classList.contains('down')).map((k) => k.textContent);

  it('die 4 kommt als Digit4 und sinkt auf J ein; beim Loslassen löst sie wieder', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'Digit4', key: '4' });
    expect(down(container)).toEqual(['j']);
    release({ code: 'Digit4', key: '4' });
    expect(down(container)).toEqual([]);
  });

  it('{ kommt als Alt Gr plus Digit7: die Taste E sinkt ein, die Beschriftung bleibt, nichts hängt nach dem Loslassen', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'AltRight', key: 'AltGraph' });
    press({ code: 'Digit7', key: '{' });
    expect(down(container)).toEqual(['e']);
    expect(keyWith(container, 'e')).toBeDefined();
    release({ code: 'Digit7', key: '{' });
    release({ code: 'AltRight', key: 'AltGraph' });
    expect(down(container)).toEqual([]);
  });

  it('! kommt als Umschalt plus Digit1: die Rücktaste und die Umschalttaste sinken ein', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'ShiftLeft', key: 'Shift' });
    press({ code: 'Digit1', key: '!' });
    expect(down(container).sort()).toEqual(['!', '⇧']); // mit Umschalt zeigt die Rücktaste das !
    expect(keyWith(container, '!')).toHaveClass('down');
    release({ code: 'Digit1', key: '!' });
    release({ code: 'ShiftLeft', key: 'Shift' });
    expect(down(container)).toEqual([]);
  });

  it('eine Taste, die als ein Zeichen gedrückt wurde, löst richtig, auch wenn das Loslassen ein anderes Zeichen trägt', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'Digit1', key: '!' }); // Rücktaste
    release({ code: 'Digit1', key: '1' }); // die Umschalttaste war schon los
    expect(down(container)).toEqual([]);
    press({ code: 'Digit7', key: '7' }); // U
    release({ code: 'Digit7', key: '{' });
    expect(down(container)).toEqual([]);
  });

  it('die Wiederholung beim Halten bleibt an einem Platz; die echte Rücktaste und die Leertaste liegen an ihren Plätzen', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'Digit4', key: '4' });
    press({ code: 'Digit4', key: '4', repeat: true });
    expect(down(container)).toEqual(['j']);
    release({ code: 'Digit4', key: '4' });
    press({ code: 'Backspace', key: 'Backspace' });
    expect(down(container)).toHaveLength(1);
    expect(keyWith(container, '!⟵')).toHaveClass('down');
    release({ code: 'Backspace', key: 'Backspace' });
    press({ code: 'Space', key: ' ' });
    expect(keys(container).filter((k) => k.classList.contains('down'))).toHaveLength(1);
    release({ code: 'Space', key: ' ' });
    expect(down(container)).toEqual([]);
  });

  it('Fokusverlust lässt nichts hängen', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} />);
    press({ code: 'Digit4', key: '4' });
    act(() => void fireEvent.blur(window));
    expect(down(container)).toEqual([]);
    release({ code: 'Digit4', key: '4' });
    expect(down(container)).toEqual([]);
  });

  it('auf der normalen Tastatur gilt weiter der Code, nicht das Zeichen', () => {
    const { container } = render(<Keyboard />);
    press({ code: 'Digit4', key: 'j' });
    expect(down(container).join('')).toContain('4');
    expect(down(container)).toHaveLength(1);
    release({ code: 'Digit4', key: 'j' });
    expect(down(container)).toEqual([]);
  });
});

describe('Keyboard: Zustand der Tastatur (Corne, ADR-0010)', () => {
  /** Zustand mit diesen Ebenen aktiv (1 Pfeile, 2 Zahlen, 3 Symbole, 4 Medien) */
  const on = (...layers: number[]): KeyboardState => layerState(layers);

  it('ein fehlender Zustand und `null` zeichnen dasselbe Bild; die normale Tastatur ignoriert einen Zustand', () => {
    // die IDs der Gehäuse-Verläufe sind je Bild eigene
    const drawn = (ui: React.ReactElement) => render(ui).container.innerHTML.replace(/_r_\w+?_/g, '');
    const plain = drawn(<Keyboard layout={KEYNIK_KEYBOARD} target="4" learned={new Set(['j', '4'])} />);
    expect(drawn(<Keyboard layout={KEYNIK_KEYBOARD} target="4" learned={new Set(['j', '4'])} state={null} />)).toBe(plain);
    const normal = drawn(<Keyboard target="a" />);
    expect(drawn(<Keyboard target="a" state={on(N)} />)).toBe(normal);
  });

  it('Zahlen gehalten: die Plätze zeigen Ziffern, die Haltetaste leuchtet ohne „halten“', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(N)} target="4" />);
    for (const d of '1234567890') expect(keyWith(container, d), d).toBeDefined();
    expect(keyWith(container, ':')).toBeDefined(); // eigene Taste auf dem Platz des ß
    expect(keyWith(container, 'j')).toBeUndefined();
    const hold = keyWith(container, 'Zahlen');
    expect(hold).toHaveClass('live-on', 'kb-name');
    // die gehaltene Taste liegt unter dem Finger: kein offenes Schloss („rastet ein“), obwohl auf dieser Ebene dort die Einrast-Taste liegt
    expect(hold?.querySelector('.kb-lock')).toBeNull();
    expect(container.querySelector('.kb-hold')).toBeNull();
    expect(keyWith(container, '4')).toHaveClass('target');
  });

  it('streng: ist das Ziel auf einer Ebene, die noch nicht aktiv ist, leuchten Haltetaste und Zielplatz, aber das Zeichen steht noch nicht da', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on()} target="4" />);
    expect(keyWith(container, '4')).toBeUndefined();
    expect(keyWith(container, 'j')).toHaveClass('target'); // der Zielplatz
    expect(keyWith(container, 'Zahlenhalten')).toHaveClass('target');
    expect(container.querySelectorAll('.kb-hold')).toHaveLength(1);
  });

  it('Symbole und eingerastete Zahlen zugleich: je Platz die oberste Ebene (höhere Nummer der Firmware), durchlässige Plätze von der anderen; beide Haltetasten leuchten', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(N, S)} />);
    expect(keyWith(container, '(')).toBeDefined();
    expect(keyWith(container, '@')).toBeDefined();
    expect(keyWith(container, '7') !== undefined).toBe(N > S); // die Ziffern sind nur zu sehen, wenn die Zahlen oben liegen
    expect(keyWith(container, 'Strg')).toBeDefined(); // wo beide durchlässig sind, gilt die Buchstaben-Ebene
    expect(container.querySelectorAll('.live-on')).toHaveLength(2);
  });

  it('Pfeile: Namen klein, Enter ist aus und leer; Medien: lange Namen', () => {
    const arrows = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(A)} />).container;
    expect(keyWith(arrows, '↑')).toHaveClass('kb-name');
    expect(keyWith(arrows, 'Programm')).toBeDefined();
    const enter = keys(arrows).filter((k) => k.classList.contains('off') && textOf(k) === '');
    expect(enter.length).toBeGreaterThan(0);
    const media = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(M)} />).container;
    expect(keyWith(media, 'Desktop←')).toBeDefined();
    expect(keyWith(media, 'F9')).toBeDefined();
  });

  it('mit Zustand kommt Shift aus der Meldung: Großbuchstaben, ! auf der Rücktaste; auf den Zahlen ändert Shift nichts; Tastendrücke ändern das Bild nicht', () => {
    const shifted = (mods: number, ...layers: number[]) => render(<Keyboard layout={KEYNIK_KEYBOARD} state={{ ...on(...layers), mods }} />).container;
    const letters = shifted(0b10);
    expect(keyWith(letters, 'J')).toBeDefined();
    expect(keyWith(letters, '!')).toBeDefined();
    expect(keyWith(shifted(0b10_0000), 'J')).toBeDefined(); // rechts
    expect(keyWith(shifted(0b101), 'j')).toBeDefined(); // Strg und Alt sind kein Shift
    const numbers = shifted(0b10, N);
    expect(keyWith(numbers, '4')).toBeDefined();
    expect(keyWith(numbers, '$')).toBeUndefined();
    // ein Shift-Tastendruck ohne Meldung ändert nichts
    const quiet = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on()} />).container;
    press({ code: 'ShiftLeft', key: 'Shift' });
    expect(keyWith(quiet, 'j')).toBeDefined();
    expect(keyWith(quiet, 'J')).toBeUndefined();
    release({ code: 'ShiftLeft', key: 'Shift' });
  });

  it('Shift aus der Meldung gilt gehalten wie gemerkt (One Shot); ein Zustand ohne Shift lässt die Kleinbuchstaben', () => {
    const remembered = render(<Keyboard layout={KEYNIK_KEYBOARD} state={{ ...on(), oneshotMods: 0b10 }} />).container;
    expect(keyWith(remembered, 'J')).toBeDefined();
    const held = render(<Keyboard layout={KEYNIK_KEYBOARD} state={{ ...on(), mods: 0b10 }} />).container;
    expect(keyWith(held, 'J')).toBeDefined();
    expect(keyWith(render(<Keyboard layout={KEYNIK_KEYBOARD} state={on()} />).container, 'j')).toBeDefined();
  });

  it('eingerastete Ebene: die Haltetaste trägt ein Schloss, eine nur gehaltene nicht; eine eingerastete Ebene beschriftet wie eine gehaltene', () => {
    const marks = (state: KeyboardState) => render(<Keyboard layout={KEYNIK_KEYBOARD} state={state} />).container.querySelectorAll('.kb-lock');
    const locked = render(<Keyboard layout={KEYNIK_KEYBOARD} state={layerState([], [N])} />).container;
    expect(locked.querySelectorAll('.kb-lock')).toHaveLength(1);
    expect(keyWith(locked, 'Zahlen')?.querySelector('.kb-lock')).toHaveAttribute('aria-label', 'eingerastet');
    expect(keyWith(locked, 'Zahlen')).toHaveClass('live-on');
    // das offene Schloss („rastet ein“) trägt jede Taste, die einrastet, solange sie nicht eingerastet ist; geschlossen nur die der eingerasteten Ebene
    const closed = (state: KeyboardState) => render(<Keyboard layout={KEYNIK_KEYBOARD} state={state} />).container.querySelectorAll('.kb-lock:not(.weak)');
    expect(closed(layerState([N]))).toHaveLength(0); // nur gehalten
    expect(closed(layerState())).toHaveLength(0);
    expect(marks(layerState())).toHaveLength(0); // in Ruhe stehen die Einrast-Tasten der Ebenen nicht im Bild (nur Haltetasten)
    expect(closed(layerState([], [A]))).toHaveLength(1); // Pfeile
    expect(closed(layerState([S], [N]))).toHaveLength(1); // Symbole gehalten, Zahlen eingerastet: nur eines
    expect(keyWith(locked, '4')).toBeDefined();
  });

  it('Gelernt und Ring folgen dem gezeigten Zeichen', () => {
    const state = on(N);
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} state={state} learned={new Set(['j', '5'])} rings={{ '5': sealOf('5', keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C) }} />);
    expect(keyWith(container, '5')).toHaveClass('learned', 'ringed');
    expect(keyWith(container, '4')).toHaveClass('off');
    // mit Shift bleibt ein Großbuchstabe an einem gelernten Buchstaben gelernt
    const letters = render(<Keyboard layout={KEYNIK_KEYBOARD} state={{ ...on(), oneshotMods: 0b10 }} learned={new Set(['j'])} />).container;
    expect(keyWith(letters, 'J')).toHaveClass('learned');
    expect(keyWith(letters, 'K')).toHaveClass('off');
  });

  it('die Taste hat die Farbe des Fingers ihres Platzes, auch wo sonst eine Taste ohne Zeichen steht', () => {
    const { container } = render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(S)} />);
    const caret = keyWith(container, '^'); // auf dem Platz von Tab
    expect(caret.getAttribute('style')).toContain('--finger: var(--f-pinky)');
    expect(caret).not.toHaveClass('deco');
  });

  it('die Hubbel bleiben auf F und J, was die Tasten auf der Ebene auch zeigen (Zeichen, Name, nichts), mit und ohne Verbindung', () => {
    const bumps = (container: HTMLElement) => keys(container).flatMap((k, i) => (k.classList.contains('bump') ? [i] : []));
    const rest = bumps(render(<Keyboard layout={KEYNIK_KEYBOARD} />).container);
    expect(rest).toHaveLength(2);
    for (const { number } of Object.values(LAYERS)) {
      expect(bumps(render(<Keyboard layout={KEYNIK_KEYBOARD} state={layerState([number])} />).container), String(number)).toEqual(rest);
    }
    const held = Object.values(buildKeynik(KEYNIK).layers);
    expect(held.length).toBeGreaterThan(0);
    for (const { code } of held) {
      expect(bumps(render(<Keyboard layout={KEYNIK_KEYBOARD} layer={code} />).container), code).toEqual(rest);
    }
  });

  it('alle 46 Plätze bleiben, in jedem Zustand', () => {
    for (const layers of [[], [A], [N], [S], [M], [N, S]]) expect(keys(render(<Keyboard layout={KEYNIK_KEYBOARD} state={on(...layers)} />).container)).toHaveLength(46);
  });
});

describe('Keyboard: Platzhalter', () => {
  const slotOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.kb-slot');

  it('das Bild liegt immer in einem Platzhalter', () => {
    const { container } = render(<Keyboard />);
    expect(slotOf(container)).not.toBeNull();
    expect(slotOf(container)!.querySelector('.keyboard')).not.toBeNull();
    expect(slotOf(render(<Keyboard layout={KEYNIK_KEYBOARD} />).container)!.querySelector('.keyboard')).not.toBeNull();
  });

  it('der Platzhalter trägt Spalten und Reihen aus den Daten: normale Form 15 × 5, die Corne die Maße ihrer Form', () => {
    const normal = slotOf(render(<Keyboard />).container)!;
    expect(normal.style.getPropertyValue('--kb-cols')).toBe('15');
    expect(normal.style.getPropertyValue('--kb-rows')).toBe('5');
    expect(normal).not.toHaveClass('free');
    const corne = slotOf(render(<Keyboard layout={KEYNIK_KEYBOARD} />).container)!;
    const shape = KEYNIK_KEYBOARD.shape!;
    expect(Number(corne.style.getPropertyValue('--kb-cols'))).toBeCloseTo(shape.width / 0.93, 2);
    expect(Number(corne.style.getPropertyValue('--kb-rows'))).toBeCloseTo(shape.height / 0.93, 2);
    expect(corne).toHaveClass('free');
  });

  it('small gilt im Platzhalter (kleinere Höchstgröße)', () => {
    expect(slotOf(render(<Keyboard small />).container)).toHaveClass('small');
    expect(slotOf(render(<Keyboard />).container)).not.toHaveClass('small');
  });
});

describe('Keyboard: Gehäuse und Treffer', () => {
  it('jede Form hat ihr Gehäuse hinter den Tasten; der Rahmen steht in der normalen Form im Bild, in der freien bei den Tasten', () => {
    for (const layout of ALL_KEYBOARD_LAYOUTS) {
      const { container, unmount } = render(<Keyboard layout={layout} />);
      expect(container.querySelector(layout.shape ? '.kb-free > svg.kb-case' : '.keyboard > svg.kb-case'), layout.id).not.toBeNull();
      expect(container.querySelectorAll('.kb-case use')).toHaveLength(6);
      unmount();
    }
  });

  const lampsOf = (c: HTMLElement) => [...c.querySelectorAll('.kb-lamp')].map((l) => l.classList.contains('on'));
  const power = (c: HTMLElement) => c.querySelector<SVGElement>('.kb-case')!.style.getPropertyValue('--kb-power');

  it('ohne `lamps` hat das Gehäuse keine Lampen, keinen Schein und kein laufendes Licht', () => {
    for (const layout of ALL_KEYBOARD_LAYOUTS) {
      const { container, unmount } = render(<Keyboard layout={layout} />);
      expect(container.querySelectorAll('.kb-lamp, .kb-case-aura, .kb-case-run, mask'), layout.id).toHaveLength(0);
      unmount();
    }
  });

  it('mit `lamps` leuchten so viele der drei Lampen, und die Kante wird mit jeder heller', () => {
    for (const layout of ALL_KEYBOARD_LAYOUTS) {
      const { container, rerender, unmount } = render(<Keyboard layout={layout} lamps={0} />);
      expect(lampsOf(container), layout.id).toEqual([false, false, false]);
      expect(power(container)).toBe('0');
      for (const [lamps, on, bright] of [[1, [true, false, false], '0.3'], [2, [true, true, false], '0.6'], [3, [true, true, true], '1']] as const) {
        rerender(<Keyboard layout={layout} lamps={lamps} />);
        expect(lampsOf(container)).toEqual(on);
        expect(power(container)).toBe(bright);
      }
      unmount();
    }
  });

  it('ein Licht läuft nur, wenn eine Lampe angeht, und bei jeder neuen von vorn', () => {
    const run = (c: HTMLElement) => c.querySelector('.kb-case-run');
    const { container, rerender } = render(<Keyboard lamps={1} />);
    expect(run(container)).toBeNull(); // schon beim Erscheinen an: kein Licht
    rerender(<Keyboard lamps={2} />);
    const first = run(container);
    expect(first).not.toBeNull();
    rerender(<Keyboard lamps={1} />);
    expect(run(container)).toBe(first); // eine Lampe weniger startet nichts
    rerender(<Keyboard lamps={2} />);
    expect(run(container)).not.toBeNull();
    expect(run(container)).not.toBe(first);
  });

  it('mehrere Bilder auf einer Seite haben keine doppelten IDs, und jede Schicht verweist auf den eigenen Umriss', () => {
    const { container } = render(
      <>
        <Keyboard />
        <Keyboard />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const svg of container.querySelectorAll('svg.kb-case')) {
      for (const use of svg.querySelectorAll('use')) expect(svg.querySelector(`[id="${use.getAttribute('href')!.slice(1)}"]`)).not.toBeNull();
    }
  });

  it('Siegel-Ring und Treffer zugleich: die Taste trägt beides, das Treffer-Element gehört nur zum letzten Anschlag', () => {
    const seal = sealOf('f', keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
    const { container } = render(<Keyboard rings={{ f: seal }} press={{ ch: 'f', ok: true, n: 1 }} />);
    const key = keyWith(container, 'f');
    expect(key).toHaveClass('ringed', 'hit');
    expect(key.querySelector('.kb-flash')).not.toBeNull();
    expect(container.querySelectorAll('.kb-flash')).toHaveLength(1);
  });
});
