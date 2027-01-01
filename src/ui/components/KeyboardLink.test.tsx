import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { keepConnected } from '../../app/keyboardLink.ts';
import type { LinkEnv } from '../../app/ports.ts';
import { createGameStore } from '../../app/store.ts';
import type { KeyboardDevice, KeyboardTransport } from '../../domain/keyboardState.ts';
import { startTyping } from '../../domain/typing.ts';
import { memoryRepository } from '../../platform/memoryRepository.ts';
import { fixedEnv, profile, soundRecorder } from '../../test/factories.ts';
import { fakeTransport } from '../../test/keyboard.ts';
import { GameProvider } from '../app/GameProvider.tsx';
import { TypingPanel } from './TypingPanel.tsx';

/** Zeit, die nie abläuft: hier zählt nur, was der Klick bewirkt */
const STILL: LinkEnv = { every: () => () => undefined, after: () => () => undefined, hidden: () => false, onVisibility: () => () => undefined };

async function setup(opts: { keyboard?: 'corne' | 'standard'; supported?: boolean; blind?: boolean; found?: KeyboardTransport | null; granted?: KeyboardTransport | null; env?: LinkEnv } = {}) {
  const base = profile({ keyboard: opts.keyboard ?? 'corne' });
  const store = createGameStore({ repo: memoryRepository([{ ...base, settings: { ...base.settings, blind: opts.blind ?? false } }]), sound: soundRecorder(), env: fixedEnv() });
  await store.getState().init();
  store.getState().selectProfile('p1');
  const request = vi.fn(async () => opts.granted ?? null);
  const device: KeyboardDevice = { supported: opts.supported ?? true, find: async () => opts.found ?? null, request };
  keepConnected(store, device, opts.env ?? STILL);
  const view = render(
    <GameProvider store={store}>
      <TypingPanel typing={startTyping('jjj')} learned={new Set(['j'])} press={null} streak={0} showKeyboard={!opts.blind} />
    </GameProvider>,
  );
  await act(async () => undefined);
  return { store, request, view };
}

describe('KeyboardLink: in der freien Ecke des Tastaturbilds (ADR-0010)', () => {
  it('ohne WebHID, mit der normalen Tastatur und im Blindflug ist nichts zu sehen', async () => {
    for (const opts of [{ supported: false }, { keyboard: 'standard' as const }, { blind: true }]) {
      const { view } = await setup(opts);
      expect(view.container.querySelector('.keyboard-link'), JSON.stringify(opts)).toBeNull();
      view.unmount();
    }
  });

  it('steht in der Ecke des Bildes, aber nicht in dem Teil, der für Vorleseprogramme verborgen ist', async () => {
    const { view } = await setup();
    const link = view.container.querySelector('.kb-slot > .kb-corner > .keyboard-link');
    expect(link).not.toBeNull();
    expect(link!.closest('[aria-hidden]')).toBeNull();
  });

  it('der Browser wird nur vom Klick auf „Tastatur verbinden“ gefragt, nie vorher', async () => {
    const k = fakeTransport();
    const { store, request } = await setup({ granted: k.t });
    expect(screen.getByRole('button', { name: 'Tastatur verbinden' })).toBeTruthy();
    expect(screen.queryByText('Ebenen live')).toBeNull();
    // Zustandsänderungen, Neuzeichnen und der Lauf der Zeit fragen nicht
    act(() => store.getState().setKeyboardState(null));
    expect(request).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tastatur verbinden' })));
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Verbinde …')).toBeTruthy();
    await act(async () => k.ready());
    expect(screen.getByText(/Ebenen live/)).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('verbunden: „Ebenen live“ mit „Trennen“; Trennen bringt den Knopf zurück und fragt nie neu', async () => {
    const k = fakeTransport();
    const { store, request } = await setup({ found: k.t });
    await act(async () => k.ready());
    expect(screen.getByText(/Ebenen live/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tastatur verbinden' })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Trennen' })));
    expect(screen.getByRole('button', { name: 'Tastatur verbinden' })).toBeTruthy();
    expect(store.getState().current?.settings.keyboardDetached).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });

  it('eine Tastatur, die nicht antwortet: der Hinweis steht da, der Knopf bleibt', async () => {
    const waiting: (() => void)[] = [];
    const env: LinkEnv = { ...STILL, after: (_, fn) => (waiting.push(fn), () => undefined) };
    await setup({ found: fakeTransport().t, env });
    await act(async () => waiting.forEach((fn) => fn())); // die Wartezeit auf die Antwort ist um
    expect(screen.getByText('Meldet keine Ebenen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neu verbinden' })).toBeTruthy();
  });
});
