// Bau und Bild mit abgewandelten Daten der Standardbelegung (`src/test/keynikVariants.ts`): Der Code nimmt weder 46 Tasten noch drei Reihen an, und Griffe, die das
// Spiel nicht kennt, lehnt er ab, statt sie falsch zu lehren.

import { describe, expect, it } from 'vitest';
import { KEYNIK, LAYERS, layerState } from '../test/keyboard.ts';
import { CHAINED, LOCK_TOKEN, WITH_ROW } from '../test/keynikVariants.ts';
import { buildKeynik } from './keynikBoard.ts';
import { baseLayerOf } from './keynikData.ts';
import { sentenceName } from './keynikLabels.ts';
import { gripProblem, isUsable, lockableLayers } from './keynikRules.ts';
import { stateLabels } from './keynikState.ts';

describe('eine Reihe mehr', () => {
  const count = WITH_ROW.keyboard.keys.length;
  const built = buildKeynik(WITH_ROW);

  it('jede Taste hat einen eigenen Platz; das Bild nimmt die Maße der Daten', () => {
    expect(count).toBeGreaterThan(KEYNIK.keyboard.keys.length);
    expect(new Set(built.places.map((p) => p.code)).size).toBe(count);
    const [width, height] = WITH_ROW.keyboard.size;
    expect(built.board.shape).toMatchObject({ width, height });
    expect(stateLabels(WITH_ROW, built.places, layerState(), false).size).toBe(count);
  });

  it('die Reihen zählen ab der neuen; die Grundreihe bleibt die der Ruhetasten', () => {
    const row = (code: string) => built.board.keys.find((k) => k.code === code)!.row;
    expect([row('Digit1'), row('KeyQ'), row('KeyF'), row('KeyV')]).toEqual([0, 1, 2, 3]);
    expect(built.layout.homeKeyOf('lIndex')).toBe('f');
  });

  it('die Ziffern brauchen keine Ebene mehr: es gilt der erste Griff der Daten', () => {
    expect(built.layout.keystrokeFor('1')).toMatchObject({ key: { code: 'Digit1' } });
    expect(built.layout.keystrokeFor('1')?.layer).toBeUndefined();
  });

  it('ß auf zwei Tasten: beide stehen im Bild, der zweite Platz trägt eine Nummer; gelehrt wird der Griff, den die Daten zuerst nennen', () => {
    expect(built.layout.keys.filter((k) => k.base === 'ß').map((k) => k.code)).toEqual(['Minus', 'Minus#2']);
    expect(built.layout.keystrokeFor('ß')?.key.code).toBe(built.places[WITH_ROW.typing['ß']![0]!.key]!.code);
  });
});

describe('eine Ebene nur über eine andere', () => {
  const built = buildKeynik(CHAINED);
  const { numbers, symbols, arrows, media } = LAYERS;

  it('ein Griff mit zwei Haltetasten nacheinander ist nicht brauchbar: die Ziffern sind nicht tippbar, alles andere bleibt', () => {
    for (const c of '0123456789') {
      expect(CHAINED.typing[c]!.some((g) => isUsable(CHAINED, g)), c).toBe(false);
      expect(built.layout.isTypeable(c), c).toBe(false);
    }
    for (const c of 'aß{') expect(built.layout.isTypeable(c), c).toBe(true);
  });

  it('ohne Verbindung fehlt die Ebene im Bild, mit dem Zustand der Tastatur zeigt es sie', () => {
    expect(Object.keys(built.layers).sort()).toEqual([arrows.id, symbols.id].sort());
    const shown = [...stateLabels(CHAINED, built.places, layerState([numbers.number]), false).values()].map((l) => l.text);
    for (const c of '0123456789') expect(shown, c).toContain(c);
  });

  it('die Einrast-Taste rastet die Ebene ein und löst sie; ihr Name kommt aus den Daten', () => {
    const locks = lockableLayers(CHAINED, (k) => sentenceName(CHAINED, k));
    expect(locks.map((l) => [l.id, l.releaseKeys])).toEqual([[numbers.id, [CHAINED.layerKeys[LOCK_TOKEN]!.legend.name]]]);
    expect(built.layout.locks).toEqual(locks);
    expect(baseLayerOf(CHAINED).tokens).not.toContain(LOCK_TOKEN);
  });

  it('eine Ebene mit `when` hat im Spiel keine Haltetaste: ihre Griffe lehnt das Spiel mit Namen ab', () => {
    const problem = gripProblem(KEYNIK, { layer: media.id, key: 0, shift: false, dead: false, os: KEYNIK.systems, needs: [], layerKeys: [], press: [0] });
    expect(problem).toContain('when');
    expect(problem).toContain(media.id);
  });
});
