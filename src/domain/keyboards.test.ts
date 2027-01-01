// Die eingebauten Tastaturen und die Wahl der Tastatur eines Agenten.

import { describe, expect, it } from 'vitest';
import { profile } from '../test/factories.ts';
import { STANDARD } from './keyboard.ts';
import { ALL_KEYBOARD_LAYOUTS, isKeyboardId, layoutOf } from './keyboards.ts';
import { KEYNIK_KEYBOARD } from '../test/keyboard.ts';

describe('Tastatur eines Agenten', () => {
  it('layoutOf liest sie aus dem Profil: normal ist der Startwert, Corne die gewählte', () => {
    expect(layoutOf(profile(), null)).toBe(STANDARD);
    expect(layoutOf(profile({ keyboard: 'corne' }), null)).toBe(KEYNIK_KEYBOARD);
  });

  it('eine unbekannte Kennung ist ein Fehler, kein stiller Vorgabewert', () => {
    expect(() => layoutOf({ keyboard: 'dvorak' as never }, null)).toThrow('Unbekannte Tastatur: dvorak');
  });

  it('isKeyboardId kennt genau die eingebauten Tastaturen', () => {
    for (const k of ALL_KEYBOARD_LAYOUTS) expect(isKeyboardId(k.id)).toBe(true);
    for (const v of ['dvorak', '', undefined, 3]) expect(isKeyboardId(v)).toBe(false);
  });
});
