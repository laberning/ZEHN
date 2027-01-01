import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserLinkEnv } from './linkEnv.ts';

afterEach(() => vi.useRealTimers());

describe('browserLinkEnv', () => {
  it('every ruft regelmäßig, bis es aufhört; after einmal, bis es abbricht', () => {
    vi.useFakeTimers();
    const every = vi.fn();
    const after = vi.fn();
    const stopEvery = browserLinkEnv.every(5000, every);
    browserLinkEnv.after(3000, after);
    const cancelled = vi.fn();
    browserLinkEnv.after(3000, cancelled)();
    vi.advanceTimersByTime(10_000);
    expect(every).toHaveBeenCalledTimes(2);
    expect(after).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
    stopEvery();
    vi.advanceTimersByTime(10_000);
    expect(every).toHaveBeenCalledTimes(2);
  });

  it('meldet den Wechsel der Sichtbarkeit und liest, ob die Seite im Hintergrund ist', () => {
    const fn = vi.fn();
    const stop = browserLinkEnv.onVisibility(fn);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(browserLinkEnv.hidden()).toBe(document.hidden);
    stop();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
