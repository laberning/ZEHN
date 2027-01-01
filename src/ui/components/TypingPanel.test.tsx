import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createGameStore } from '../../app/store.ts';
import { startTyping } from '../../domain/typing.ts';
import { memoryRepository } from '../../platform/memoryRepository.ts';
import { fixedEnv, profile, soundRecorder } from '../../test/factories.ts';
import { layerState, LAYERS } from '../../test/keyboard.ts';
import { GameProvider } from '../app/GameProvider.tsx';
import { TypingPanel } from './TypingPanel.tsx';

async function shown(keyboard: 'corne' | 'standard') {
  const store = createGameStore({ repo: memoryRepository([profile({ keyboard })]), sound: soundRecorder(), env: fixedEnv() });
  await store.getState().init();
  store.getState().selectProfile('p1');
  const view = render(
    <GameProvider store={store}>
      <TypingPanel typing={startTyping('jjj')} learned={new Set(['j', '4'])} press={null} />
    </GameProvider>,
  );
  const keys = () => [...view.container.querySelectorAll('.kb-key')].map((k) => k.textContent);
  return { store, keys };
}

describe('TypingPanel: Zustand der Tastatur im Übungsbild', () => {
  it('die Corne zeigt, was die Tasten gerade schreiben, sobald der Store einen Zustand hat; ohne Zustand bleibt es beim alten Bild', async () => {
    const { store, keys } = await shown('corne');
    expect(keys()).toContain('j');
    expect(keys()).not.toContain('4');
    act(() => store.getState().setKeyboardState(layerState([LAYERS.numbers.number])));
    expect(keys()).toContain('4');
    expect(keys()).not.toContain('j');
    act(() => store.getState().setKeyboardState(null)); // Verbindung weg: wieder wie vorher
    expect(keys()).toContain('j');
  });

  it('die normale Tastatur ändert sich durch einen Zustand nicht', async () => {
    const { store, keys } = await shown('standard');
    const before = keys();
    act(() => store.getState().setKeyboardState(layerState([LAYERS.numbers.number])));
    expect(keys()).toEqual(before);
  });
});
