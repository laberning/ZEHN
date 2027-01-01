// Maße des Monitors: happy-dom kennt kein Layout; Höhen und Textlänge werden hier vorgegeben.

import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { monitorSizes, useMonitorFloor } from './useMonitorFloor.ts';

/** Höhe eines Kindes des Monitors (ohne den Text) */
const heights: Record<string, number> = { head: 20, warn: 24, hint: 24, probe: 24 };
/** Höhe des ganzen Textes im Textfeld */
let textHeight = 400;

function Probe({ warn }: { warn: boolean }) {
  const ref = useMonitorFloor();
  return (
    <div ref={ref} data-testid="monitor" style={{ padding: '10px 16px 8px', border: '3px solid #000', display: 'flex', flexDirection: 'column', rowGap: '8px' }}>
      <div data-h="head">Kopf</div>
      {warn && (
        <p data-h="warn" role="alert">
          Hinweis
        </p>
      )}
      <div className="text" style={{ minHeight: '90px', padding: '5px 0' }}>
        <div className="text-scroll" style={{ lineHeight: '40px' }}>
          Text
        </div>
      </div>
      <p data-h="hint">Hinweiszeile</p>
      <p data-h="probe" className="warn-probe" aria-hidden="true">
        Maß
      </p>
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  heights.hint = 24;
  heights.warn = 24;
  heights.probe = 24;
});

function mockHeights(text = 400) {
  textHeight = text;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { height: heights[this.dataset.h ?? ''] ?? 0 } as DOMRect;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => textHeight);
}

// Zeilenhöhe 40 px, Textfeld 5 + 5 px Innenabstand, Mindesthöhe zwei Zeilen (90 px); ohne Text und Hinweise: Kopf 20 + Hinweiszeile 24, zwei Abstände
// zu 8, Innenabstand 10 + 8, Rand 3 + 3
const chrome = 44 + 16 + 18 + 6;

describe('monitorSizes', () => {
  it('Boden: alles außer dem Text plus drei Zeilen Text (das Maß des Hinweises zählt nicht mit); Höchsthöhe: der ganze Text', () => {
    mockHeights();
    const { getByTestId } = render(<Probe warn={false} />);
    expect(monitorSizes(getByTestId('monitor'))).toEqual({ floor: chrome + 3 * 40 + 10, full: chrome + 410 });
  });

  it('ist ein einzeiliger Hinweis höher als eine Zeile Text, hält der Boden seinen Platz frei: Kommt er, bleibt der Boden', () => {
    heights.probe = 48;
    heights.warn = 48;
    mockHeights();
    const { getByTestId, rerender } = render(<Probe warn={false} />);
    const without = monitorSizes(getByTestId('monitor'));
    expect(without.floor).toBe(chrome + 2 * 40 + 10 + 48 + 8);
    rerender(<Probe warn />);
    expect(monitorSizes(getByTestId('monitor')).floor).toBe(without.floor);
  });

  it('ein kurzer Text braucht nur seine Höhe, nie weniger als die Mindesthöhe des Feldes', () => {
    mockHeights(30);
    const { getByTestId } = render(<Probe warn={false} />);
    expect(monitorSizes(getByTestId('monitor'))).toEqual({ floor: chrome + 90, full: chrome + 90 });
  });

  it('ein einzeiliger Hinweis nimmt seinen Platz aus den drei Zeilen: Der Boden bleibt (das Tastaturbild springt nicht), die Höchsthöhe wächst', () => {
    mockHeights();
    const { getByTestId, rerender } = render(<Probe warn={false} />);
    const without = monitorSizes(getByTestId('monitor'));
    rerender(<Probe warn />);
    const withWarn = monitorSizes(getByTestId('monitor'));
    expect(withWarn.floor).toBe(without.floor);
    expect(withWarn.full).toBe(without.full + 24 + 8);
  });

  it('ein höherer Hinweis (zwei Zeilen) hebt den Boden: Es bleiben zwei Zeilen Text', () => {
    heights.warn = 48;
    mockHeights();
    const { getByTestId } = render(<Probe warn />);
    expect(monitorSizes(getByTestId('monitor')).floor).toBe(chrome + 2 * 40 + 10 + 48 + 8);
  });

  it('bei einem kurzen Text kommt ein Hinweis zu seiner Höhe dazu', () => {
    mockHeights(30);
    const { getByTestId } = render(<Probe warn />);
    expect(monitorSizes(getByTestId('monitor'))).toEqual({ floor: chrome + 90 + 32, full: chrome + 90 + 32 });
  });
});

describe('useMonitorFloor', () => {
  it('setzt Basis und Boden (schrumpft nicht, wächst bei Platz) und die Höchsthöhe und führt sie nach, wenn ein Hinweis kommt', () => {
    mockHeights();
    const { getByTestId, rerender } = render(<Probe warn={false} />);
    const monitor = getByTestId('monitor');
    expect(monitor.style.minHeight).toBe('214px');
    expect(monitor.style.maxHeight).toBe('494px');
    expect(monitor.style.flex).toBe('1 0 214px');
    rerender(<Probe warn />);
    expect(monitor.style.minHeight, 'einzeiliger Hinweis: Boden bleibt').toBe('214px');
    expect(monitor.style.maxHeight).toBe('526px');
  });

  it('beobachtet die Größe mit einem einzigen ResizeObserver, misst nach einer Größenänderung im nächsten Bild neu und trennt ihn beim Abbau', () => {
    mockHeights();
    const observe = vi.fn();
    const disconnect = vi.fn();
    let resized: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resized = cb;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const { getByTestId, rerender, unmount } = render(<Probe warn={false} />);
    rerender(<Probe warn />);
    rerender(<Probe warn={false} />);
    expect(observe).toHaveBeenCalledTimes(1);
    // breiter oder schmaler: der Hinweis unter dem Text bricht anders um; gesetzt wird erst im nächsten Bild, nicht im Rückruf
    const monitor = getByTestId('monitor');
    heights.hint = 48;
    resized();
    expect(monitor.style.minHeight).toBe('214px');
    frames.forEach((cb) => cb(0));
    expect(monitor.style.minHeight).toBe('238px');
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
