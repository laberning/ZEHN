import { describe, expect, it } from 'vitest';
import { SHIFT_BITS, layerActive, layerLocked, sameState, shiftActive } from './keyboardState.ts';
import { layerState } from '../test/keyboard.ts';

describe('Hilfen für den Zustand', () => {
  it('layerActive: gehaltene und eingerastete Ebenen und die Grundebene', () => {
    const state = layerState([2], [4]);
    expect([0, 1, 2, 3, 4].map((n) => layerActive(state, n))).toEqual([true, false, true, false, true]);
  });
  it('layerLocked: nur eingerastete Ebenen; eine gehaltene nicht, die Grundebene nicht', () => {
    const state = layerState([2], [4]);
    expect([0, 1, 2, 3, 4].map((n) => layerLocked(state, n))).toEqual([false, false, false, false, true]);
  });
  it('shiftActive: Shift gehalten oder gemerkt, links (Bit 1) oder rechts (Bit 5); Strg, Alt und Win zählen nicht', () => {
    expect(shiftActive(layerState([], [], { mods: 0b10 }))).toBe(true);
    expect(shiftActive(layerState([], [], { mods: 0b10_0000 }))).toBe(true);
    expect(shiftActive(layerState([], [], { oneshotMods: 0b10 }))).toBe(true);
    expect(shiftActive(layerState([], [], { oneshotMods: 0b10_0000 }))).toBe(true);
    expect(shiftActive(layerState([], [], { mods: 0b0101, oneshotMods: 0b1000 }))).toBe(false);
    expect(shiftActive(layerState())).toBe(false);
    expect(SHIFT_BITS).toBe(0x22);
  });
  it('sameState: gleiche Werte sind gleich, jedes Feld zählt, null ist nur null gleich', () => {
    expect(sameState(layerState([2]), layerState([2]))).toBe(true);
    expect(sameState(null, null)).toBe(true);
    expect(sameState(layerState(), null)).toBe(false);
    expect(sameState(null, layerState())).toBe(false);
    for (const change of [{ topLayer: 1 }, { mods: 1 }, { oneshotMods: 1 }, { layers: 4 }, { lockedLayers: 4 }, { defaultLayers: 2 }]) {
      expect(sameState(layerState(), layerState([], [], change))).toBe(false);
    }
  });
});
