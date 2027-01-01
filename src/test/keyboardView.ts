// Griffe in die gezeichnete Bildschirmtastatur für Komponententests: Tasten nach ihrer Aufschrift finden, echte Tastendrücke schicken.

import { act, fireEvent } from '@testing-library/react';

export const keys = (container: ParentNode): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('.kb-key')];

/** Die Aufschrift einer Taste ohne den Haken des gesicherten Siegels */
export const textOf = (key: Element): string => key.textContent?.replace('✓', '') ?? '';

/** Die erste Taste mit genau dieser Aufschrift */
export const keyWith = (container: ParentNode, text: string): HTMLElement => keys(container).find((k) => textOf(k) === text)!;

/** Die erste Taste mit diesem großen Zeichen (kleine Beizeichen und Haken zählen nicht) */
export const keyOf = (container: ParentNode, main: string): HTMLElement => keys(container).find((k) => k.querySelector('span:not(.kb-shift):not(.kb-check)')?.textContent === main)!;

export const press = (init: KeyboardEventInit): void => act(() => void fireEvent.keyDown(window, init));
export const release = (init: KeyboardEventInit): void => act(() => void fireEvent.keyUp(window, init));
