// Esc mit Rückfrage: alle Zweige des Hooks an einer Stelle (Übung und Spielhalle prüfen das Verhalten auf ihren Bildschirmen).

import { act, fireEvent, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameStore } from '../../app/store.ts';
import { memoryRepository } from '../../platform/memoryRepository.ts';
import { clockEnv, soundRecorder } from '../../test/factories.ts';
import { GameProvider } from '../app/GameProvider.tsx';
import { KEY_GRACE_MS } from './useKey.ts';
import { ESC_CONFIRM_MS, useGuardedEscape } from './useGuardedEscape.ts';

function setup(armed: boolean, onLeave: (() => void) | null = vi.fn()) {
  const store = createGameStore({ repo: memoryRepository([]), sound: soundRecorder(), env: clockEnv() });
  const wrapper = ({ children }: { children: ReactNode }) => <GameProvider store={store}>{children}</GameProvider>;
  const hook = renderHook((props: { armed: boolean }) => useGuardedEscape(props.armed, onLeave), { wrapper, initialProps: { armed } });
  act(() => void vi.advanceTimersByTime(KEY_GRACE_MS + 1)); // Sperrzeit von useKey nach dem Aktivwerden
  return { ...hook, onLeave };
}

const key = (k: string, repeat = false) => act(() => void fireEvent.keyDown(window, { key: k, repeat }));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useGuardedEscape', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }));
  afterEach(() => vi.useRealTimers());

  it('nicht scharf: Esc verlässt sofort, keine Rückfrage', () => {
    const { result, onLeave } = setup(false);
    key('Escape');
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('scharf: erstes Esc fragt nach, zweites binnen der Frist verlässt', () => {
    const { result, onLeave } = setup(true);
    key('Escape');
    expect(result.current).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
    wait(ESC_CONFIRM_MS - 100);
    key('Escape');
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('Ablauf der Frist, andere Taste und gehaltenes Esc; Umschalttasten lassen die Rückfrage stehen', () => {
    const { result, onLeave } = setup(true);
    key('Escape');
    wait(ESC_CONFIRM_MS);
    expect(result.current).toBe(false);
    key('Escape');
    key('Shift');
    key('AltGraph');
    key('Escape', true);
    expect(result.current).toBe(true);
    key('a');
    expect(result.current).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('endet die Runde zwischen den Drücken, folgt das zweite Esc der neuen Regel; ein neues Spiel fragt von vorn', () => {
    const { result, rerender, onLeave } = setup(true);
    key('Escape');
    rerender({ armed: false });
    expect(result.current).toBe(false);
    rerender({ armed: true }); // neues Spiel per Klick, noch innerhalb der Frist
    expect(result.current).toBe(false);
    key('Escape');
    expect(onLeave).not.toHaveBeenCalled();
    rerender({ armed: false });
    key('Escape');
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('ohne Ziel tut Esc nichts', () => {
    const { result } = setup(true, null);
    key('Escape');
    expect(result.current).toBe(false);
  });
});
