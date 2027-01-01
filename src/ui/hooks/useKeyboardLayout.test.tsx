import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { builtFor } from '../../domain/keynikBoard.ts';
import { STANDARD } from '../../domain/keyboard.ts';
import { profile } from '../../test/factories.ts';
import { DEFAULT_IDENTITY, KEYNIK_KEYBOARD } from '../../test/keyboard.ts';
import { renderApp } from '../../test/renderApp.tsx';
import { useKeyboardLayout } from './useKeyboardLayout.ts';

describe('useKeyboardLayout', () => {
  it('im Spiel gilt die Tastatur des ausgewählten Profils, normal oder Corne', async () => {
    let seen = '';
    const Probe = () => ((seen = useKeyboardLayout().id), null);
    const normal = await renderApp(<Probe />, { profiles: [profile()], select: 'p1' });
    expect(seen).toBe(STANDARD.id);
    normal.unmount();
    await renderApp(<Probe />, { profiles: [profile({ keyboard: 'corne' })], select: 'p1' });
    expect(seen).toBe(KEYNIK_KEYBOARD.id);
  });

  it('wechselt der Agent, wechselt die Tastatur', async () => {
    let seen = '';
    const Probe = () => ((seen = useKeyboardLayout().id), null);
    const app = await renderApp(<Probe />, { profiles: [profile(), profile({ id: 'c', keyboard: 'corne' })], select: 'p1' });
    expect(seen).toBe('standard');
    app.store.getState().selectProfile('c');
    await app.wait(0);
    expect(seen).toBe('corne');
  });

  it('die Corne meldet sich mit ihrer Kennzahl aus: eine bekannte und eine unbekannte wählen beide die Belegung des Registers', async () => {
    let seen: unknown;
    const Probe = () => ((seen = useKeyboardLayout()), null);
    const app = await renderApp(<Probe />, { profiles: [profile({ keyboard: 'corne' })], select: 'p1' });
    expect(seen).toBe(KEYNIK_KEYBOARD);
    const known = { ...DEFAULT_IDENTITY };
    app.store.getState().setKeyboardIdentity(known);
    await app.wait(0);
    expect(seen).toBe(builtFor(known).layout);
    app.store.getState().setKeyboardIdentity({ ...known, hash: known.hash + 1 });
    await app.wait(0);
    expect(seen).toBe(KEYNIK_KEYBOARD); // unbekannte Kennzahl: wie ohne Ausweis
  });

  it('ohne Spiel (einzelne Komponenten) gilt die normale Tastatur', () => {
    const { result } = renderHook(() => useKeyboardLayout());
    expect(result.current).toBe(STANDARD);
  });

  it('im Spiel ohne ausgewähltes Profil ist es ein Fehler, kein stiller Vorgabewert', async () => {
    const Probe = () => (useKeyboardLayout(), null);
    await expect(renderApp(<Probe />, { profiles: [profile()] })).rejects.toThrow('Kein Profil ausgewählt');
  });
});
