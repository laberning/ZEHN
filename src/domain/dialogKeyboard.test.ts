// Fassungen einer Zeile je Tastatur (`Line.on`): Auswahl beim Abspielen, im Chat-Verlauf und im Bilderbuch.

import { describe, expect, it } from 'vitest';
import { ada, ans, kr } from '../content/story/builders.ts';
import { availableLines, dialogStart, forKeyboard, linesForKeyboard, NO_CONTEXT, type Line, type Variants } from './dialog.ts';

const line: Line = ada('Normal.', {
  keys: ['KeyF'],
  scene: 'keller',
  on: { corne: { text: 'Corne.', keys: ['KeyJ'] } },
  choices: [ans('a', 'Ja', 'Ja!', [kr('Reaktion normal.', { on: { corne: { text: 'Reaktion Corne.' } } })])],
});
const corne = { ...NO_CONTEXT, keyboard: 'corne' } as const;

describe('forKeyboard', () => {
  it('die normale Tastatur sieht Text und Tasten der Zeile, nur ohne das Feld on', () => {
    const l = forKeyboard(line, 'standard');
    expect(l.text).toBe('Normal.');
    expect(l.keys).toEqual(['KeyF']);
    expect(l).not.toHaveProperty('on');
  });

  it('die Corne sieht ihren Text und ihre Tasten; Sprecher, Hintergrund und Antworten bleiben', () => {
    const l = forKeyboard(line, 'corne');
    expect(l).toMatchObject({ speaker: 'ada', text: 'Corne.', keys: ['KeyJ'], scene: 'keller' });
    expect(l.choices?.map((c) => c.id)).toEqual(['a']);
  });

  it('eine Fassung ohne Tasten zeigt keine kleine Tastatur; „same“ lässt die Zeile, wie sie ist', () => {
    expect(forKeyboard(ada('x', { keys: ['KeyF'], on: { corne: { text: 'y' } } }), 'corne')).toEqual({ speaker: 'ada', text: 'y' });
    expect(forKeyboard(ada('x', { keys: ['KeyF'], on: { corne: 'same' } }), 'corne')).toEqual({ speaker: 'ada', text: 'x', keys: ['KeyF'] });
  });

  it('eine Fassung ohne Text behält den normalen Text und zeigt ihre Tasten (z. B. „Finger auf F und J“ auf der Corne)', () => {
    const l = ada('Finger auf F und J!', { on: { corne: { keys: ['KeyF', 'KeyJ'] } } });
    expect(forKeyboard(l, 'corne')).toEqual({ speaker: 'ada', text: 'Finger auf F und J!', keys: ['KeyF', 'KeyJ'] });
    expect(forKeyboard(l, 'standard')).toEqual({ speaker: 'ada', text: 'Finger auf F und J!' });
    // @ts-expect-error – eine Fassung ohne Text braucht Tasten, sonst wäre sie 'same'
    const empty: Variants = { corne: {} };
    expect(empty.corne).toEqual({});
  });

  it('eine Zeile ohne Fassung bleibt für jede Tastatur dieselbe', () => {
    const plain = ada('Immer.', { keys: ['KeyF'] });
    expect(forKeyboard(plain, 'corne')).toEqual(plain);
    expect(forKeyboard(plain, 'standard')).toEqual(plain);
  });

  it('der Typ verlangt eine Entscheidung für jede eingebaute Tastatur außer der normalen', () => {
    // @ts-expect-error – `corne` fehlt: eine Zeile mit Fassungen muss für jede Tastatur sagen, was gilt
    const missing: Variants = {};
    expect(missing).toEqual({});
    const ok: Variants = { corne: 'same' };
    expect(ok.corne).toBe('same');
  });
});

describe('Auswahl beim Abspielen', () => {
  it('linesForKeyboard wählt auch in den Reaktionen der Antworten', () => {
    expect(linesForKeyboard([line], 'corne')[0]!.choices![0]!.reply![0]!.text).toBe('Reaktion Corne.');
    expect(linesForKeyboard([line], 'standard')[0]!.choices![0]!.reply![0]!.text).toBe('Reaktion normal.');
  });

  it('availableLines und dialogStart nehmen die Tastatur des Zusammenhangs', () => {
    expect(availableLines([line], corne)[0]!.text).toBe('Corne.');
    expect(availableLines([line], NO_CONTEXT)[0]!.text).toBe('Normal.');
    const s = dialogStart([line], {}, corne);
    expect(s.queue[0]!.text).toBe('Corne.');
    expect(s.queue[0]!.choices![0]!.reply![0]!.text).toBe('Reaktion Corne.');
  });
});
