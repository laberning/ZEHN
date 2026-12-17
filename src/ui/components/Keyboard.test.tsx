import { act, fireEvent, render } from '@testing-library/react';
import { Profiler } from 'react';
import { describe, expect, it } from 'vitest';
import { keyStat } from '../../test/factories.ts';
import { UMLAUTE_GROSS } from '../../domain/keyboard.ts';
import { sealOf, type MasteryCriteria } from '../../domain/mastery.ts';
import { Keyboard } from './Keyboard.tsx';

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
  /** Taste mit diesem Grundzeichen (ohne Buchstaben-Label) */
  const keyOf = (container: HTMLElement, base: string) => [...container.querySelectorAll('.kb-key')].find((k) => k.querySelector('span:not(.kb-shift):not(.kb-check)')?.textContent === base)!;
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
  const keyOf = (container: HTMLElement, base: string) => [...container.querySelectorAll('.kb-key')].find((k) => k.querySelector('span:not(.kb-shift):not(.kb-check)')?.textContent === base)!;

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
  /** Taste mit diesem Code in der Reihe (Q: zweite Reihe, 7: erste Reihe): über ihre Beschriftung gefunden */
  const keyWith = (container: HTMLElement, text: string) => [...container.querySelectorAll('.kb-key')].find((k) => k.textContent?.replace('✓', '') === text)!;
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
  const press = (code: string) => act(() => void fireEvent.keyDown(window, { code }));
  const release = (code: string) => act(() => void fireEvent.keyUp(window, { code }));
  /** Text aller Zeichen-Tasten der Reihe, in Reihenfolge */
  const texts = (container: HTMLElement) => [...container.querySelectorAll('.kb-key:not(.deco)')].map((k) => k.textContent);
  const keyWith = (container: HTMLElement, text: string) => [...container.querySelectorAll('.kb-key')].find((k) => k.textContent?.replace('✓', '') === text)!;

  it('in Ruhe stehen Buchstaben klein da', () => {
    const { container } = render(<Keyboard />);
    expect(keyWith(container, 'a')).toBeDefined();
    expect(texts(container).join('')).not.toMatch(/[A-ZÄÖÜ]/);
  });

  it('Umschalt gehalten: jede Taste zeigt groß ihr Umschaltzeichen, losgelassen wieder das Grundzeichen', () => {
    const { container } = render(<Keyboard />);
    press('ShiftLeft');
    expect(keyWith(container, 'A')).toBeDefined();
    expect(keyWith(container, 'Ä')).toBeDefined();
    expect(keyWith(container, '!')).toBeDefined();
    expect(keyWith(container, '?')).toBeDefined();
    expect(container.querySelector('.kb-shift')).toBeNull();
    expect(container.textContent).not.toContain('@');
    release('ShiftLeft');
    expect(keyWith(container, 'a')).toBeDefined();
    expect(keyWith(container, '!1')).toBeDefined();
  });

  it('auch die Anzeige bleibt auf der Grundebene klein: Alt-Gr-Zeichen nur, wenn gelernt', () => {
    const { container } = render(<Keyboard learned={new Set(['q', '@'])} />);
    expect(container.querySelector('.kb-altgr')?.textContent).toBe('@');
    press('AltRight');
    expect(container.querySelector('.kb-altgr')).toBeNull();
    expect(keyWith(container, '€')).toBeDefined(); // auf der Ebene zeigt jede Taste ihr Zeichen, gelernt oder nicht
  });

  it('die rechte Umschalttaste wirkt genauso', () => {
    const { container } = render(<Keyboard />);
    press('ShiftRight');
    expect(keyWith(container, 'Q')).toBeDefined();
    release('ShiftRight');
    expect(keyWith(container, 'q')).toBeDefined();
  });

  it('Alt Gr gehalten: Tasten mit Alt-Gr-Zeichen zeigen es groß, alle anderen sind leer; Windows meldet dazu Strg links', () => {
    const { container } = render(<Keyboard />);
    press('ControlLeft');
    press('AltRight');
    expect(keyWith(container, '@')).toBeDefined();
    expect(keyWith(container, '€')).toBeDefined();
    expect(keyWith(container, '{')).toBeDefined();
    expect(texts(container).filter((t) => t)).toEqual(['²', '³', '{', '[', ']', '}', '\\', '@', '€', '~', '|', 'µ']);
    release('AltRight');
    release('ControlLeft');
    expect(keyWith(container, 'q')).toBeDefined();
  });

  it('Alt Gr und Umschalt zugleich: Alt Gr geht vor', () => {
    const { container } = render(<Keyboard />);
    press('ShiftLeft');
    press('AltRight');
    expect(keyWith(container, '@')).toBeDefined();
    release('AltRight');
    expect(keyWith(container, 'Q')).toBeDefined();
  });

  it('verlässt man das Fenster mit gehaltener Taste (Fokusverlust), bleibt nichts hängen', () => {
    const { container } = render(<Keyboard />);
    press('ShiftLeft');
    expect(keyWith(container, 'A')).toBeDefined();
    act(() => void fireEvent.blur(window));
    expect(keyWith(container, 'a')).toBeDefined();
    expect(container.querySelector('.kb-key.down')).toBeNull();
  });

  it('Siegelring, Ziel und Fingerfarbe bleiben bei gehaltener Umschalttaste stehen', () => {
    const seal = sealOf('q', keyStat({ samples: 12, accuracy: 0.5, avgMs: 3000 }), C);
    const { container } = render(<Keyboard target="q" rings={{ q: seal }} />);
    const before = [...container.querySelectorAll('.kb-key')].map((k) => [k.className.replace(' down', ''), (k as HTMLElement).style.cssText]);
    press('ShiftRight');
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
    press('ShiftLeft');
    expect(keyWith(container, '!')).toHaveClass('heat');
    expect(keyWith(container, 'Q')).toHaveClass('off'); // Großbuchstaben bleiben ohne Farbe
    release('ShiftLeft');
    press('AltRight');
    expect(keyWith(container, '@')).toHaveClass('heat');
    expect(keyWith(container, '€')).toHaveClass('measuring');
    expect(keyWith(container, '')).toBeDefined();
    release('AltRight');
    expect(keyWith(container, 'q')).toHaveClass('heat');
  });

  it('eine lange gehaltene Taste (Wiederholung) löst kein Neuzeichnen aus', () => {
    let commits = 0;
    render(
      <Profiler id="kb" onRender={() => commits++}>
        <Keyboard />
      </Profiler>,
    );
    press('ShiftLeft');
    press('ShiftLeft'); // React darf einmal mehr prüfen, ob sich etwas ändert; danach nichts mehr
    const after = commits;
    for (let i = 0; i < 20; i++) press('ShiftLeft');
    expect(commits).toBe(after);
    release('KeyX'); // Loslassen einer nicht gehaltenen Taste zeichnet ebenfalls nichts neu
    expect(commits).toBe(after);
  });
});
