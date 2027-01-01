import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createGameStore } from '../../app/store.ts';
import { LAMP_SCENE } from '../../domain/streak.ts';
import { startTyping } from '../../domain/typing.ts';
import { memoryRepository } from '../../platform/memoryRepository.ts';
import { fixedEnv, profile, soundRecorder, storyLog } from '../../test/factories.ts';
import { layerState, LAYERS } from '../../test/keyboard.ts';
import { GameProvider } from '../app/GameProvider.tsx';
import { TypingPanel } from './TypingPanel.tsx';

async function shown(keyboard: 'corne' | 'standard') {
  const store = createGameStore({ repo: memoryRepository([profile({ keyboard })]), sound: soundRecorder(), env: fixedEnv() });
  await store.getState().init();
  store.getState().selectProfile('p1');
  const view = render(
    <GameProvider store={store}>
      <TypingPanel typing={startTyping('jjj')} learned={new Set(['j', '4'])} press={null} streak={0} />
    </GameProvider>,
  );
  const keys = () => [...view.container.querySelectorAll('.kb-key')].map((k) => k.textContent);
  return { store, keys };
}

/** Das Übungsbild mit dieser Serie; `explained`: Krümels Szene steht im Funk */
async function withStreak(opts: { explained?: boolean; keyboard?: 'corne' | 'standard' } = {}) {
  const sound = soundRecorder();
  const story = storyLog(opts.explained === false ? [] : [LAMP_SCENE]);
  const store = createGameStore({ repo: memoryRepository([profile({ keyboard: opts.keyboard ?? 'standard', story })]), sound, env: fixedEnv() });
  await store.getState().init();
  store.getState().selectProfile('p1');
  const panel = (streak: number, showKeyboard = true) => (
    <GameProvider store={store}>
      <TypingPanel typing={startTyping('jjj')} learned={new Set(['j'])} press={null} streak={streak} showKeyboard={showKeyboard} />
    </GameProvider>
  );
  const view = render(panel(0));
  sound.played.length = 0;
  return {
    sound,
    on: () => view.container.querySelectorAll('.kb-lamp.on').length,
    all: () => view.container.querySelectorAll('.kb-lamp').length,
    type: (streak: number, showKeyboard?: boolean) => view.rerender(panel(streak, showKeyboard)),
  };
}

describe('TypingPanel: Krümels Lampen', () => {
  it('klassisch und Corne: drei Lampen, die nach der Serie angehen; nur das Angehen klingt', async () => {
    for (const keyboard of ['standard', 'corne'] as const) {
      const p = await withStreak({ keyboard });
      expect(p.all()).toBe(3);
      for (const streak of [9, 10, 11, 25, 50]) p.type(streak);
      expect(p.on()).toBe(3);
      expect(p.sound.played).toEqual(['lamp1', 'lamp2', 'lamp3']);
      p.type(25); // Fehler
      expect(p.on()).toBe(2);
      expect(p.sound.played).toHaveLength(3);
    }
  });

  it('vor Krümels Szene hat das Gehäuse keine Lampen, und nichts klingt', async () => {
    const p = await withStreak({ explained: false });
    p.type(50);
    expect(p.all()).toBe(0);
    expect(p.sound.played).toEqual([]);
  });

  it('Blindflug: weder Lampen noch Lampenton; was beim Zurückkommen schon leuchtet, klingt nicht', async () => {
    const p = await withStreak();
    p.type(10, false);
    p.type(25, false);
    expect(p.all()).toBe(0);
    expect(p.sound.played).toEqual([]);
    p.type(25);
    expect(p.on()).toBe(2);
    expect(p.sound.played).toEqual([]);
  });
});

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
