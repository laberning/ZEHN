// Tastaturen als Daten (ADR-0009): Form und Belegung getrennt, Bedingung für jede eingebaute Tastatur.

import { describe, expect, it } from 'vitest';
import { ALL_KEYBOARD_LAYOUTS } from './keyboards.ts';
import { BOARD_STANDARD, GERMAN, STANDARD, createLayout, handOf, learnKey, SHIFT_LEFT, SHIFT_RIGHT, type Charmap, type Keystroke } from './keyboard.ts';

/** Eine kleine Test-Belegung: wie die deutsche, aber Y und Z wie auf der US-Tastatur */
const SWAPPED: Charmap = { ...GERMAN, KeyY: { base: 'y', shift: 'Y' }, KeyZ: { base: 'z', shift: 'Z' } };

describe('createLayout', () => {
  it('setzt Form und Belegung zusammen: die Zeichen liegen an ihrem neuen Platz, die Form bleibt', () => {
    const us = createLayout('standard', BOARD_STANDARD, SWAPPED);
    expect(us.keystrokeFor('z')?.key.code).toBe('KeyZ');
    expect(us.keystrokeFor('y')?.key.code).toBe('KeyY');
    expect(us.keystrokeFor('Z')?.key.code).toBe('KeyZ');
    expect(us.keystrokeFor('z')?.key.finger).toBe('lPinky'); // der Finger gehört zur Form
    expect(STANDARD.keystrokeFor('z')?.key.code).toBe('KeyY'); // die normale Tastatur ist unberührt
    expect(us.keys).toHaveLength(BOARD_STANDARD.keys.length);
  });

  it('eine Taste der Form ohne Eintrag in der Belegung ist ein Fehler', () => {
    const rest = Object.fromEntries(Object.entries(GERMAN).filter(([code]) => code !== 'KeyA'));
    expect(() => createLayout('standard', BOARD_STANDARD, rest)).toThrow(/KeyA/);
  });

  it('die Grundstellung kommt aus der Form, das Zeichen aus der Belegung', () => {
    expect(['lPinky', 'lRing', 'lMiddle', 'lIndex', 'rIndex', 'rMiddle', 'rRing', 'rPinky', 'thumb'].map((f) => STANDARD.homeKeyOf(f as 'lPinky'))).toEqual(['a', 's', 'd', 'f', 'j', 'k', 'l', 'ö', ' ']);
    // andere Belegung, gleiche Form: die Grundstellungstaste bleibt KeyA, ihr Zeichen wechselt
    const other = createLayout('standard', BOARD_STANDARD, { ...GERMAN, KeyA: { base: 'q', shift: 'Q' }, KeyQ: { base: 'a', shift: 'A' } });
    expect(other.homeKeyOf('lPinky')).toBe('q');
    expect(other.keystrokeFor('a')?.key.code).toBe('KeyQ');
  });

  it('Tottasten sind nicht tippbar, ihr Alt-Gr-Zeichen und ihre Lage schon', () => {
    expect(STANDARD.isTypeable('^')).toBe(false);
    expect(STANDARD.isTypeable('´')).toBe(false);
    expect(STANDARD.keys.find((k) => k.code === 'Backquote')?.dead).toBe(true);
  });

  it('ein Griff kann eine Haltetaste (Ebene) nennen; bei der normalen Tastatur bleibt sie leer', () => {
    const grip: Keystroke = { key: STANDARD.keystrokeFor('a')!.key, layer: { code: 'Layer1', finger: 'lPinky', name: 'Zahlen' } };
    expect(grip.layer?.name).toBe('Zahlen');
    for (const c of ['a', 'A', '@', '4', ' ']) expect(STANDARD.keystrokeFor(c)?.layer).toBeUndefined();
  });
});

describe.each(ALL_KEYBOARD_LAYOUTS.map((k) => [k.id, k] as const))('eingebaute Tastatur %s', (_id, layout) => {
  it('jeder Buchstabe A–Z, Ä, Ö, Ü liegt auf derselben Hand wie auf der normalen Tastatur', () => {
    for (const c of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜabcdefghijklmnopqrstuvwxyzäöü']) {
      const mine = layout.keystrokeFor(c);
      expect(mine, c).toBeDefined();
      expect(handOf(mine!.key.finger), c).toBe(handOf(STANDARD.keystrokeFor(c)!.key.finger));
    }
  });

  it('die Lerneinheit eines Großbuchstabens (Umschalttaste der Gegenhand) stimmt mit der Hand dieser Tastatur überein', () => {
    for (const c of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']) {
      const hand = handOf(layout.keystrokeFor(c)!.key.finger);
      expect(learnKey(c), c).toBe(hand === 'left' ? SHIFT_RIGHT : SHIFT_LEFT);
    }
  });
});
