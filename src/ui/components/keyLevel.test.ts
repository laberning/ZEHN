import { describe, expect, it } from 'vitest';
import { STANDARD, type PhysicalKey } from '../../domain/keyboard.ts';
import { labelFor, shownLevel, withKey, withoutKey } from './keyLevel.ts';

const key = (code: string) => STANDARD.keys.find((k) => k.code === code) as PhysicalKey;
const held = (...codes: string[]) => new Set(codes);

describe('shownLevel', () => {
  it('ohne gehaltene Taste gilt die Grundebene; Strg, Alt links und Buchstaben ändern nichts', () => {
    expect(shownLevel(held())).toBe('base');
    expect(shownLevel(held('ControlLeft', 'AltLeft', 'KeyA'))).toBe('base');
  });

  it('Umschalt links oder rechts zeigt die Umschaltebene', () => {
    expect(shownLevel(held('ShiftLeft'))).toBe('shift');
    expect(shownLevel(held('ShiftRight', 'KeyA'))).toBe('shift');
  });

  it('Alt Gr: der Code AltRight entscheidet, auch wenn Windows ControlLeft dazu meldet', () => {
    expect(shownLevel(held('AltRight'))).toBe('altGr');
    expect(shownLevel(held('ControlLeft', 'AltRight'))).toBe('altGr');
  });

  it('Alt Gr geht vor Umschalt', () => {
    expect(shownLevel(held('ShiftLeft', 'AltRight'))).toBe('altGr');
  });

  it('eine hervorgehobene Haltetaste zählt wie eine gehaltene', () => {
    expect(shownLevel(held(), ['AltRight', 'KeyQ'])).toBe('altGr');
    expect(shownLevel(held(), ['ShiftRight', 'Digit1'])).toBe('shift');
    expect(shownLevel(held(), ['Enter'])).toBe('base');
    expect(shownLevel(held('ShiftLeft'), ['AltRight'])).toBe('altGr');
  });
});

describe('labelFor', () => {
  it('Grundebene: Buchstaben klein ohne Beizeichen, das Alt-Gr-Zeichen klein dazu', () => {
    expect(labelFor(key('KeyA'), 'base')).toEqual({ main: 'a' });
    expect(labelFor(key('KeyQ'), 'base')).toEqual({ main: 'q', altGr: '@' });
    expect(labelFor(key('Semicolon'), 'base')).toEqual({ main: 'ö' });
  });

  it('Grundebene: andere Tasten zeigen das Umschaltzeichen klein darüber', () => {
    expect(labelFor(key('Digit1'), 'base')).toEqual({ main: '1', shift: '!' });
    expect(labelFor(key('Digit7'), 'base')).toEqual({ main: '7', shift: '/', altGr: '{' });
    expect(labelFor(key('Minus'), 'base')).toEqual({ main: 'ß', shift: '?', altGr: '\\' });
    expect(labelFor(key('Space'), 'base')).toEqual({ main: '' });
  });

  it('Umschaltebene: nur das große Zeichen', () => {
    expect(labelFor(key('KeyA'), 'shift')).toEqual({ main: 'A' });
    expect(labelFor(key('Quote'), 'shift')).toEqual({ main: 'Ä' });
    expect(labelFor(key('Digit1'), 'shift')).toEqual({ main: '!' });
    expect(labelFor(key('Space'), 'shift')).toEqual({ main: '' });
  });

  it('Alt-Gr-Ebene: das Alt-Gr-Zeichen groß, alle anderen Tasten leer', () => {
    expect(labelFor(key('KeyQ'), 'altGr')).toEqual({ main: '@' });
    expect(labelFor(key('KeyE'), 'altGr')).toEqual({ main: '€' });
    expect(labelFor(key('KeyW'), 'altGr')).toEqual({ main: '' });
  });
});

describe('withKey, withoutKey', () => {
  it('eine Wiederholung beim Halten gibt dieselbe Menge zurück', () => {
    const s = withKey(held(), 'ShiftLeft');
    expect(s).toEqual(held('ShiftLeft'));
    expect(withKey(s, 'ShiftLeft')).toBe(s);
  });

  it('Loslassen einer nicht gehaltenen Taste gibt dieselbe Menge zurück, sonst eine neue ohne die Taste', () => {
    const s = held('KeyA');
    expect(withoutKey(s, 'KeyB')).toBe(s);
    expect(withoutKey(s, 'KeyA')).toEqual(held());
    expect(s).toEqual(held('KeyA'));
  });
});
